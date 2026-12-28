/* Who may reach AUROR's Home Assistant panel, Immich and Jellyfin routes and
 * SSH switch through routes.handleRequest: the HA panel and the routes that
 * fetch with the owner's keys only the TV's own pages, the SSH switch
 * those or a device on the network presenting the token. A page reached
 * through a rebinding name (evil.example resolving to 127.0.0.1) is refused
 * either way. Timers and Date.now run on a fake clock. Strict ES5. */
var assert = require('assert');
var events = require('events');
var fs = require('fs');
var os = require('os');
var path = require('path');

var now = 1000000;
var timers = [];
var realSetTimeout = setTimeout, realClearTimeout = clearTimeout, realDateNow = Date.now;
global.setTimeout = function (fn, ms) { var t = { fn: fn, ms: ms, at: now + ms }; timers.push(t); return t; };
global.clearTimeout = function (t) { var i = timers.indexOf(t); if (i !== -1) timers.splice(i, 1); };
Date.now = function () { return now; };
// Runs every timer due by now, as the clock reaching it would.
function advance(ms) {
  now += ms;
  timers.filter(function (t) { return t.at <= now; }).forEach(function (t) {
    global.clearTimeout(t);
    t.fn();
  });
}

var realLog = console.log;
var logged = [];
console.log = function () { logged.push(Array.prototype.join.call(arguments, ' ')); };
function say(line) { realLog.call(console, line); }

var routes = require('../server/lib/routes');
var aurorTv = require('../server/lib/auror-tv');
var aurorHa = require('../server/lib/auror-ha');

say('Running test-auror-access.js ...');

var dir = path.join(os.tmpdir(), 'auror-access-' + process.pid);
fs.mkdirSync(dir);
fs.mkdirSync(path.join(dir, 'proc'));
var dropbear = path.join(dir, 'dropbear');
fs.writeFileSync(dropbear, '');
var flag = path.join(dir, 'webosbrew_sshd_enabled');

aurorHa.init({ stateDir: dir });
aurorTv.init({
  luna: function (uri, params, cb) { cb(null); },
  control: function (kind, value, cb) { cb({ ok: true }); },
  procDir: path.join(dir, 'proc'), sshFlag: flag, dropbear: dropbear, sshStateDir: path.join(dir, 'sshd'),
  // dropbear goes to the background, where it is found by its name.
  spawn: function () {
    try { fs.mkdirSync(path.join(dir, 'proc', '4242')); } catch (e) {}
    fs.writeFileSync(path.join(dir, 'proc', '4242', 'comm'), 'dropbear\n');
    return { unref: function () {} };
  },
  kill: function () {},
  sshkeys: { status: function (cb) { cb({ passwordNow: true, passwordAfterReboot: true, keys: [] }); } }
});
var config = { token: '', allowControl: true, host: '::' };
// Immich, Jellyfin and the background photos answer here without the network, noting each route reached.
var reached = [];
function answers(name) {
  return function () {
    reached.push(name);
    var last = arguments[arguments.length - 1];
    if (typeof last === 'function') return last({ ok: true });
    last.writeHead(200);
    last.end();
  };
}
routes.init({ config: config, home: {
  enabled: function () { return true; },
  immich: { thumb: answers('thumb'), video: answers('video'), album: answers('album'), albums: answers('albums'),
    memories: answers('memories'), saverPhotos: answers('saverPhotos'), setSaverAlbum: answers('setSaverAlbum'),
    pair: function () { reached.push('immich pair'); return { ok: true }; }, forget: answers('immich forget') },
  jellyfin: { shelf: answers('shelf'), image: answers('image') },
  gallery: { file: function () { reached.push('photo'); return null; },
    pair: function () { reached.push('gallery pair'); return { ok: true }; } }
} });

function setConfig(token, allowControl) {
  config.token = token;
  config.allowControl = allowControl;
}

/*
 * One request through handleRequest. Every request carries a Host, as a
 * browser's does; host: '' sends none. The reply comes back synchronously,
 * or after advance(600) for an SSH switch that went ahead.
 */
