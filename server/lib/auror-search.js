/*
 * lib/auror-search.js - AUROR's search on Glasshouse Home (lib/home): films
 * and series in the Jellyfin library linked, and where each is to watch in
 * Italy, without asking LG.
 *
 * TMDB answers the titles, and for each one which services stream, rent or
 * sell it in Italy, from JustWatch's data, which TMDB asks to be credited.
 * A title is offered on the services this TV has an app for, and on
 * Jellyfin where the library has it, by the TMDB id Jellyfin keeps for it
 * or else by its name and year; the others are named. TMDB gives no title's
 * id on the service itself, so OK opens the app, not the title.
 *
 * TMDB needs an API key of the owner's (free, from themoviedb.org), linked
 * from a phone like Jellyfin and kept in tmdb.json beside jellyfin.json.
 * Without one, only Jellyfin is searched. The requests go out with
 * lib/fetch's curl or wget, whose certificates are the TV's own and newer
 * than node 0.12's.
 *
 * The same calls as lib/home-search, LG's search, which Settings, Search
 * can choose in its place (lib/home): find, open, blocked (never: LG is not
 * asked).
 *
 * Strict ES5: runs on node 0.12.
 */
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var util = require('./util');
var msg = require('./say').msg;

var API = 'https://api.themoviedb.org/3';
var IMAGES = 'https://image.tmdb.org/t/p/';
var REGION = 'IT';
var LANGUAGE = 'it-IT';
var CONFIG_FILE = 'tmdb.json';
// The titles asked about in full, each one more request.
var TITLES = 8;
var DETAIL_TTL_MS = 6 * 3600000;
var DETAIL_MAX = 300;
// What TMDB found for a query: typing asks again at each pause.
var QUERY_TTL_MS = 30 * 60000;
var QUERY_MAX = 50;
var CODE_TTL_MS = 10 * 60000;
var JELLYFIN_APP = /jellyfin/i;
// A search answers by then with what has arrived: the view gives up at 12 s,
// and one curl alone may take 10 s and be tried again on the other family.
var DEADLINE_MS = 9000;

/*
 * A service's name, as JustWatch gives it and as the TV lists its app, cut
 * to what both share: "Amazon Prime Video with Ads" and "Prime Video" are
 * both primevideo.
 */
/** @type {Array<Array<any>>} */
var ALIASES = [
  [/^amazonprimevideo|^primevideo|^amazonvideo/, 'primevideo'],
  [/^disney/, 'disney'],
  [/^netflix/, 'netflix'],
  [/^now(tv)?$|^nowtv/, 'now'],
  [/^paramount/, 'paramount'],
  [/^appletv/, 'appletv'],
  [/^raiplay/, 'raiplay'],
  [/^mediaset|^infinity/, 'mediaset'],
  [/^timvision/, 'timvision'],
  [/^rakuten/, 'rakuten'],
  [/^skygo|^sky$/, 'sky'],
  [/^discovery/, 'discovery'],
  [/^crunchyroll/, 'crunchyroll'],
  [/^mubi/, 'mubi'],
  [/^youtube/, 'youtube'],
  [/^googleplay/, 'googleplay'],
  [/^plutotv/, 'pluto'],
  [/^plex/, 'plex']
];

var stateDir = '/var/lib/tvweb';
var nowMs = Date.now;
var getJson = null;
var jellyfin = null;
var appsFn = function (cb) { cb([]); };
var launchFn = null;
/** @type {function(string): void} */
var openedFn = function () {};
var enabledFn = function () { return true; };
var cfg = null;
var details = {};
var queries = {};
var codes = {};
// What the last search offered: only those can be opened.
var listed = {};
var generation = 0;
var deadlineMs = DEADLINE_MS;
// Answers the search in progress when a newer one starts: the view drops it
// by its own count, but an unanswered request keeps one of the browser's few
// connections to the TV until it times out.
/** @type {?function(): void} */
var overtake = null;

function init(opts) {
  opts = opts || {};
  stateDir = opts.stateDir || stateDir;
  nowMs = opts.now || Date.now;
  getJson = opts.getJson || require('./fetch').getJson;
  jellyfin = opts.jellyfin || null;
  if (opts.apps) appsFn = opts.apps;
  launchFn = opts.launch || null;
  if (opts.opened) openedFn = opts.opened;
  if (opts.enabled) enabledFn = opts.enabled;
  deadlineMs = opts.deadlineMs || DEADLINE_MS;
  overtake = null;
  cfg = null;
  details = {};
  queries = {};
  codes = {};
  listed = {};
}

