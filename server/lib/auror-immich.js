/*
 * lib/auror-immich.js - Immich's albums on AUROR's Glasshouse Home: its
 * tile in the Apps row opens them, an album's photos and videos as a grid,
 * and each one full screen.
 *
 * Linked from a phone as Jellyfin is: the server's address and port, and an
 * API key of the owner's, which needs album.read, asset.read and asset.view,
 * kept in immich.json readable by root only. The view never has the key:
 * pictures and videos come through here, which adds it. With asset.download
 * too, a photo zoomed into is shown from the original.
 *
 * Also on Home: the Top Shelf's memories of this day in years past, from
 * Immich's own, which the key needs memory.read for; without it the tile
 * shows its name. And the photos the AUROR · Immich screen saver goes
 * through (assets/screensavers/auror-immich): an album's, or the library's at
 * random, chosen in Home's settings and kept with the key.
 *
 * An album's contents: Immich 1 listed them with the album; later releases
 * give them a month at a time through the timeline, asked when the album
 * comes without them. The older timeline needed size=MONTH, sent again when
 * the newer one is refused.
 *
 * Strict ES5: runs on node 0.12.
 */
var fs = require('fs');
var path = require('path');
var http = require('http');
var https = require('https');
var crypto = require('crypto');
var parseUrl = require('url').parse;
var resolveUrl = require('url').resolve;
var util = require('./util');
var msg = require('./say').msg;

var CONFIG_FILE = 'immich.json';
var REQUEST_MS = 8000;
var PROBE_MS = 5000;
// Immich's own port, tried with http and https's when none is given.
var IMMICH_PORT = '2283';
var MAX_JSON = 16 * 1024 * 1024;
var ALBUMS_TTL_MS = 60000;
var ALBUM_TTL_MS = 5 * 60000;
var ALBUMS_KEPT = 20;
var MAX_ASSETS = 20000;
var CODE_TTL_MS = 10 * 60000;
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var SIZES = ['thumbnail', 'preview', 'fullsize'];
// The TV's browser holds a photo at 4 bytes a pixel: 100 MB at this size.
var MAX_FULL_PIXELS = 25e6;
var MEMORIES_TTL_MS = 30 * 60000;
var SAVER_TTL_MS = 60 * 60000;
var SAVER_PHOTOS = 200;
// Month buckets of an album's timeline asked at once.
var BUCKETS_AT_ONCE = 3;

var stateDir = '/var/lib/tvweb';
var nowMs = Date.now;
var cfg = null;
var codes = {};
var albumsCache = null;
var albumCache = {};
var memoriesCache = null;
var saverCache = null;
var requestTimeout = REQUEST_MS;
// The screen saver's album, once Immich has said it is not there: the library shows meanwhile.
var missingAlbum = null;
/*
 * webOS 4's Node 0.12 predates Let's Encrypt's root: a request that fails the
 * certificate check is tried once more with these, as lib/home-search-jellyfin
 * does, and the hosts that needed them have them from the start after that.
 */
var CA_FILE = path.join(__dirname, 'ca-roots.pem');
var CERT_RE = /CERT|SELF_SIGNED|UNABLE_TO_(?:VERIFY|GET)|ALTNAME|certificate/i;
var bundledCa = null;
var needsBundledCa = {};

// requestMs: for tests, the wait for Immich's first answer.
function init(dir, now, requestMs) {
  stateDir = dir;
  nowMs = now || Date.now;
  requestTimeout = requestMs || REQUEST_MS;
  cfg = null;
  codes = {};
  albumsCache = null;
  albumCache = {};
  memoriesCache = null;
  saverCache = null;
  missingAlbum = null;
}

function file() { return path.join(stateDir, CONFIG_FILE); }

function config() {
  if (cfg) return cfg.server ? cfg : null;
  cfg = {};
  try {
    var raw = JSON.parse(fs.readFileSync(file(), 'utf8'));
    if (raw && typeof raw.server === 'string' && typeof raw.key === 'string') {
      cfg = { server: raw.server, key: raw.key, user: String(raw.user || ''),
        saverAlbum: typeof raw.saverAlbum === 'string' && UUID.test(raw.saverAlbum) ? raw.saverAlbum : null };
    }
  } catch (e) {}
  return cfg.server ? cfg : null;
}