function request(o) {
  var req = new events.EventEmitter();
  req.url = o.url;
  req.method = o.method || 'GET';
  req.headers = {};
  if (o.host !== '') req.headers.host = o.host || 'localhost:8080';
  if (o.origin) req.headers.origin = o.origin;
  if (o.auth) req.headers.authorization = o.auth;
  if (req.method === 'POST') req.headers['content-type'] = 'application/json';
  req.connection = { remoteAddress: o.from };
  req.setEncoding = function () {};
  var res = {
    statusCode: null, body: '', done: false,
    writeHead: function (code) { res.statusCode = code; },
    end: function (chunk) { if (chunk) res.body += chunk.toString(); res.done = true; },
    on: function () {}
  };
  routes.handleRequest(req, res);
  if (req.method === 'POST') {
    req.emit('data', JSON.stringify(o.body || {}));
    req.emit('end');
  }
  if (!res.done) advance(600);
  assert.ok(res.done, 'answered');
  res.json = res.body.charAt(0) === '{' ? JSON.parse(res.body) : null;
  return res;
}

function flagSet() { return fs.existsSync(flag); }
function resetSsh() {
  if (flagSet()) fs.unlinkSync(flag);
  try { fs.unlinkSync(path.join(dir, 'proc', '4242', 'comm')); } catch (e) {}
  timers = [];
}

var failures = [], failedBefore = 0;
function row(name, fn) {
  try { fn(); } catch (e) { failures.push(name); say('  ✗ ' + name + ': ' + e.message.replace(/\s+/g, ' ')); }
  resetSsh();
}
// Ticks a group of rows off only when none of them failed.
function done(what) {
  say((failures.length === failedBefore ? '  ✓ ' : '  ✗ ') + what);
  failedBefore = failures.length;
}

var LAN = '192.168.8.10';
var TV_ADDRESSES = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
var TV_HOSTS = ['localhost:8080', '127.0.0.1:8080', '[::1]:8080'];

// ---- Home Assistant's panel: the TV's own pages only, never with a token instead
setConfig('', true);
TV_ADDRESSES.concat([LAN]).forEach(function (from) {
  TV_HOSTS.concat(['evil.example:8080', '']).forEach(function (host) {
    var tvPage = from !== LAN && TV_HOSTS.indexOf(host) !== -1;
    row('ha/states from ' + from + ' Host ' + (host || '(none)'), function () {
      var r = request({ url: '/api/home/ha/states', from: from, host: host });
      assert.strictEqual(r.statusCode, tvPage ? 400 : 403, 'unlinked 400 from the TV, 403 otherwise');
    });
  });
});
done('ha/states answers 127.0.0.1, ::1 and ::ffff:127.0.0.1 under localhost or an IP, nothing else');

row('HA panel from the TV, unlinked', function () {
  assert.strictEqual(request({ url: '/api/home/ha/camera?id=camera.door', from: '127.0.0.1' }).statusCode, 404);
  var act = request({ url: '/api/home/ha/act', method: 'POST', from: '::1', host: '[::1]:8080' });
  assert.strictEqual(act.statusCode, 400);
  assert.strictEqual(act.json.error, 'that is not something the TV can do here');
});
row('HA panel from the network', function () {
  assert.strictEqual(request({ url: '/api/home/ha/camera?id=camera.door', from: LAN, host: '192.168.8.2:8080' }).statusCode, 403);
  var act = request({ url: '/api/home/ha/act', method: 'POST', from: LAN, host: '192.168.8.2:8080' });
  assert.strictEqual(act.statusCode, 403);
  assert.strictEqual(act.json.error, 'Home Assistant\'s panel answers only the TV itself.');
});
row('HA panel from a rebinding page', function () {
  assert.strictEqual(request({ url: '/api/home/ha/camera?id=camera.door', from: '127.0.0.1', host: 'evil.example:8080' }).statusCode, 403);
  assert.strictEqual(request({ url: '/api/home/ha/act', method: 'POST', from: '127.0.0.1', host: 'evil.example:8080',
    origin: 'http://evil.example:8080' }).statusCode, 403);
});
setConfig('secret', true);
row('HA panel from the network with the token', function () {
  ['/api/home/ha/states?k=secret', '/api/home/ha/camera?id=camera.door&k=secret'].forEach(function (url) {
    assert.strictEqual(request({ url: url, from: LAN, host: '192.168.8.2:8080' }).statusCode, 403, url);
  });
  assert.strictEqual(request({ url: '/api/home/ha/act', method: 'POST', from: LAN, host: '192.168.8.2:8080',
    auth: 'Bearer secret' }).statusCode, 403);
});
row('HA act from another site', function () {
  var r = request({ url: '/api/home/ha/act', method: 'POST', from: '127.0.0.1', origin: 'http://evil.example' });
  assert.strictEqual(r.statusCode, 403);
  assert.strictEqual(r.json.error, 'cross-origin request refused');
});
done('camera and act likewise; the token does not open them, and another site is refused');