// Kept in a map of at most max, the oldest going first.
function keep(map, key, value, max) {
  var keys = Object.keys(map);
  if (keys.length >= max) {
    keys.sort(function (a, b) { return map[a].at - map[b].at; });
    keys.slice(0, keys.length - max + 1).forEach(function (k) { delete map[k]; });
  }
  map[key] = { at: nowMs(), value: value };
}

function file() { return path.join(stateDir, CONFIG_FILE); }

function config() {
  if (cfg) return cfg.key ? cfg : null;
  cfg = {};
  try {
    var raw = JSON.parse(fs.readFileSync(file(), 'utf8'));
    if (raw && typeof raw.key === 'string' && /^[0-9a-f]{32}$/i.test(raw.key)) cfg = { key: raw.key };
  } catch (e) {}
  return cfg.key ? cfg : null;
}

function isArray(v) { return Object.prototype.toString.call(v) === '[object Array]'; }

// Accented Latin letters as their plain ones, so "Amélie" and "Amelie" are one title.
var ACCENTED = '\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00e7\u00e8\u00e9\u00ea\u00eb\u00ec\u00ed\u00ee\u00ef\u00f1' +
  '\u00f2\u00f3\u00f4\u00f5\u00f6\u00f8\u00f9\u00fa\u00fb\u00fc\u00fd\u00ff' +
  '\u0101\u0103\u0105\u0107\u010d\u010f\u0111\u0113\u0117\u0119\u011b\u011f\u012b\u0131\u0142' +
  '\u0144\u0148\u014d\u0151\u0159\u015b\u015f\u0161\u0165\u016b\u016f\u0171\u017a\u017c\u017e';
var PLAIN = 'aaaaaaceeeeiiiin' + 'oooooouuuuyy' + 'aaaccddeeeegiil' + 'nnoorssstuuuzzz';
// Spaces, punctuation and symbols, and combining accents; letters of any script stay.
var NOT_LETTERS = /[\s\x00-\x2f\x3a-\x40\x5b-\x60\x7b-\x7f\u00a0-\u00bf\u00d7\u00f7\u0300-\u036f\u2000-\u206f\u3000-\u303f\uff01-\uff0f\uff1a-\uff20]+/g;

function fold(s) {
  var out = '';
  for (var i = 0; i < s.length; i++) {
    var k = ACCENTED.indexOf(s.charAt(i));
    out += k === -1 ? s.charAt(i) : PLAIN.charAt(k);
  }
  return out.replace(/\u00e6/g, 'ae').replace(/\u0153/g, 'oe').replace(/\u00df/g, 'ss');
}

function squash(s) {
  return fold(String(s || '').toLowerCase()).replace(/\+/g, 'plus').replace(NOT_LETTERS, '');
}

function serviceKey(name) {
  var s = squash(name);
  for (var i = 0; i < ALIASES.length; i++) if (ALIASES[i][0].test(s)) return ALIASES[i][1];
  return s;
}

/*
 * The TV's apps by service: { primevideo: { id, title, icon } }. Where two
 * share a service the one named just that wins, then the shorter name:
 * YouTube over YouTube Kids, RaiPlay over RaiPlay Sound.
 */
function appsByService(apps) {
  var out = {}, rank = {};
  (apps || []).forEach(function (a) {
    var name = squash(a.title), k = serviceKey(a.title);
    if (!k) return;
    var r = (name === k ? 0 : 1000) + name.length;
    if (rank.hasOwnProperty(k) && rank[k] <= r) return;
    rank[k] = r;
    out[k] = { id: a.id, title: a.title, icon: a.icon ? '/api/home/icon?id=' + encodeURIComponent(a.id) : null };
  });
  return out;
}

/*
 * lib/fetch says a refusal in words, "api.themoviedb.org returned 401 for
 * /3/...": the status, from what is left once the address, key and query
 * included, is taken out. 0 when TMDB was not reached or gave no status.
 */
function refusedWith(err, url) {
  if (!err || /** @type {any} */ (err).offline) return 0;
  var where = url.replace(/^https?:\/\/[^\/]+/, '');
  var m = /\b([45]\d\d)\b/.exec(String(err.message).split(where).join(''));
  return m ? +m[1] : 0;
}