/*
 * The addresses to try for what was typed or pasted, in order, the port in it
 * or apart. One where both http(s) and the port are said. Without http(s),
 * both; without a port, Immich's own and the usual ones. A page of Immich's
 * web app, a trailing slash or /api, which the requests add, are taken off.
 * null for what is no address, { badPort: true } for a port that is none.
 */
function addresses(typed, port) {
  var s = String(typed || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '')
    .replace(/\/(api|photos|albums|explore|map|sharing|auth|user-settings)(\/.*)?$/i, '').replace(/\/+$/, '');
  var m = /^(?:(https?):\/\/)?(\[[0-9a-f:.]+\]|[^\s\/:@\[\]]+)(?::(\d+))?(\/\S*)?$/i.exec(s);
  if (!m) return null;
  var scheme = (m[1] || '').toLowerCase(), base = m[2] + '%' + (m[4] || '');
  port = String(port || '').trim() || m[3] || '';
  if (port && !(/^\d{1,5}$/.test(port) && +port >= 1 && +port <= 65535)) return { badPort: true };
  function at(how, p) { return how + '://' + base.replace('%', p ? ':' + p : ''); }
  if (scheme === 'https' || (scheme && port)) return [at(scheme, port)];
  if (scheme) return [at('http', ''), at('http', IMMICH_PORT)];
  if (port) return port === '443' ? [at('https', port), at('http', port)] : [at('http', port), at('https', port)];
  return [at('http', IMMICH_PORT), at('https', ''), at('http', '')];
}

// location, as a redirect from an address, when it stays on the same server: the key goes nowhere else.
function sameServer(from, location) {
  var a = parseUrl(from), b = parseUrl(resolveUrl(from, String(location || '')));
  function port(u) { return u.port || (u.protocol === 'https:' ? '443' : '80'); }
  return a.protocol === b.protocol && a.hostname === b.hostname && port(a) === port(b) ? b.href : null;
}

function certRefused(err) { return CERT_RE.test(String((err && err.code) || '') + ' ' + String((err && err.message) || '')); }

function bundledRoots() {
  if (bundledCa === null) {
    try { bundledCa = fs.readFileSync(CA_FILE, 'utf8'); } catch (e) { bundledCa = ''; }
  }
  return bundledCa;
}

/*
 * A GET of an address, or with opts.body a POST of it as JSON, with the key
 * unless it is null. cb(err, status, body, headers): body is the parsed JSON,
 * or with opts.raw the response itself, still to be read. opts.headers go
 * along (Range); opts.ms is the wait for the first answer.
 */
function send(address, key, opts, cb) {
  var u = parseUrl(address), secure = u.protocol === 'https:';
  if (!secure || needsBundledCa[u.host]) return sendOnce(u, key, opts, needsBundledCa[u.host], cb);
  sendOnce(u, key, opts, false, function (err, status, body, headers) {
    if (!err || !certRefused(err) || !bundledRoots()) return cb(err, status, body, headers);
    sendOnce(u, key, opts, true, function (err2, st, b, h) {
      if (!err2) needsBundledCa[u.host] = true;
      cb(err2, st, b, h);
    });
  });
}

function sendOnce(u, key, opts, withCa, cb) {
  var secure = u.protocol === 'https:';
  var h = { 'Accept': opts.raw ? '*/*' : 'application/json' };
  var payload = null;
  if (key) h['x-api-key'] = key;
  for (var k in opts.headers || {}) if (opts.headers[k]) h[k] = opts.headers[k];
  if (opts.body) {
    payload = new Buffer(JSON.stringify(opts.body));
    h['Content-Type'] = 'application/json';
    h['Content-Length'] = payload.length;
  }
  /** @type {any} */
  var how = { hostname: u.hostname, port: u.port || (secure ? 443 : 80), path: u.path, method: payload ? 'POST' : 'GET', headers: h };
  if (secure && util.tlsCurves) how.ecdhCurve = util.tlsCurves;
  if (secure && withCa) how.ca = [bundledRoots()];
  var done = false;
  function finish(err, status, body, headers) { if (!done) { done = true; cb(err, status, body, headers); } }
  var req = (secure ? https : http).request(how, function (res) {
    if (opts.raw) return finish(null, res.statusCode, res, res.headers);
    var chunks = [], size = 0;
    res.on('data', function (d) {
      size += d.length;
      if (size > MAX_JSON) { req.abort(); return finish(new Error('reply too large')); }
      chunks.push(d);
    });
    res.on('end', function () {
      var body = null;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) {}
      finish(null, res.statusCode, body, res.headers);
    });
  });
  // A video's reply is read for as long as it plays: only the wait for its start is timed.
  req.setTimeout(opts.ms || requestTimeout, function () { if (!done) { req.abort(); finish(new Error('timed out')); } });
  req.on('error', function (e) { finish(e); });
  req.end(payload || undefined);
}

