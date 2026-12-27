/*
 * lib/routes-auror.js - AUROR's own HTTP routes: its /api/home additions, the
 * phone pages its QR codes open, and the access checks they need. Kept apart
 * from Glasshouse's route modules so a merge of Glasshouse touches them little.
 * Strict ES5: runs on Node 0.10 / 0.12.
 */
var fs = require('fs');
var msg = require('./say').msg;
var say = require('./say');
var aurorUpdate = require('./auror-autoupdate');
var aurorTv = require('./auror-tv');
var aurorBeat = require('./auror-beat');
var aurorHa = require('./auror-ha');
var aurorWake = require('./auror-wake');
var aurorSong = require('./auror-song');

var config = null;
var fromTV = null;
var hostAllowed = null;
var tokenMatches = null;
var cookieToken = null;
var send = null;
var readJsonBody = null;
var postGuard = null;
var refuseUpload = null;
var sendIconFile = null;
var assetPath = null;
var lanOrigin = null;
var doControl = null;
/** @type {typeof import('./screensavers') | null} */
var screensaversModule = null;
/** @type {typeof import('./home') | null} */
var homeModule = null;

function init(ctx) {
  ctx = ctx || {};
  if (ctx.config !== undefined) config = ctx.config;
  if (ctx.fromTV !== undefined) fromTV = ctx.fromTV;
  if (ctx.hostAllowed !== undefined) hostAllowed = ctx.hostAllowed;
  if (ctx.tokenMatches !== undefined) tokenMatches = ctx.tokenMatches;
  if (ctx.cookieToken !== undefined) cookieToken = ctx.cookieToken;
  if (ctx.send !== undefined) send = ctx.send;
  if (ctx.readJsonBody !== undefined) readJsonBody = ctx.readJsonBody;
  if (ctx.postGuard !== undefined) postGuard = ctx.postGuard;
  if (ctx.refuseUpload !== undefined) refuseUpload = ctx.refuseUpload;
  if (ctx.sendIconFile !== undefined) sendIconFile = ctx.sendIconFile;
  if (ctx.assetPath !== undefined) assetPath = ctx.assetPath;
  if (ctx.lanOrigin !== undefined) lanOrigin = ctx.lanOrigin;
  if (ctx.doControl !== undefined) doControl = ctx.doControl;
  if (ctx.screensaversModule !== undefined) screensaversModule = ctx.screensaversModule;
  if (ctx.homeModule !== undefined) homeModule = ctx.homeModule;
}

/*
 * A name only the home network can answer for: with no dot, or ending as
 * routers and mDNS end theirs. A page elsewhere cannot have one, so it cannot
 * reach the TV under it through DNS rebinding.
 */
var HOME_NAME = /^[a-z0-9-]+$|\.(local|lan|home|internal|home\.arpa)$/i;

/*
 * AUROR's routes link accounts, list albums and hand out the codes in the QR
 * codes: refused under a name a rebinding page can have, unless the token
 * comes with the request. An IP address, localhost and the names in
 * apps.hosts are as in lib/routes (hostAllowed). True when refused.
 */
function aurorForeignHost(req, res, u, pathname) {
  var name = String(req.headers.host || '').replace(/:\d*$/, '').replace(/\.$/, '');
  if (hostAllowed(req) || HOME_NAME.test(name) || aurorTokenGiven(u.query, req)) return false;
  return aurorRefuse(req, res, pathname, msg('srv.auror.hostRefused',
    'AUROR does not answer under this address: use the TV\'s IP address, or add the name to apps.hosts in config.json.'));
}

// The TV's own pages ask for localhost; a page reached through a rebinding
// name comes from 127.0.0.1 as well, but under its own name.
function aurorFromTVPage(req) {
  return fromTV(req) && hostAllowed(req);
}

// A LAN scanner would otherwise fill tvweb.log on the TV's storage.
var aurorRefusalsLogged = {};
function aurorRefuse(req, res, pathname, error) {
  var address = (req.connection && req.connection.remoteAddress) || '';
  var seen = address + ' ' + pathname, nowMs = Date.now();
  if (!(aurorRefusalsLogged[seen] > nowMs - 60000)) {
    if (Object.keys(aurorRefusalsLogged).length >= 64) aurorRefusalsLogged = {};
    aurorRefusalsLogged[seen] = nowMs;
    console.log('auror: refused ' + pathname + ' from ' + address + ' Host ' + String(req.headers.host || ''));
  }
  send(res, 403, JSON.stringify({ ok: false, error: error }));
  return true;
}