// cb(err, body, status): status is TMDB's refusal, as 401 for a key it does not take.
function tmdb(c, pathAndQuery, cb) {
  var url = API + pathAndQuery + (pathAndQuery.indexOf('?') === -1 ? '?' : '&') + 'api_key=' + c.key;
  getJson(url, function (err, body) { cb(err || null, body || null, refusedWith(err, url)); });
}

function yearOf(date) {
  var m = /^(\d{4})/.exec(String(date || ''));
  return m ? +m[1] : null;
}

// One title in full, with where it is in Italy; kept six hours.
function detail(c, kind, id, cb) {
  var key = kind + ':' + id, hit = details[key];
  if (hit && nowMs() - hit.at < DETAIL_TTL_MS) return cb(hit.value);
  tmdb(c, '/' + kind + '/' + id + '?language=' + LANGUAGE + '&append_to_response=watch/providers', function (err, body) {
    if (err || !body || !body.id) return cb(null);
    keep(details, key, body, DETAIL_MAX);
    cb(body);
  });
}

function names(list) {
  var seen = {}, out = [];
  (isArray(list) ? list : []).forEach(function (p) {
    var n = p && String(p.provider_name || ''), k = serviceKey(n);
    if (n && !seen[k]) { seen[k] = true; out.push({ key: k, name: n }); }
  });
  return out;
}

/*
 * A TMDB title as the view shows a hit: apps to open it on, the services
 * that stream it with no app here, and those that rent or sell it.
 */
function fromTmdb(d, kind, apps) {
  var where = (d['watch/providers'] && d['watch/providers'].results && d['watch/providers'].results[REGION]) || {};
  var stream = names([].concat(where.flatrate || [], where.free || [], where.ads || []));
  var onApps = [], also = [];
  stream.forEach(function (s) {
    var app = apps[s.key];
    if (app) onApps.push({ id: app.id, title: app.title, icon: app.icon });
    else also.push(s.name);
  });
  var streamed = {};
  stream.forEach(function (s) { streamed[s.key] = true; });
  var paid = function (list) { return names(list).filter(function (s) { return !streamed[s.key]; }).map(function (s) { return s.name; }); };
  var runtime = kind === 'movie' ? d.runtime : isArray(d.episode_run_time) ? d.episode_run_time[0] : null;
  var picture = d.backdrop_path ? IMAGES + 'w780' + d.backdrop_path : d.poster_path ? IMAGES + 'w342' + d.poster_path : null;
  return {
    tmdb: d.id, title: String(d.title || d.name || ''), original: String(d.original_title || d.original_name || ''),
    kind: kind === 'movie' ? 'film' : 'series', year: yearOf(d.release_date || d.first_air_date),
    minutes: typeof runtime === 'number' && runtime > 0 ? runtime : null,
    genre: (isArray(d.genres) ? d.genres : []).map(function (g) { return g && g.name; }).filter(Boolean).slice(0, 3).join(', ') || null,
    rating: null, poster: picture, apps: onApps, also: also, rent: paid(where.rent), buy: paid(where.buy)
  };
}

/*
 * cb(titles): null without a key, false with { refused } when TMDB failed.
 * sofar is filled title by title, for an answer the deadline cuts short.
 */
function tmdbFind(query, apps, cb, sofar) {
  var c = config();
  if (!c) return cb(null);
  var asked = squash(query), hit = queries[asked];
  if (hit && nowMs() - hit.at < QUERY_TTL_MS) return found(null, hit.value, 0);
  tmdb(c, '/search/multi?language=' + LANGUAGE + '&region=' + REGION + '&include_adult=false&query=' + encodeURIComponent(query), found);
  function found(err, body, status) {
    if (err) return cb(false, { refused: status === 401 });
    if (!body || !isArray(body.results)) return cb([]);
    if (!hit) keep(queries, asked, body, QUERY_MAX);
    var wanted = body.results.filter(function (r) { return r && (r.media_type === 'movie' || r.media_type === 'tv') && r.id; }).slice(0, TITLES);
    var left = wanted.length;
    if (!left) return cb([]);
    wanted.forEach(function (r, i) {
      detail(c, r.media_type, r.id, function (d) {
        sofar[i] = d ? fromTmdb(d, r.media_type, apps) : null;
        if (--left === 0) cb(sofar.filter(Boolean));
      });
    });
  }
}