// send, for a path of Immich's API.
function request(server, key, pathAndQuery, opts, cb) { send(server + '/api' + pathAndQuery, key, opts || {}, cb); }

/*
 * Node's error as a sentence for the settings and the phone, not
 * "connect EHOSTUNREACH 192.168.1.20:2283"; the error itself goes to the log.
 */
function unreachable(err) {
  var code = String((err && err.code) || ''), text = String((err && err.message) || '');
  console.error('immich: ' + text);
  if (code === 'ECONNREFUSED') return msg('srv.immich.connRefused', 'Immich refused the connection: is it running, and on that port?');
  if (/^(EHOSTUNREACH|ENETUNREACH|EHOSTDOWN)$/.test(code)) return msg('srv.immich.noRoute', 'The TV cannot reach that address: is it on the same network?');
  if (/^(ENOTFOUND|EAI_AGAIN)$/.test(code)) return msg('srv.immich.noName', 'That name is not known on the network: try the server\'s IP address');
  if (code === 'ETIMEDOUT' || code === 'ECONNRESET' || text === 'timed out') return msg('srv.immich.slow', 'Immich did not answer in time');
  if (certRefused(err)) {
    return msg('srv.immich.cert', 'The TV does not trust Immich\'s certificate: use its http:// address on the home network');
  }
  return msg('srv.immich.noAnswer', 'Immich did not answer');
}

function api(pathAndQuery, cb, post) {
  var c = config();
  if (!c) return cb(msg('srv.immich.none', 'Immich is not linked'));
  request(c.server, c.key, pathAndQuery, post ? { body: post } : null, function (err, status, body) {
    if (err) return cb(unreachable(err));
    if (status === 401 || status === 403) return cb(msg('srv.immich.refused', 'Immich refused the API key: it needs album.read, asset.read and asset.view, and memory.read for the memories'), status);
    if (status !== 200) return cb(msg('srv.immich.status', 'Immich answered {status}', { status: status }), status);
    cb(null, status, body);
  });
}

function isList(x) { return Object.prototype.toString.call(x) === '[object Array]'; }
function day(s) { return typeof s === 'string' && /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : null; }

// ------------------------------------------------------------- albums

// Every album the key can read, owned or shared, the one added to last first.
function albums(cb) {
  if (albumsCache && nowMs() - albumsCache.at < ALBUMS_TTL_MS) return cb(albumsCache.value);
  api('/albums', function (error, status, body) {
    if (error) return cb({ ok: false, error: error });
    var list = (isList(body) ? body : []).filter(function (a) { return a && typeof a.id === 'string' && UUID.test(a.id); })
      .map(function (a) {
        return { id: a.id, name: String(a.albumName || ''), count: +a.assetCount || 0,
          cover: UUID.test(String(a.albumThumbnailAssetId || '')) ? a.albumThumbnailAssetId : null,
          from: day(a.startDate), to: day(a.endDate), shared: a.shared === true,
          at: String(a.lastModifiedAssetTimestamp || a.endDate || a.updatedAt || '') };
      });
    list.sort(function (x, y) { return x.at < y.at ? 1 : x.at > y.at ? -1 : 0; });
    var value = { ok: true, albums: list.map(function (a) { delete a.at; return a; }) };
    albumsCache = { at: nowMs(), value: value };
    cb(value);
  });
}

// A video's length in seconds: Immich 3 gives milliseconds, earlier releases '0:01:23.456'.
function lengthOf(duration) {
  if (typeof duration === 'number') return Math.round(duration / 1000);
  var m = /^(\d+):(\d\d):(\d\d(?:\.\d+)?)$/.exec(duration || '');
  return m ? Math.round(+m[1] * 3600 + +m[2] * 60 + +m[3]) : 0;
}

