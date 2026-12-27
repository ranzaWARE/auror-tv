/* Jellyfin for Glasshouse Home's Top Shelf: what is being watched, or else
 * what was added last, from the owner's own server. Linked from a phone with
 * a one-time code shown as a QR code on the TV, so the API key is never typed
 * with the remote; it is kept in jellyfin.json (0600) and never sent back.
 * Strict ES5 for the TV's Node 0.10/0.12. */
var parseUrl = require('url').parse;
var auror = require('./auror-request');
var msg = require('./say').msg;

var REQUEST_MS = 4000;
var SHELF_TTL_MS = 60000;
var CODE_TTL_MS = 10 * 60000;
var SHELF_ITEMS = 3;
var SEARCH_ITEMS = 8;
var IMAGE_WIDTH = 480;
var AUTH = 'MediaBrowser Client="Glasshouse", Device="LG TV", DeviceId="glasshouse-home", Version="1"';

// What is linked: { server, key, userId, userName }.
var linked = require('./auror-link').create({ file: 'jellyfin.json', page: '/jellyfin', codeMs: CODE_TTL_MS, read: function (raw) {
  if (typeof raw.server !== 'string' || typeof raw.key !== 'string' || typeof raw.userId !== 'string') return null;
  return { server: raw.server, key: raw.key, userId: raw.userId, userName: String(raw.userName || '') };
} });
var nowMs = Date.now;
var shelfCache = null;
var shelfWaiting = null;

function init(dir, now) {
  linked.init(dir, now);
  nowMs = now || Date.now;
  shelfCache = null;
  shelfWaiting = null;
}

// A GET to the server: cb(err, status, body), as lib/auror-request answers.
function request(c, pathAndQuery, raw, cb) {
  auror.request(c.server + pathAndQuery, { raw: raw, ms: REQUEST_MS, headers: { 'Authorization': AUTH + ', Token="' + c.key + '"' } }, cb);
}

// Asked at the path of 10.9 and later, then, on a 404, at the one before it.
function requestEither(c, now, old, cb) {
  request(c, now, false, function (err, status, body) {
    if (!err && status === 404) return request(c, old, false, cb);
    cb(err, status, body);
  });
}

/*
 * Jellyfin 10.9 moved the per-user lists from /Users/{id}/Items/... to
 * /UserItems/... and /Items/Latest with ?userId=; the old paths are kept as
 * obsolete.
 */
function userList(c, kind, cb) {
  var q = 'limit=' + SHELF_ITEMS + '&fields=PrimaryImageAspectRatio&enableImageTypes=Primary,Backdrop,Thumb&imageTypeLimit=1';
  var uid = encodeURIComponent(c.userId);
  var now = kind === 'resume' ? '/UserItems/Resume?mediaTypes=Video&userId=' + uid + '&' + q
    : '/Items/Latest?includeItemTypes=Movie,Episode,Series&userId=' + uid + '&' + q;
  var old = kind === 'resume' ? '/Users/' + uid + '/Items/Resume?MediaTypes=Video&' + q
    : '/Users/' + uid + '/Items/Latest?IncludeItemTypes=Movie,Episode,Series&' + q;
  // null when not answered; with true when the server refused the key.
  requestEither(c, now, old, function (err, status, body) {
    if (!err && (status === 401 || status === 403)) return cb(null, true);
    if (err || status !== 200 || !body) return cb(null);
    // Resume answers { Items: [...] }, Latest a bare list.
    var items = Array.isArray(body) ? body : body.Items;
    cb(Array.isArray(items) ? items : []);
  });
}

// A 16:9 picture for the card: an episode's own still, else a thumb or backdrop.
function picture(it) {
  var tags = it.ImageTags || {};
  if (it.Type === 'Episode' && tags.Primary) return { id: it.Id, type: 'Primary', tag: tags.Primary };
  if (tags.Thumb) return { id: it.Id, type: 'Thumb', tag: tags.Thumb };
  if (it.BackdropImageTags && it.BackdropImageTags.length) return { id: it.Id, type: 'Backdrop', tag: it.BackdropImageTags[0] };
  if (it.ParentThumbItemId && it.ParentThumbImageTag) return { id: it.ParentThumbItemId, type: 'Thumb', tag: it.ParentThumbImageTag };
  if (it.ParentBackdropItemId && it.ParentBackdropImageTags && it.ParentBackdropImageTags.length) {
    return { id: it.ParentBackdropItemId, type: 'Backdrop', tag: it.ParentBackdropImageTags[0] };
  }
  if (tags.Primary) return { id: it.Id, type: 'Primary', tag: tags.Primary };
  return null;
}