// ---- What fetches with the owner's Immich and Jellyfin keys, and the background photos: the TV's own pages only
var TV_ONLY = [
  ['/api/home/immich/thumb?id=x&size=preview', 'thumb'], ['/api/home/immich/video?id=x', 'video'],
  ['/api/home/immich/album?id=x', 'album'], ['/api/home/immich/memories?day=2026-12-05', 'memories'],
  ['/api/home/immich/saver', 'saverPhotos'], ['/api/home/jellyfin', 'shelf'],
  ['/api/home/jellyfin/image?id=x', 'image'], ['/api/home/photo?id=x', 'photo']
];
function tryRoute(url, from, host) {
  reached = [];
  var r = request({ url: url, from: from, host: host });
  r.reached = reached.slice();
  return r;
}
setConfig('', true);
TV_ONLY.forEach(function (route) {
  row(route[0] + ' from the TV', function () {
    ['127.0.0.1:8080', 'localhost:8080'].forEach(function (host) {
      var r = tryRoute(route[0], '127.0.0.1', host);
      assert.notStrictEqual(r.statusCode, 403, host);
      assert.deepEqual(r.reached, [route[1]], host);
    });
  });
  row(route[0] + ' from the network or a rebinding page', function () {
    [[LAN, '192.168.8.2:8080'], ['127.0.0.1', 'evil.example:8080']].forEach(function (caller) {
      var r = tryRoute(route[0], caller[0], caller[1]);
      assert.strictEqual(r.statusCode, 403, caller.join(' '));
      // Without a password, Glasshouse refuses a name it does not know before any route.
      assert.ok(r.json.error === 'This answers only the TV itself.' || /does not answer to this name/.test(r.json.error), r.json.error);
      assert.deepEqual(r.reached, [], caller.join(' '));
    });
  });
});
setConfig('secret', true);
TV_ONLY.forEach(function (route) {
  row(route[0] + ' from the network with the token', function () {
    var r = tryRoute(route[0] + (route[0].indexOf('?') === -1 ? '?' : '&') + 'k=secret', LAN, '192.168.8.2:8080');
    assert.strictEqual(r.statusCode, 403);
    assert.deepEqual(r.reached, []);
  });
});
setConfig('', true);
row('immich/albums and choosing the saver\'s album from the network', function () {
  assert.deepEqual(tryRoute('/api/home/immich/albums', LAN, '192.168.8.2:8080').reached, ['albums']);
  reached = [];
  var r = request({ url: '/api/home/immich/saver', method: 'POST', from: LAN, host: '192.168.8.2:8080', body: { album: null } });
  assert.strictEqual(r.statusCode, 200);
  assert.deepEqual(reached, ['setSaverAlbum']);
});
done('Immich, Jellyfin and photo routes answer only the TV, token or not; the album list and chooser stay open');

// ---- AUROR's other routes: the network too, but not under a name a page elsewhere can point at the TV
var UNDER_NAME = [['/api/home/immich/albums', 'albums', 'GET'], ['/api/home/immich/pair', 'immich pair', 'POST'],
  ['/api/home/gallery/pair', 'gallery pair', 'POST'], ['/api/home/immich/forget', 'immich forget', 'POST']];