function jellyfinFind(query, cb) {
  if (!jellyfin || !jellyfin.search) return cb(null);
  jellyfin.search(query, function (items) { cb(items); });
}

/*
 * The same title in the library: by the TMDB id Jellyfin keeps, else by name
 * and year. The kind first, since TMDB numbers films and series apart.
 */
function sameTitle(item, hit) {
  if (item.kind !== hit.kind) return false;
  if (item.tmdb && String(item.tmdb) === String(hit.tmdb)) return true;
  var name = squash(item.title);
  if (name !== squash(hit.title) && name !== squash(hit.original)) return false;
  return !item.year || !hit.year || Math.abs(item.year - hit.year) <= 1;
}

function jellyfinLinked() {
  return !!(jellyfin && jellyfin.status && jellyfin.status().configured);
}

/*
 * { ok, query, results, elsewhere, tmdb, jellyfin, jellyfinLinked,
 * tmdbFailed, tmdbRefused, partial }: tmdb and jellyfinLinked say what is
 * linked, jellyfin that the library answered, partial that the deadline
 * came first. A search overtaken by a newer one is answered at once,
 * { stale: true } with no results.
 */
function find(query, cb) {
  query = String(query || '').trim().slice(0, 80);
  if (!enabledFn()) return cb({ ok: false, error: msg('srv.home.searchOff', 'search is switched off in Glasshouse Home\'s settings') });
  if (!query) return cb({ ok: true, query: query, results: [], elsewhere: 0 });
  var mine = ++generation, answered = false;
  if (overtake) overtake();
  var stop = overtake = function () { answer({ ok: true, query: query, stale: true, results: [], elsewhere: 0 }); };
  var got = { tmdb: undefined, failure: null, jellyfin: undefined }, sofar = [];
  var apps = null;
  var timer = setTimeout(function () { done(true); }, deadlineMs);
  function answer(r) {
    if (answered) return;
    answered = true;
    clearTimeout(timer);
    if (overtake === stop) overtake = null;
    cb(r);
  }
  appsFn(function (list) {
    apps = list || [];
    tmdbFind(query, appsByService(apps), function (r, failure) { got.tmdb = r; got.failure = failure || null; done(false); }, sofar);
    jellyfinFind(query, function (r) { got.jellyfin = r; done(false); });
  });
  function done(late) {
    if (answered || mine !== generation) return;
    if (!late && (got.tmdb === undefined || got.jellyfin === undefined)) return;
    /** @type {any} */
    var jfApp = null;
    (apps || []).forEach(function (a) { if (!jfApp && JELLYFIN_APP.test(a.title)) jfApp = a; });
    var tmdbHits = got.tmdb === undefined ? sofar.filter(Boolean) : got.tmdb || [];
    var library = got.jellyfin === undefined ? null : got.jellyfin;
    var hits = tmdbHits.slice(), own = [];
    var chip = jfApp && { id: jfApp.id, title: jfApp.title, icon: jfApp.icon ? '/api/home/icon?id=' + encodeURIComponent(jfApp.id) : null };
    // Without Jellyfin's app here, the library is named as a service with no app.
    (library || []).forEach(function (item) {
      /** @type {any} */
      var hit = null;
      hits.forEach(function (h) { if (!hit && sameTitle(item, h)) hit = h; });
      if (hit) {
        if (!hit.jellyfin) { hit.jellyfin = true; if (chip) hit.apps.unshift(chip); else hit.also.unshift('Jellyfin'); }
        return;
      }
      own.push({ title: item.title, kind: item.kind, year: item.year, minutes: item.minutes, genre: item.genre || null, rating: null,
        poster: item.image, apps: chip ? [chip] : [], also: chip ? [] : ['Jellyfin'], rent: [], buy: [], jellyfin: true });
    });
    // The library's own first; then what is to watch here; then what is only rented, sold or not here at all.
    var watchable = hits.filter(function (h) { return h.apps.length || h.also.length; });
    var rest = hits.filter(function (h) { return !h.apps.length && !h.also.length; });
    var out = own.concat(watchable, rest.filter(function (h) { return h.rent.length || h.buy.length; }));
    var elsewhere = rest.filter(function (h) { return !h.rent.length && !h.buy.length; }).length;
    listed = {};
    answer({ ok: true, query: query, elsewhere: elsewhere, tmdb: !!config(), jellyfin: library !== null,
      jellyfinLinked: library !== null || jellyfinLinked(), tmdbFailed: got.tmdb === false,
      tmdbRefused: !!(got.failure && got.failure.refused), partial: late,
      results: out.map(function (h, i) {
        var id = mine + '.' + i;
        listed[id] = h.apps.map(function (a) { return a.id; });
        return { id: id, title: h.title, kind: h.kind, year: h.year, minutes: h.minutes, genre: h.genre, rating: h.rating,
          poster: h.poster, apps: h.apps, also: h.also, rent: h.rent, buy: h.buy };
      }) });
  }
}