/*
 * What answers only the TV's own pages, not even the dashboard's token opening
 * it: Home Assistant's panel, which acts with the owner's long-lived token,
 * what is fetched with the owner's Immich and Jellyfin keys, and the photos
 * behind Home. Only the panel's refusal reaches a page.
 */
var TV_ONLY = {
  '/api/home/ha/states': true, '/api/home/ha/camera': true, '/api/home/ha/act': true,
  '/api/home/immich/album': true, '/api/home/immich/thumb': true, '/api/home/immich/video': true, '/api/home/immich/memories': true,
  '/api/home/jellyfin': true, '/api/home/jellyfin/image': true, '/api/home/photo': true
};
// The same for a GET alone: the dashboard POSTs here to choose the screen saver's album.
var TV_ONLY_GET = { '/api/home/immich/saver': true };

// True when refused, the reply sent.
function aurorTvOnly(req, res, pathname) {
  if (!TV_ONLY[pathname] && !(req.method === 'GET' && TV_ONLY_GET[pathname])) return false;
  if (aurorFromTVPage(req)) return false;
  return aurorRefuse(req, res, pathname, pathname.indexOf('/api/home/ha/') === 0
    ? msg('srv.auror.haTvOnly', 'Home Assistant\'s panel answers only the TV itself.') : 'This answers only the TV itself.');
}

// The token as authed() in lib/routes reads it. Unlike authed(), a request
// from the TV is not let through without it, since a rebinding name reaches
// 127.0.0.1 too. Check this when a sync changes how authed() reads the token.
function aurorTokenGiven(q, req) {
  if (!config.token) return false;
  var bearer = /^Bearer\s+(\S+)$/i.exec((req.headers && req.headers.authorization) || '');
  if (bearer && tokenMatches(bearer[1])) return true;
  if (q && tokenMatches(q.k)) return true;
  return !!(cookieToken && tokenMatches(cookieToken(req)));
}

// The SSH switch: from the TV's own pages, or from the network with the token presented.
function aurorSshWritable(req, q) {
  return aurorFromTVPage(req) || (!!config.allowControl && !!config.token && aurorTokenGiven(q, req));
}

// SSH's state with whether this caller may switch it; whether the root password lets in only to one who may.
function aurorSshReply(req, q, reply) {
  var writable = aurorSshWritable(req, q);
  var needsToken = !aurorFromTVPage(req) && !!config.allowControl && !writable;
  return function (r) {
    if (r) {
      r.writable = writable;
      r.needsToken = needsToken;
      if (!writable) { delete r.passwordNow; delete r.passwordAfterReboot; }
    }
    reply(r);
  };
}

function aurorSshSwitch(req, res, u, pathname, body, reply) {
  if (!aurorSshWritable(req, u.query)) {
    return aurorRefuse(req, res, pathname, msg('srv.auror.sshNeedsToken', 'Switching SSH from another device needs a token in config.json.'));
  }
  return aurorTv.setSsh(!!(body && body.on === true), aurorSshReply(req, u.query, reply));
}

// What /api/home/catalogue adds for the view's own settings, before its hash.
function decorateCatalogue(c) {
  c.jellyfin = homeModule.jellyfin.status();
  c.tmdb = homeModule.search.status();
  c.immich = homeModule.immich.status();
  c.ha = aurorHa.status();
  c.update = aurorUpdate.status();
  // AUROR: its power button and switching off after the screen saver go with allowPower.
  c.power = !!config.allowPower;
  // Why Mimus cannot follow the beat on this TV, for its setting's line (lib/auror-beat).
  c.beat = { unavailable: aurorBeat.unavailable() };
  c.saver = screensaversModule ? { mode: screensaversModule.screensaverMode(), level: screensaversModule.screensaverLevel(),
    available: !screensaversModule.heldBack() } : null;
}

// The view's language, for the screen savers, which have none of their own: noted at each beat.
function noteBeat(req) {
  homeModule.noteViewLang(say.langOf(req) || 'en');
}