function tryName(route, host, auth) {
  reached = [];
  var r = request({ url: route[0], method: route[2], from: LAN, host: host, auth: auth, origin: route[2] === 'POST' ? 'http://' + host : '' });
  return { code: r.statusCode, error: r.json && r.json.error, reached: reached.slice() };
}
UNDER_NAME.forEach(function (route) {
  row(route[0] + ' by address or a name of the home network', function () {
    ['192.168.8.2:8080', '[fd00::2]:8080', 'lgtv:8080', 'lgtv.local:8080', 'tv.lan', 'tv.home.arpa.:8080'].forEach(function (host) {
      assert.deepEqual(tryName(route, host).reached, [route[1]], host);
    });
  });
  row(route[0] + ' under a rebinding name', function () {
    ['evil.example:8080', 'evil.example', 'local.evil.example:8080', 'evil.example.:8080', '.:8080'].forEach(function (host) {
      var r = tryName(route, host);
      assert.strictEqual(r.code, 403, host);
      assert.ok(/apps\.hosts/.test(r.error), host);
      assert.deepEqual(r.reached, [], host);
    });
  });
});
config.apps = { hosts: ['tv.example.org'] };
row('a name in apps.hosts', function () {
  assert.deepEqual(tryName(UNDER_NAME[0], 'tv.example.org:8080').reached, ['albums']);
});
delete config.apps;
setConfig('secret', true);
row('any name, with the token', function () {
  assert.deepEqual(tryName(UNDER_NAME[1], 'tv.example.org:8080', 'Bearer secret').reached, ['immich pair']);
});
done('linking, unlinking and the album list answer the home network, not a rebinding name without the token');

// ---- The SSH switch: the TV's own pages, or the network with the token
setConfig('', true);
row('SSH from the network, no token set', function () {
  var st = request({ url: '/api/home/ssh', from: LAN, host: '192.168.8.2:8080' });
  assert.strictEqual(st.statusCode, 200);
  assert.strictEqual(st.json.writable, false);
  assert.strictEqual(st.json.needsToken, true);
  assert.ok(!('passwordNow' in st.json) && !('passwordAfterReboot' in st.json), 'password fields trimmed');
  var r = request({ url: '/api/home/ssh', method: 'POST', from: LAN, host: '192.168.8.2:8080', body: { on: true } });
  assert.strictEqual(r.statusCode, 403);
  assert.strictEqual(r.json.error, 'Switching SSH from another device needs a token in config.json.');
  assert.ok(!flagSet(), 'no flag file');
});
row('SSH from a rebinding page, no token set', function () {
  var r = request({ url: '/api/home/ssh', method: 'POST', from: '127.0.0.1', host: 'evil.example:8080',
    origin: 'http://evil.example:8080', body: { on: true } });
  assert.strictEqual(r.statusCode, 403);
  assert.ok(!flagSet(), 'no flag file');
});
setConfig('', false);
row('SSH from the TV with controls off', function () {
  var st = request({ url: '/api/home/ssh', from: '127.0.0.1' });
  assert.strictEqual(st.json.writable, true);
  assert.strictEqual(st.json.needsToken, false);
  assert.strictEqual(st.json.passwordNow, true);
  var r = request({ url: '/api/home/ssh', method: 'POST', from: '127.0.0.1', origin: 'http://localhost:8080', body: { on: true } });
  assert.strictEqual(r.statusCode, 200);
  assert.strictEqual(r.json.enabled, true);
  assert.strictEqual(r.json.writable, true);
  assert.ok(flagSet(), 'flag file written');
});
done('without a token, only the TV switches SSH, controls on or off');