/*
 * place: the city, or the country where that is all Immich knows. country is
 * there beside a city only, and seconds with a video whose length is known.
 */
function asset(id, video, date, city, country, duration) {
  var a = { id: id, video: !!video, date: day(date), place: city || country || null };
  if (city && country) a.country = country;
  if (video && lengthOf(duration)) a.seconds = lengthOf(duration);
  return a;
}

/*
 * One album: its name and what is in it, in the album's own order (order:
 * 'desc', newest first, unless set otherwise), each { id, video, date, place, seconds }.
 */
function album(id, cb) {
  if (typeof id !== 'string' || !UUID.test(id)) return cb({ ok: false, error: msg('srv.immich.noAlbum', 'that album is not on Immich') });
  var kept = albumCache[id];
  if (kept && nowMs() - kept.at < ALBUM_TTL_MS) return cb(kept.value);
  api('/albums/' + id, function (error, status, info) {
    // missing: Immich answered that it has no such album, not that it did not answer.
    if (error && (status === 404 || status === 400)) return cb({ ok: false, missing: true, error: msg('srv.immich.noAlbum', 'that album is not on Immich') });
    if (error) return cb({ ok: false, error: error });
    var order = info && info.order === 'asc' ? 'asc' : 'desc';
    function answer(assets) {
      var value = { ok: true, id: id, name: String((info && info.albumName) || ''), order: order, count: assets.length, assets: assets.slice(0, MAX_ASSETS) };
      var ids = Object.keys(albumCache);
      if (ids.length >= ALBUMS_KEPT) delete albumCache[ids[0]];
      albumCache[id] = { at: nowMs(), value: value };
      cb(value);
    }
    if (info && isList(info.assets)) {
      var listed = info.assets.filter(function (a) { return a && UUID.test(String(a.id)); }).map(function (a) {
        var ex = a.exifInfo || {};
        return asset(a.id, a.type === 'VIDEO', a.localDateTime || a.fileCreatedAt, ex.city, ex.country, a.duration);
      });
      listed.sort(function (x, y) { return (x.date || '') < (y.date || '') ? (order === 'asc' ? -1 : 1) : (x.date || '') > (y.date || '') ? (order === 'asc' ? 1 : -1) : 0; });
      return answer(listed);
    }
    timeline(id, order, function (err, assets) {
      if (err) return cb({ ok: false, error: err });
      answer(assets);
    });
  });
}

function timeline(id, order, cb) {
  var base = '?albumId=' + id + '&order=' + order;
  api('/timeline/buckets' + base, function (error, status, buckets) {
    if (error && status === 400) {
      // Immich 1's timeline: the same, by month.
      base += '&size=MONTH';
      return api('/timeline/buckets' + base, listed);
    }
    listed(error, status, buckets);
  });
  function listed(error, status, buckets) {
    if (error) return cb(error);
    var months = (isList(buckets) ? buckets : []).map(function (b) { return b && b.timeBucket; })
      .filter(function (b) { return typeof b === 'string' && /^[0-9TZ:.+-]{4,40}$/.test(b); });
    if (!months.length) return cb(null, []);
    /*
     * A few months at a time, each kept in its place: a month that fails is
     * left out, not the album, which fails only when every month does.
     */
    var got = new Array(months.length), next = 0, running = 0, failed = 0, firstError = null, total = 0;
    function take(i, b) {
      var list = [];
      if (isList(b)) {
        b.forEach(function (a) {
          if (!a || !UUID.test(String(a.id))) return;
          var ex = a.exifInfo || {};
          list.push(asset(a.id, a.type === 'VIDEO', a.localDateTime || a.fileCreatedAt, ex.city, ex.country, a.duration));
        });
      } else if (b && isList(b.id)) {
        // Columns: id[i], isImage[i] and the rest for the same asset.
        b.id.forEach(function (aid, j) {
          if (!UUID.test(String(aid))) return;
          list.push(asset(aid, b.isImage && b.isImage[j] === false, (b.localDateTime && b.localDateTime[j]) || (b.fileCreatedAt && b.fileCreatedAt[j]),
            b.city && b.city[j], b.country && b.country[j], b.duration && b.duration[j]));
        });
      }
      got[i] = list;
      total += list.length;
    }
    function pump() {
      while (running < BUCKETS_AT_ONCE && next < months.length && total < MAX_ASSETS) ask(next++);
      if (running) return;
      if (failed === months.length) return cb(firstError);
      if (failed) console.error('immich: ' + failed + ' of ' + months.length + ' months of album ' + id + ' did not load');
      var out = [];
      got.forEach(function (list) { if (list) out = out.concat(list); });
      cb(null, out);
    }
    function ask(i) {
      running++;
      api('/timeline/bucket' + base + '&timeBucket=' + encodeURIComponent(months[i]), function (err, st, b) {
        running--;
        if (err) { failed++; firstError = firstError || err; } else take(i, b);
        pump();
      });
    }
    pump();
  }
}