// That picture's address here, or null.
function pictureUrl(it) {
  var pic = picture(it);
  return pic ? '/api/home/jellyfin/image?id=' + encodeURIComponent(pic.id) + '&type=' + pic.type + '&tag=' + encodeURIComponent(pic.tag) : null;
}

function card(it) {
  var episode = it.Type === 'Episode';
  var played = it.UserData && typeof it.UserData.PlayedPercentage === 'number' ? it.UserData.PlayedPercentage : null;
  return {
    id: String(it.Id || ''),
    title: String((episode && it.SeriesName) || it.Name || ''),
    // The view words the line under the title: season and episode, or the kind.
    kind: episode ? 'episode' : it.Type === 'Series' ? 'series' : 'movie',
    season: episode && typeof it.ParentIndexNumber === 'number' ? it.ParentIndexNumber : null,
    episode: episode && typeof it.IndexNumber === 'number' ? it.IndexNumber : null,
    name: episode ? String(it.Name || '') : '',
    year: typeof it.ProductionYear === 'number' ? it.ProductionYear : null,
    progress: played === null ? null : Math.max(0, Math.min(100, Math.round(played))),
    image: pictureUrl(it)
  };
}

/*
 * What the Top Shelf shows: { state: 'off' | 'offline' | 'refused' | 'resume' | 'latest' | 'empty', items }:
 * refused when the server no longer takes the key.
 * Kept a minute, so moving along the row and back does not ask again.
 */
function shelf(cb) {
  var c = linked.details();
  if (!c) return cb({ ok: true, state: 'off', items: [] });
  if (shelfCache && nowMs() - shelfCache.at < SHELF_TTL_MS) return cb(shelfCache.value);
  if (shelfWaiting) return shelfWaiting.push(cb);
  shelfWaiting = [cb];
  function answer(value) {
    // Not kept when another server was linked meanwhile.
    if (linked.details() === c) shelfCache = { at: nowMs(), value: value };
    var waiting = shelfWaiting;
    shelfWaiting = null;
    waiting.forEach(function (w) { w(value); });
  }
  userList(c, 'resume', function (resume, refused) {
    if (resume === null) return answer({ ok: true, state: refused ? 'refused' : 'offline', items: [] });
    if (resume.length) return answer({ ok: true, state: 'resume', items: resume.map(card) });
    userList(c, 'latest', function (latest, refused2) {
      if (latest === null) return answer({ ok: true, state: refused2 ? 'refused' : 'offline', items: [] });
      answer({ ok: true, state: latest.length ? 'latest' : 'empty', items: latest.map(card) });
    });
  });
}

/*
 * Films and series in the library whose names match, for the search
 * (lib/auror-search): { title, kind: 'film'|'series', year, minutes, genre,
 * tmdb, image }, or null with no server or no answer.
 */
function search(words, cb) {
  var c = linked.details();
  if (!c) return cb(null);
  var uid = encodeURIComponent(c.userId);
  var q = 'searchTerm=' + encodeURIComponent(words) + '&includeItemTypes=Movie,Series&recursive=true&limit=' + SEARCH_ITEMS +
    '&fields=ProductionYear,Genres,ProviderIds&enableImageTypes=Primary,Backdrop,Thumb&imageTypeLimit=1';
  requestEither(c, '/Items?userId=' + uid + '&' + q, '/Users/' + uid + '/Items?' + q, function (err, status, body) {
    if (err || status !== 200 || !body || !Array.isArray(body.Items)) return cb(null);
    cb(body.Items.filter(function (it) { return it && it.Id && it.Name; }).map(function (it) {
      var ids = it.ProviderIds || {};
      return {
        title: String(it.Name),
        kind: it.Type === 'Series' ? 'series' : 'film',
        year: typeof it.ProductionYear === 'number' ? it.ProductionYear : null,
        minutes: typeof it.RunTimeTicks === 'number' ? Math.round(it.RunTimeTicks / 600000000) || null : null,
        genre: Array.isArray(it.Genres) ? it.Genres.slice(0, 3).join(', ') : null,
        tmdb: ids.Tmdb || ids.tmdb || null,
        image: pictureUrl(it)
      };
    }));
  });
}