// { id, app }: an app the last search offered for that title, opened at its start.
function open(body, cb) {
  var id = body && String(body.id || ''), app = body && String(body.app || '');
  if (!listed.hasOwnProperty(id) || listed[id].indexOf(app) === -1) {
    return cb({ ok: false, error: msg('srv.home.searchGone', 'that is no longer in the results') });
  }
  if (!launchFn) return cb({ ok: false, error: 'no launcher' });
  launchFn(app, null, function (r) {
    if (r && r.ok) openedFn(app);
    cb(r);
  });
}

function blocked() { return null; }

function status() { return { ok: true, configured: !!config() }; }

function pair(origin) {
  if (!origin) return { ok: false, error: msg('srv.home.jfNoNetwork', 'the TV has no address a phone can reach') };
  var now = nowMs();
  for (var k in codes) if (codes[k] < now) delete codes[k];
  // The one shown is kept as the settings ask again, so the QR code stays put.
  for (var c in codes) {
    codes[c] = now + CODE_TTL_MS;
    return { ok: true, url: origin + '/tmdb?c=' + c, expiresIn: CODE_TTL_MS };
  }
  var code = crypto.randomBytes(8).toString('hex');
  codes[code] = now + CODE_TTL_MS;
  return { ok: true, url: origin + '/tmdb?c=' + code, expiresIn: CODE_TTL_MS };
}

// A code in use on the phone stays good for another ten minutes.
function codeValid(code) {
  if (typeof code !== 'string' || !codes.hasOwnProperty(code) || codes[code] < nowMs()) return false;
  codes[code] = nowMs() + CODE_TTL_MS;
  return true;
}

/*
 * From the phone: { c, key }, or { c, check: true } as its page opens. The
 * key is tried with TMDB before it is kept.
 */
function link(body, cb) {
  if (!body || !codeValid(body.c)) return cb({ ok: false, expired: true, error: msg('srv.home.tmdbExpired', 'This code has expired. Open Search in the TV\'s Home settings for a new one.') });
  if (body.check === true) return cb({ ok: true, valid: true });
  var key = String(body.key || '').trim();
  if (!/^[0-9a-f]{32}$/i.test(key)) return cb({ ok: false, error: msg('srv.home.tmdbKey', 'A TMDB API key is 32 letters and digits, from themoviedb.org, Settings, API') });
  tmdb({ key: key }, '/configuration', function (err, conf, status) {
    // Not lib/fetch's own words, which name the address with the key in it.
    if (err && status === 401) return cb({ ok: false, error: msg('srv.home.tmdbNotAccepted', 'TMDB did not accept the key. It needs the API key, not the read access token.') });
    if (err && /** @type {any} */ (err).offline) return cb({ ok: false, error: err.message });
    if (err) return cb({ ok: false, error: msg('srv.home.tmdbNoAnswer', 'TMDB did not answer. Try again in a few minutes.') });
    if (!conf || !conf.images) return cb({ ok: false, error: msg('srv.home.tmdbBad', 'TMDB did not take the key') });
    try {
      util.writeJsonAtomic(file(), { key: key }, 384);
    } catch (e) {
      return cb({ ok: false, error: msg('srv.home.tmdbSaveFailed', 'could not save the TMDB key') });
    }
    delete codes[body.c];
    cfg = null;
    details = {};
    queries = {};
    console.log('home: TMDB linked from a phone');
    cb({ ok: true });
  });
}

function forget(cb) {
  util.unlinkQuiet(file());
  cfg = null;
  details = {};
  queries = {};
  cb({ ok: true, configured: false });
}

module.exports = {
  init: init,
  find: find,
  open: open,
  blocked: blocked,
  status: status,
  pair: pair,
  codeValid: codeValid,
  link: link,
  forget: forget
};