// ------------------------------------------------------------- memories

function today() {
  var d = new Date(nowMs());
  function two(n) { return (n < 10 ? '0' : '') + n; }
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
}

function placeOf(a) {
  var ex = (a && a.exifInfo) || {};
  return ex.city || ex.country || null;
}

/*
 * This day in years past, as Immich keeps it: { year, count, cover, place }
 * each, the most recent year first, the photos only. day is the view's own
 * date, so the TV's time zone counts. Without memory.read, or on an Immich
 * without memories, there are none.
 */
function memories(day, cb) {
  if (!config()) return cb({ ok: false, error: msg('srv.immich.none', 'Immich is not linked') });
  day = /^\d{4}-\d\d-\d\d$/.test(String(day || '')) ? day : today();
  if (memoriesCache && memoriesCache.day === day && nowMs() - memoriesCache.at < MEMORIES_TTL_MS) return cb(memoriesCache.value);
  api('/memories?for=' + day + '&type=on_this_day', function (error, status, list) {
    // Not answering, as while Immich wakes with the TV, is asked again next time; a key without memory.read is kept.
    if (error && status !== 401 && status !== 403) return cb({ ok: false, error: error });
    var out = [];
    (isList(list) ? list : []).forEach(function (m) {
      var all = m && isList(m.assets) ? m.assets : [];
      var photos = all.filter(function (a) { return a && UUID.test(String(a.id)) && a.type !== 'VIDEO'; });
      var year = m && m.data && +m.data.year;
      if (!photos.length || !year) return;
      var placed = photos.filter(placeOf)[0];
      out.push({ year: year, count: all.length, cover: photos[0].id, place: placed ? placeOf(placed) : null });
    });
    out.sort(function (x, y) { return y.year - x.year; });
    var value = { ok: true, day: day, memories: out, unavailable: !!error };
    memoriesCache = { at: nowMs(), day: day, value: value };
    cb(value);
  });
}

// ------------------------------------------------------------- the screen saver's photos

function shuffle(list) {
  for (var i = list.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1)), x = list[i];
    list[i] = list[j];
    list[j] = x;
  }
  return list;
}

/*
 * The photos the AUROR · Immich screen saver shows, { id, date, place } each,
 * in a new order each hour: the chosen album's, or else a random draw from
 * the library. Videos are left out.
 */
function saverPhotos(cb) {
  var c = config();
  if (!c) return cb({ ok: false, error: msg('srv.immich.none', 'Immich is not linked'), items: [] });
  if (saverCache && saverCache.album === c.saverAlbum && nowMs() - saverCache.at < SAVER_TTL_MS) return cb(saverCache.value);
  function done(items, error) {
    var value = { ok: !error, error: error || undefined, album: c.saverAlbum, items: shuffle(items).slice(0, SAVER_PHOTOS) };
    if (!error) saverCache = { at: nowMs(), album: c.saverAlbum, value: value };
    cb(value);
  }
  if (c.saverAlbum) {
    return album(c.saverAlbum, function (r) {
      if (r.ok) {
        missingAlbum = null;
        return done(r.assets.filter(function (a) { return !a.video; }).map(function (a) { return { id: a.id, date: a.date, place: a.place }; }));
      }
      if (!r.missing) return done([], r.error);
      // The album gone from Immich: the library at random, and the settings say so.
      if (missingAlbum !== c.saverAlbum) console.log('immich: the screen saver\'s album is not on Immich, the library meanwhile');
      missingAlbum = c.saverAlbum;
      random();
    });
  }
  random();
  function random() {
    api('/search/random', function (error, status, list) {
      if (error) return done([], error);
      done((isList(list) ? list : []).filter(function (a) { return a && UUID.test(String(a.id)) && a.type !== 'VIDEO'; })
        .map(function (a) { return { id: a.id, date: day(a.localDateTime || a.fileCreatedAt), place: placeOf(a) }; }));
    }, { size: SAVER_PHOTOS, type: 'IMAGE', withExif: true });
  }
}