setConfig('secret', true);
row('SSH from the network with ?k=', function () {
  var r = request({ url: '/api/home/ssh?k=secret', method: 'POST', from: LAN, host: '192.168.8.2:8080', body: { on: true } });
  assert.strictEqual(r.statusCode, 200);
  assert.ok(flagSet(), 'flag file written');
  var st = request({ url: '/api/home/ssh?k=secret', from: LAN, host: '192.168.8.2:8080' });
  assert.strictEqual(st.json.writable, true);
  assert.strictEqual(st.json.needsToken, false);
  assert.strictEqual(st.json.passwordNow, true);
});
['Bearer secret', 'bearer secret', 'BEARER  secret'].forEach(function (auth) {
  row('SSH from the network with ' + auth, function () {
    var r = request({ url: '/api/home/ssh', method: 'POST', from: LAN, host: '192.168.8.2:8080', auth: auth, body: { on: true } });
    assert.strictEqual(r.statusCode, 200);
    assert.ok(flagSet(), 'flag file written');
  });
});
row('SSH from the network with a wrong token', function () {
  var r = request({ url: '/api/home/ssh?k=wrong', method: 'POST', from: LAN, host: '192.168.8.2:8080', body: { on: true } });
  assert.strictEqual(r.statusCode, 401);
  assert.ok(!flagSet(), 'no flag file');
});
row('SSH from a rebinding page, token set, not given', function () {
  // Refused as unauthorised before AUROR's route sees it, or by the route itself.
  assert.ok([401, 403].indexOf(request({ url: '/api/home/ssh', from: '127.0.0.1', host: 'evil.example:8080' }).statusCode) !== -1);
  var r = request({ url: '/api/home/ssh', method: 'POST', from: '127.0.0.1', host: 'evil.example:8080',
    origin: 'http://evil.example:8080', body: { on: true } });
  assert.ok([401, 403].indexOf(r.statusCode) !== -1, String(r.statusCode));
  assert.ok(!flagSet(), 'no flag file');
});
row('SSH from a rebinding page with the token', function () {
  var r = request({ url: '/api/home/ssh?k=secret', method: 'POST', from: '127.0.0.1', host: 'evil.example:8080',
    origin: 'http://evil.example:8080', body: { on: true } });
  assert.strictEqual(r.statusCode, 200);
  assert.ok(flagSet(), 'flag file written');
});
row('SSH from the TV, token set, not given', function () {
  var r = request({ url: '/api/home/ssh', method: 'POST', from: '::1', host: 'localhost:8080', body: { on: true } });
  assert.strictEqual(r.statusCode, 200);
  assert.ok(flagSet(), 'flag file written');
});
row('SSH from another site', function () {
  var r = request({ url: '/api/home/ssh', method: 'POST', from: '127.0.0.1', origin: 'http://evil.example', body: { on: true } });
  assert.strictEqual(r.statusCode, 403);
  assert.strictEqual(r.json.error, 'cross-origin request refused');
  assert.ok(!flagSet(), 'no flag file');
});
setConfig('secret', false);
row('SSH from the network with the token, controls off', function () {
  var st = request({ url: '/api/home/ssh?k=secret', from: LAN, host: '192.168.8.2:8080' });
  assert.strictEqual(st.json.writable, false);
  assert.strictEqual(st.json.needsToken, false, 'the token would not help');
  var r = request({ url: '/api/home/ssh?k=secret', method: 'POST', from: LAN, host: '192.168.8.2:8080', body: { on: true } });
  assert.strictEqual(r.statusCode, 403);
  assert.strictEqual(r.json.error, 'controls disabled in config');
  assert.ok(!flagSet(), 'no flag file');
});
done('with a token, the network switches SSH only by presenting it, and a rebinding page only with it too');

// ---- A refusal is logged once a minute per address and route
setConfig('', true);
row('refusals logged once a minute', function () {
  function refusals() { return logged.filter(function (l) { return l.indexOf('auror: refused /api/home/ha/states from 192.168.8.77') === 0; }).length; }
  request({ url: '/api/home/ha/states', from: '192.168.8.77', host: '192.168.8.2:8080' });
  assert.strictEqual(refusals(), 1);
  request({ url: '/api/home/ha/states', from: '192.168.8.77', host: '192.168.8.2:8080' });
  assert.strictEqual(refusals(), 1, 'not again within the minute');
  advance(60000);
  request({ url: '/api/home/ha/states', from: '192.168.8.77', host: '192.168.8.2:8080' });
  assert.strictEqual(refusals(), 2, 'again after it');
});
done('a refusal is logged once a minute per address and route');

global.setTimeout = realSetTimeout;
global.clearTimeout = realClearTimeout;
Date.now = realDateNow;
console.log = realLog;
try { fs.unlinkSync(path.join(dir, 'proc', '4242', 'comm')); } catch (e) {}
try { fs.rmdirSync(path.join(dir, 'proc', '4242')); } catch (e) {}
fs.readdirSync(dir).forEach(function (f) {
  var p = path.join(dir, f);
  if (fs.statSync(p).isDirectory()) fs.rmdirSync(p); else fs.unlinkSync(p);
});
fs.rmdirSync(dir);

assert.deepEqual(failures, [], failures.length + ' rows failed');
say('test-auror-access.js passed');