// A GET under /api/home that is AUROR's. True when answered.
function handleHomeGet(req, res, u, pathname, reply) {
  if (pathname === '/api/home/look') {
    var look = { ok: true, look: homeModule.layout().look, lang: homeModule.viewLang(), music: false, beat: null };
    homeModule.musicPlaying(function (playing) {
      // The AUROR screen saver asks every 5 s: the beat's capture runs only while it does (lib/auror-beat).
      aurorBeat.polled(playing);
      // A music app said to play that the capture hears silent is paused.
      var music = look.music = playing && !aurorBeat.silent();
      if (music && aurorBeat.followed(look.look)) {
        look.beat = aurorBeat.beat();
        // The saver stops asking for a beat that cannot come.
        var never = aurorBeat.unavailable();
        if (never) look.beatUnavailable = never;
      }
      if (!music) return reply(look);
      // The song's title and artist, where the TV names them (lib/auror-song).
      aurorSong.read(function (song) {
        if (song) look.song = song;
        reply(look);
      });
    });
    return true;
  }
  /*
   * The saver's beat each second. No media read: that look's 4 s cache does
   * not merge reads in flight, so at 1 s it could start duplicate luna-send
   * children. Nor a poll: /api/home/look every 5 s starts and stops the capture.
   */
  if (pathname === '/api/home/look/beat') {
    reply({ ok: true, beat: aurorBeat.followed(homeModule.layout().look) ? aurorBeat.beat() : null,
      beatUnavailable: aurorBeat.unavailable() });
    return true;
  }
  var q = u.query || {};
  var routes = {
    '/api/home/jellyfin': function () { homeModule.jellyfin.shelf(reply); },
    '/api/home/jellyfin/status': function () { reply(homeModule.jellyfin.status()); },
    '/api/home/search/status': function () { reply(homeModule.search.status()); },
    // AUROR's top bar and settings (lib/auror-tv).
    '/api/home/network': function () { aurorTv.networkStatus(reply); },
    '/api/home/sleep': function () { aurorTv.sleepStatus(reply); },
    '/api/home/ssh': function () { aurorTv.sshStatus(aurorSshReply(req, u.query, reply)); },
    '/api/home/jellyfin/image': function () { homeModule.jellyfin.image(q, res); },
    '/api/home/photo': function () { sendPhoto(req, res, u); },
    '/api/home/gallery': function () { reply(homeModule.gallery.status()); },
    // Immich (lib/auror-immich): what the view shows, through this server with the key added.
    '/api/home/immich/status': function () { reply(homeModule.immich.status()); },
    '/api/home/immich/albums': function () { homeModule.immich.albums(reply); },
    '/api/home/immich/album': function () { homeModule.immich.album(String(q.id || ''), reply); },
    '/api/home/immich/thumb': function () { homeModule.immich.thumb(q, res); },
    // Home Assistant's panel (lib/auror-ha), through this server with the token added.
    '/api/home/ha/status': function () { reply(aurorHa.status()); },
    '/api/home/wake': function () { reply(aurorWake.status()); },
    '/api/home/ha/states': function () { aurorHa.states(reply); },
    '/api/home/ha/camera': function () { aurorHa.camera(q, res); },
    '/api/home/immich/memories': function () { homeModule.immich.memories(String(q.day || ''), reply); },
    // For the AUROR · Immich screen saver, which asks from the TV itself.
    '/api/home/immich/saver': function () { homeModule.immich.saverPhotos(reply); },
    '/api/home/immich/video': function () { homeModule.immich.video(q, req, res); }
  };
  if (!Object.prototype.hasOwnProperty.call(routes, pathname)) return false;
  if (!aurorTvOnly(req, res, pathname) && !aurorForeignHost(req, res, u, pathname)) routes[pathname]();
  return true;
}