// The album the screen saver shows, or null for the library at random.
function setSaverAlbum(id, cb) {
  var c = config();
  if (!c) return cb({ ok: false, error: msg('srv.immich.none', 'Immich is not linked') });
  if (id !== null && !(typeof id === 'string' && UUID.test(id))) return cb({ ok: false, error: msg('srv.immich.noAlbum', 'that album is not on Immich') });
  try {
    util.writeJsonAtomic(file(), { server: c.server, key: c.key, user: c.user, saverAlbum: id }, 384);
  } catch (e) {
    return cb({ ok: false, error: msg('srv.immich.saveFailed', 'could not save the Immich details') });
  }
  cfg = null;
  saverCache = null;
  missingAlbum = null;
  cb(status());
}

// ------------------------------------------------------------- pictures and videos

function refuse(res, code) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end('{"ok":false}');
}

// Immich's reply to res, dropped when the view stops reading, as a video left halfway.
function passOn(res, status, headers, upstream) {
  res.writeHead(status, headers);
  upstream.pipe(res);
  res.on('close', function () { upstream.destroy(); });
}

function sendPicture(res, err, status, upstream) {
  if (err || status !== 200) {
    if (upstream) upstream.resume();
    return refuse(res, 502);
  }
  passOn(res, 200, {
    'Content-Type': /^image\//.test(upstream.headers['content-type'] || '') ? upstream.headers['content-type'] : 'image/jpeg',
    'Cache-Control': 'private, max-age=86400'
  }, upstream);
}

// A picture to res: thumbnail for the grids, preview (1440 px) full screen, fullsize zoomed into.
function thumb(query, res) {
  var c = config(), id = String(query.id || ''), size = String(query.size || 'thumbnail');
  if (!c || !UUID.test(id) || SIZES.indexOf(size) === -1) return refuse(res, 404);
  if (size === 'fullsize') return fullPicture(c, id, query.upright === '1', res);
  request(c.server, c.key, '/assets/' + id + '/thumbnail?size=' + size, { raw: true }, function (err, status, upstream) {
    sendPicture(res, err, status, upstream);
  });
}

/*
 * A photo at its full size: the copy Immich made of it, or else the original,
 * which Immich redirects to and the key needs asset.download for. Refused,
 * and the view keeps the preview it has, for a photo over MAX_FULL_PIXELS,
 * where Immich has only the preview, and with upright, for an original its
 * EXIF turns: browsers before Chromium 81 show it lying on its side.
 */
function fullPicture(c, id, upright, res) {
  request(c.server, c.key, '/assets/' + id, null, function (err, status, info) {
    var ex = (!err && status === 200 && info && info.exifInfo) || {};
    var pixels = (+ex.exifImageWidth || 0) * (+ex.exifImageHeight || 0);
    if (!pixels || pixels > MAX_FULL_PIXELS) return refuse(res, 404);
    var address = c.server + '/api/assets/' + id + '/thumbnail?size=fullsize';
    send(address, c.key, { raw: true }, function (err2, st, upstream) {
      if (err2 || st < 300 || st > 399) return sendPicture(res, err2, st, upstream);
      upstream.resume();
      var to = sameServer(address, upstream.headers.location);
      var turned = /^[2-8]$/.test(String(ex.orientation || ''));
      if (!to || !/\/original$/.test(parseUrl(to).pathname) || (upright && turned)) return refuse(res, 404);
      send(to, c.key, { raw: true }, function (err3, st3, original) { sendPicture(res, err3, st3, original); });
    });
  });
}