// One picture to res, from the server, with the key added here.
function image(query, res) {
  var c = linked.details();
  var id = String(query.id || ''), type = String(query.type || ''), tag = String(query.tag || '');
  if (!c || !/^[0-9a-f]{32}$/i.test(id) || ['Primary', 'Thumb', 'Backdrop'].indexOf(type) === -1 || !/^[0-9a-z]{1,64}$/i.test(tag)) return auror.refuse(res, 404);
  request(c, '/Items/' + id + '/Images/' + type + '?maxWidth=' + IMAGE_WIDTH + '&quality=85&tag=' + tag, true, function (err, status, upstream) {
    // Kept a day by the browser: the tag changes with the picture.
    auror.passPicture(res, err, status, upstream);
  });
}

function status() {
  var c = linked.details();
  if (!c) return { ok: true, configured: false };
  return { ok: true, configured: true, server: parseUrl(c.server).host, user: c.userName };
}

/*
 * From the phone: { c, server, key, user }, or { c, check: true } as its page
 * opens. The details are tried before they are kept. With more than one user
 * and none named, the reply lists them for the phone to offer.
 */
function link(body, cb) {
  if (!linked.codeValid(body.c)) return cb({ ok: false, expired: true, error: msg('srv.home.jfExpired', 'This code has expired. Open Jellyfin in the TV\'s Home settings for a new one.') });
  // The page asks first whether its code is still good.
  if (body.check === true) return cb({ ok: true, valid: true });
  var server = auror.serverAddress(body.server, /\/web(\/.*)?$/i);
  var key = String(body.key || '').trim();
  if (!server) return cb({ ok: false, error: msg('srv.home.jfServer', 'the server address is not valid') });
  if (!/^[0-9a-f]{32}$/i.test(key)) return cb({ ok: false, error: msg('srv.home.jfKey', 'an API key is 32 letters and digits, from Jellyfin\'s Dashboard, API Keys') });
  request({ server: server, key: key }, '/Users', false, function (err, st, users) {
    if (err) return cb({ ok: false, error: msg('srv.home.jfUnreachable', 'the server did not answer: {error}', { error: err.message }) });
    if (st === 401 || st === 403) return cb({ ok: false, error: msg('srv.home.jfRefused', 'the server refused the API key') });
    if (st !== 200 || !Array.isArray(users)) {
      return cb({ ok: false, error: msg('srv.home.jfNotJellyfin', 'that address did not answer as a Jellyfin server') });
    }
    var list = users.filter(function (u) { return u && typeof u.Id === 'string'; })
      .map(function (u) { return { id: u.Id, name: String(u.Name || u.Id) }; });
    var wanted = String(body.user || '');
    var hit = null;
    list.forEach(function (u) { if (u.id === wanted || u.name.toLowerCase() === wanted.toLowerCase()) hit = u; });
    if (!hit && list.length === 1) hit = list[0];
    if (!hit) return cb({ ok: false, needUser: true, users: list });
    if (!linked.keep({ server: server, key: key, userId: hit.id, userName: hit.name })) {
      return cb({ ok: false, error: msg('srv.home.jfSaveFailed', 'could not save the Jellyfin details') });
    }
    linked.codeUsed();
    shelfCache = null;
    console.log('home: Jellyfin linked from a phone, user ' + hit.name);
    cb({ ok: true, user: hit.name });
  });
}

function forget(cb) {
  linked.forget();
  shelfCache = null;
  cb({ ok: true, configured: false });
}

module.exports = {
  init: init,
  shelf: shelf,
  search: search,
  image: image,
  status: status,
  pair: linked.pair,
  link: link,
  forget: forget
};