// A POST under /api/home that is AUROR's, its JSON body read. True when answered.
function handleHomePost(req, res, u, pathname, body, reply) {
  var routes = {
    '/api/home/look': function () { homeModule.setLook(body, reply); },
    // AUROR's 24-hour clock switch: the TV's own setting (lib/clock), as the Advanced tab's.
    '/api/home/clock': function () { doControl('clockHour12', !!(body && body.hour12 === true), reply); },
    // Settings' Test under Mimus on the beat. trigger() is a toggle, but no saver is up while Home is.
    '/api/home/saver/test': function () { doControl('screensaver', null, reply); },
    '/api/home/jellyfin/pair': function () { reply(homeModule.jellyfin.pair(lanOrigin())); },
    '/api/home/jellyfin/forget': function () { homeModule.jellyfin.forget(reply); },
    // The view's AUROR screen saver switch, with its brightness and, as an option, Immich's photos.
    '/api/home/screensaver': function () {
      if (!screensaversModule) return reply({ ok: false, error: 'screen savers unavailable' });
      // With photos, AUROR's with Immich's photos (assets/screensavers/auror-immich).
      var saverMode = body && body.on === true ? (body.photos === true ? 'auror-immich' : 'auror') : 'stock';
      screensaversModule.setScreensaver(saverMode, body && body.bright === true ? 'bright' : 'dim', reply);
    },
    '/api/home/autoupdate': function () { aurorUpdate.setAuto(!!(body && body.auto === true), reply); },
    '/api/home/updatenow': function () { aurorUpdate.updateNow(reply); },
    '/api/home/sleep': function () {
      if (body && body.next === true) return aurorTv.nextSleep(reply);
      aurorTv.setSleep(body && body.minutes, reply);
    },
    '/api/home/poweroff': function () { aurorTv.powerOff(reply); },
    '/api/home/ssh': function () { aurorSshSwitch(req, res, u, pathname, body, reply); },
    '/api/home/search/pair': function () { reply(homeModule.search.pair(lanOrigin())); },
    '/api/home/search/forget': function () { homeModule.search.forget(reply); },
    '/api/home/gallery': function () {
      var galleryNow = homeModule.gallery.setSettings(body);
      if (galleryNow.ok) galleryNow.wallpapers = homeModule.viewWallpapers();
      reply(galleryNow);
    },
    '/api/home/gallery/pair': function () { reply(homeModule.gallery.pair(lanOrigin())); },
    '/api/home/immich/pair': function () { reply(homeModule.immich.pair(lanOrigin())); },
    '/api/home/ha/pair': function () { reply(aurorHa.pair(lanOrigin())); },
    '/api/home/ha/forget': function () { aurorHa.forget(reply); },
    '/api/home/ha/act': function () { aurorHa.act(body, reply); },
    '/api/home/ha/dashboard': function () { aurorHa.openDashboard(reply); },
    // The computer Steam Link wakes (lib/auror-wake).
    '/api/home/wake': function () { aurorWake.save(body, reply); },
    '/api/home/wake/find': function () { aurorWake.find(body && body.ip, reply); },
    '/api/home/wake/send': function () { aurorWake.wake(reply); },
    '/api/home/immich/forget': function () { homeModule.immich.forget(reply); },
    '/api/home/immich/saver': function () { homeModule.immich.setSaverAlbum(body && body.album !== undefined ? body.album : null, reply); }
  };
  if (!Object.prototype.hasOwnProperty.call(routes, pathname)) return false;
  if (!aurorTvOnly(req, res, pathname) && !aurorForeignHost(req, res, u, pathname)) routes[pathname]();
  return true;
}

// A phone page's static file, by name in assets/.
function sendPage(res, name) {
  var page = assetPath(name);
  if (!page) return send(res, 404, 'page missing', 'text/plain');
  fs.readFile(page, function (err, buf) {
    if (err) return send(res, 500, 'could not read the page', 'text/plain');
    send(res, 200, buf, 'text/html; charset=utf-8');
  });
}

// The services linked from a phone: each one's page in assets/, and what keeps the details it sends.
var LINKED = {
  jellyfin: { page: 'jellyfin-phone.html', link: function (body, cb) { homeModule.jellyfin.link(body, cb); } },
  // TMDB's key, for AUROR's search (lib/auror-search).
  tmdb: { page: 'search-phone.html', link: function (body, cb) { homeModule.search.link(body, cb); } },
  immich: { page: 'immich-phone.html', link: function (body, cb) { homeModule.immich.link(body, cb); } },
  ha: { page: 'ha-phone.html', link: aurorHa.link }
};

/*
 * A service's page for a phone, and the details it sends, which only a live
 * code from the TV's settings lets in and which are tried before they are kept.
 */
function handleLinkPhone(req, res, pathname, name) {
  if (pathname === '/' + name && req.method === 'GET') return sendPage(res, LINKED[name].page);
  if (pathname === '/' + name + '/link' && req.method === 'POST') {
    return readJsonBody(req, res, function (body) {
      LINKED[name].link(body, function (r) { answerPhone(res, r); });
    });
  }
  notFound(res);
}