// A video to res, as Immich plays it, with the TV's player's ranges passed on.
function video(query, req, res) {
  var c = config(), id = String(query.id || '');
  if (!c || !UUID.test(id)) return refuse(res, 404);
  var range = String((req.headers && req.headers.range) || '');
  request(c.server, c.key, '/assets/' + id + '/video/playback', { raw: true, headers: { Range: /^bytes=[0-9,\s-]+$/.test(range) ? range : null } },
    function (err, status, upstream) {
      if (err || (status !== 200 && status !== 206)) {
        if (upstream) upstream.resume();
        return refuse(res, 502);
      }
      var h = { 'Content-Type': /^video\//.test(upstream.headers['content-type'] || '') ? upstream.headers['content-type'] : 'video/mp4',
        'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store' };
      ['content-length', 'content-range'].forEach(function (k) {
        if (upstream.headers[k]) h[k.replace(/(^|-)(\w)/g, function (m, d, ch) { return d + ch.toUpperCase(); })] = upstream.headers[k];
      });
      passOn(res, status, h, upstream);
    });
}

// ------------------------------------------------------------- linking from a phone

function status() {
  var c = config();
  if (!c) return { ok: true, configured: false };
  return { ok: true, configured: true, server: parseUrl(c.server).host, user: c.user, saverAlbum: c.saverAlbum,
    saverAlbumMissing: !!c.saverAlbum && c.saverAlbum === missingAlbum };
}

function pair(origin) {
  if (!origin) return { ok: false, error: msg('srv.home.jfNoNetwork', 'the TV has no address a phone can reach') };
  var now = nowMs();
  for (var k in codes) if (codes[k] < now) delete codes[k];
  // The one shown is kept as the settings ask again, so the QR code stays put.
  for (var c in codes) {
    codes[c] = now + CODE_TTL_MS;
    return { ok: true, url: origin + '/immich?c=' + c, expiresIn: CODE_TTL_MS };
  }
  var code = crypto.randomBytes(8).toString('hex');
  codes[code] = now + CODE_TTL_MS;
  return { ok: true, url: origin + '/immich?c=' + code, expiresIn: CODE_TTL_MS };
}

// A code in use on the phone stays good for another ten minutes.
function codeValid(code) {
  if (typeof code !== 'string' || !codes.hasOwnProperty(code) || codes[code] < nowMs()) return false;
  codes[code] = nowMs() + CODE_TTL_MS;
  return true;
}

/*
 * Where Immich answers, asked without the key: cb(address), or cb(null, why)
 * with why.err, why.elsewhere (a redirect to another host) or why.answered
 * (something there that is not Immich). A redirect is followed on the same
 * host, as from http to https and never back; the key goes to the address
 * found.
 */
var PING = /\/api\/server(-info)?\/ping$/;
function probe(address, cb) {
  var host = parseUrl(address).hostname, hops = 0;
  ask(address + '/api/server/ping');
  function ask(url) {
    send(url, null, { ms: Math.min(PROBE_MS, requestTimeout) }, function (err, status, body, headers) {
      if (err) return cb(null, { err: err });
      if (status === 200 && body && body.res === 'pong') return cb(url.replace(PING, ''));
      if (status >= 300 && status < 400 && headers.location) {
        var to = parseUrl(resolveUrl(url, String(headers.location)));
        if (to.hostname && to.hostname !== host) return cb(null, { elsewhere: to.hostname });
        var safe = to.protocol === 'https:' || (to.protocol === 'http:' && !/^https:/i.test(url));
        if (safe && PING.test(to.pathname || '') && ++hops <= 3) return ask(to.protocol + '//' + to.host + to.pathname);
      }
      // Earlier releases of Immich 1 answer at server-info.
      if (status === 404 && !/server-info/.test(url)) return ask(url.replace(PING, '/api/server-info/ping'));
      cb(null, { answered: true });
    });
  }
}

// The first of the addresses where Immich answers, all asked at once: cb(address), or cb(null, error).
function findServer(tries, cb) {
  var results = [], over = false;
  tries.forEach(function (address, i) {
    probe(address, function (at, why) {
      results[i] = { at: at, why: why };
      decide();
    });
  });
  function decide() {
    for (var i = 0; i < tries.length; i++) {
      if (over || !results[i]) return;
      if (results[i].at) { over = true; return cb(results[i].at); }
    }
    over = true;
    cb(null, notFound(results.map(function (r) { return r.why; })));
  }
}

// Why no address was Immich, the one that says most: http on an https port also just fails.
function notFound(whys) {
  function first(test) { return whys.filter(test)[0]; }
  var cert = first(function (w) { return w.err && certRefused(w.err); });
  if (cert) return unreachable(cert.err);
  var away = first(function (w) { return w.elsewhere; });
  if (away) return msg('srv.immich.elsewhere', 'that address leads to {host}: if Immich is there, enter that one', { host: away.elsewhere });
  if (first(function (w) { return w.answered; })) {
    return msg('srv.immich.notImmich', 'no Immich answers there: enter the address and port it opens with in a browser');
  }
  return unreachable(whys[0].err);
}

/*
 * From the phone: { c, server, port, key }, or { c, check: true } as its page
 * opens. The key is tried on the albums before it is kept; the user's name,
 * where the key may read it, is for the settings.
 */
function link(body, cb) {
  if (!body || !codeValid(body.c)) return cb({ ok: false, expired: true, error: msg('srv.immich.expired', 'This code has expired. Open Immich in the TV\'s Home settings for a new one.') });
  if (body.check === true) return cb({ ok: true, valid: true });
  var tries = addresses(body.server, body.port);
  var key = String(body.key || '').trim();
  if (!tries) return cb({ ok: false, error: msg('srv.home.jfServer', 'the server address is not valid') });
  if (!isList(tries)) return cb({ ok: false, error: msg('srv.immich.badPort', 'the port is a number from 1 to 65535') });
  if (!/^[A-Za-z0-9_\-+=\/.]{16,128}$/.test(key)) return cb({ ok: false, error: msg('srv.immich.key', 'that is not an Immich API key: make one in Immich, Account settings, API keys') });
  findServer(tries, function (server, error) {
    if (!server) return cb({ ok: false, error: error });
    tryKey(server, key, function (refused, albumCount) {
      if (refused) return cb({ ok: false, error: refused });
      keep(server, key, albumCount, body.c, cb);
    });
  });
}

// cb(null, how many albums) for a key that lists them and shows their pictures, else cb(error).
function tryKey(server, key, cb) {
  request(server, key, '/albums', null, function (err, st, list) {
    if (err) return cb(unreachable(err));
    if (st === 401 || st === 403) return cb(msg('srv.immich.refused', 'Immich refused the API key: it needs album.read, asset.read and asset.view, and memory.read for the memories'));
    if (st !== 200 || !isList(list)) return cb(msg('srv.immich.status', 'Immich answered {status}', { status: st }));
    // One album's cover asked for too: a key with album.read alone lists the albums but shows no picture.
    var cover = null;
    list.forEach(function (a) { if (!cover && a && UUID.test(String(a.albumThumbnailAssetId || ''))) cover = a.albumThumbnailAssetId; });
    if (!cover) return cb(null, list.length);
    request(server, key, '/assets/' + cover + '/thumbnail?size=thumbnail', { raw: true }, function (e3, st3, pic) {
      if (pic) pic.resume();
      if (!e3 && (st3 === 401 || st3 === 403)) {
        return cb(msg('srv.immich.noPictures', 'Immich lists the albums but shows this key no picture: it needs asset.read and asset.view'));
      }
      cb(null, list.length);
    });
  });
}

function keep(server, key, albumCount, code, cb) {
  request(server, key, '/users/me', null, function (e2, st2, me) {
    var user = !e2 && st2 === 200 && me && typeof me.name === 'string' ? me.name : '';
    try {
      util.writeJsonAtomic(file(), { server: server, key: key, user: user }, 384);
    } catch (e) {
      return cb({ ok: false, error: msg('srv.immich.saveFailed', 'could not save the Immich details') });
    }
    delete codes[code];
    cfg = null;
    albumsCache = null;
    albumCache = {};
    memoriesCache = null;
    saverCache = null;
    console.log('immich: linked from a phone' + (user ? ', user ' + user : '') + ', ' + albumCount + ' albums');
    cb({ ok: true, user: user, albums: albumCount });
  });
}

function forget(cb) {
  util.unlinkQuiet(file());
  cfg = null;
  albumsCache = null;
  albumCache = {};
  memoriesCache = null;
  saverCache = null;
  missingAlbum = null;
  cb({ ok: true, configured: false });
}

module.exports = {
  init: init,
  addresses: addresses,
  albums: albums,
  album: album,
  memories: memories,
  saverPhotos: saverPhotos,
  setSaverAlbum: setSaverAlbum,
  thumb: thumb,
  video: video,
  status: status,
  pair: pair,
  codeValid: codeValid,
  link: link,
  forget: forget
};