// needUser: Jellyfin asking which user, for the page to offer them.
function answerPhone(res, r) { send(res, r.ok || r.needUser ? 200 : r.expired ? 403 : 400, JSON.stringify(r)); }

function notFound(res) { send(res, 404, JSON.stringify({ ok: false, error: 'not found' })); }

// One of AUROR's photos (lib/auror-gallery), or with thumb, its small copy.
function sendPhoto(req, res, u) {
  var q = u.query || {};
  var photo = homeModule.gallery.file(String(q.id || ''), q.thumb === '1');
  if (!photo) return send(res, 404, JSON.stringify({ ok: false, error: 'no such photo' }));
  sendIconFile(req, res, photo, function (status, error) {
    send(res, status, JSON.stringify({ ok: false, error: error }));
  }, 'image/jpeg');
}

/*
 * The page for AUROR's photos, from a phone or computer: the code in the
 * QR code of Home's settings stands in for the token, as for TMDB's key.
 */
function handlePhotosPhone(req, res, u, pathname) {
  var gallery = homeModule.gallery, q = u.query || {};
  var answer = function (r) { send(res, r.ok ? 200 : (r.status || 400), JSON.stringify(r)); };
  if (pathname === '/photos' && req.method === 'GET') return sendPage(res, 'gallery-phone.html');
  if (!gallery.codeValid(String(q.c || ''))) {
    return send(res, 403, JSON.stringify({ ok: false, expired: true,
      error: msg('srv.auror.photoExpired', 'This link has expired. Open Backgrounds in the TV\'s Home settings for a new one.') }));
  }
  if (pathname === '/photos/list' && req.method === 'GET') return answer(gallery.status());
  if (pathname === '/photos/thumb' && req.method === 'GET') return sendPhoto(req, res, { query: { id: q.id, thumb: '1' } });
  if (pathname === '/photos/upload' && req.method === 'POST') {
    if (!postGuard(req, res, 'image/jpeg', true)) return;
    return gallery.upload(req, String(q.kind || ''), String(q.id || ''), function (r) {
      // Too big is cut off; full or busy is said once the body is in, so the phone reads it, not a lost connection.
      if (!r.ok && (r.status === 413 || r.status === 411)) return refuseUpload(req, res, r.error, r.status);
      if (r.ok || req.complete) return answer(r);
      req.on('end', function () { answer(r); });
      req.resume();
    });
  }
  if (/^\/photos\/(remove|use|settings)$/.test(pathname) && req.method === 'POST') {
    return readJsonBody(req, res, function (body) {
      if (pathname === '/photos/remove') return answer(gallery.remove(body.id));
      if (pathname === '/photos/use') return answer(gallery.setSettings({ mode: 'one', photo: body.id }));
      answer(gallery.setSettings({ mode: body.mode, every: body.every }));
    });
  }
  notFound(res);
}

// Home Assistant's page also chooses the entities for the TV (lib/auror-ha), with the same code.
function handleHaPhone(req, res, u, pathname) {
  function answer(r) { answerPhone(res, r); }
  if (pathname === '/ha/entities' && req.method === 'GET') return aurorHa.entities(String((u.query && u.query.c) || ''), answer);
  if (pathname === '/ha/choose' && req.method === 'POST') return readJsonBody(req, res, function (body) { aurorHa.choose(body, answer); });
  handleLinkPhone(req, res, pathname, 'ha');
}

/*
 * Jellyfin, TMDB, Immich, Home Assistant and AUROR's photos from a phone: the
 * one-time code in the TV's QR code stands in for the token. True when answered.
 */
function handlePhoneRoute(req, res, u, pathname) {
  var name = String(pathname).split('/')[1];
  if (name === 'ha') handleHaPhone(req, res, u, pathname);
  else if (homeModule && name === 'photos') handlePhotosPhone(req, res, u, pathname);
  else if (homeModule && Object.prototype.hasOwnProperty.call(LINKED, name)) handleLinkPhone(req, res, pathname, name);
  else return false;
  return true;
}

module.exports = {
  init: init,
  decorateCatalogue: decorateCatalogue,
  noteBeat: noteBeat,
  handleHomeGet: handleHomeGet,
  handleHomePost: handleHomePost,
  handlePhoneRoute: handlePhoneRoute
};
