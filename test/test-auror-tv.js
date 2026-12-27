/* AUROR's top bar and SSH setting (lib/auror-tv): the network's state, the
 * sleep timer, and the Homebrew Channel's SSH switch. Timers are captured
 * rather than waited for. Strict ES5: also runs on node 0.10. */
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var tv = require('../server/lib/auror-tv');

var dir = path.join(os.tmpdir(), 'auror-tv-' + process.pid);
fs.mkdirSync(dir);
var proc = path.join(dir, 'proc');
fs.mkdirSync(proc);
var dropbear = path.join(dir, 'dropbear');
fs.writeFileSync(dropbear, '');
var flag = path.join(dir, 'webosbrew_sshd_enabled');

var now = 1000000, lunaCalls = 0, lunaReply = null, controls = [], spawned = [], killed = [];
// LG's sleep timer as the settings service has it, and whether it takes a change.
var lgSleep = 'off', lgTakes = true, powerTakes = true;
var timers = [];
var realSetTimeout = setTimeout, realClearTimeout = clearTimeout;
global.setTimeout = function (fn, ms) { var t = { fn: fn, ms: ms, at: now + ms }; timers.push(t); return t; };
global.clearTimeout = function (t) { var i = timers.indexOf(t); if (i !== -1) timers.splice(i, 1); };
// Runs every timer due by now, as the clock reaching it would.
function advance(ms) {
  now += ms;
  timers.filter(function (t) { return t.at <= now; }).forEach(function (t) {
    global.clearTimeout(t);
    t.fn();
  });
}
function luna(uri, params, cb) {
  if (uri === 'com.webos.service.settings/getSystemSettings') {
    assert.deepEqual(params, { category: 'time', keys: ['sleepTimer'] });
    return cb({ returnValue: true, settings: { sleepTimer: lgSleep } });
  }
  lunaCalls++;
  assert.strictEqual(uri, 'com.palm.connectionmanager/getStatus');
  cb(lunaReply);
}
function control(kind, value, cb) {
  controls.push([kind, value]);
  if (kind === 'sleepTimer') { if (lgTakes) lgSleep = value; return cb({ ok: lgTakes }); }
  if (kind === 'powerOff') return cb(powerTakes ? { ok: true } : { ok: false, error: 'power actions disabled (set allowPower)' });
  cb({ ok: true });
}
// The calls the sleep timer's functions answer, synchronous with these fakes.
function got(fn, arg) {
  var out = null;
  if (arguments.length > 1) fn(arg, function (r) { out = r; });
  else fn(function (r) { out = r; });
  assert.ok(out, 'answered');
  return out;
}

function toast(text) { controls.push(['toast', text]); }
tv.init({
  luna: luna, control: control, toast: toast, now: function () { return now; },
  procDir: proc, sshFlag: flag, dropbear: dropbear, sshStateDir: path.join(dir, 'sshd'),
  spawn: function (file, args) { spawned.push([file].concat(args)); return { unref: function () {} }; },
  kill: function (pid, signal) { killed.push([pid, signal]); }
});

// ---- network
lunaReply = { isInternetConnectionAvailable: true, wired: { state: 'disconnected' },
  wifi: { state: 'connected', ssid: 'Casa', ipAddress: '192.168.1.42', onInternet: 'yes' } };
tv.networkStatus(function (r) {
  assert.deepEqual(r, { ok: true, kind: 'wifi', state: 'online', ssid: 'Casa', ip: '192.168.1.42' });
});
lunaReply = { isInternetConnectionAvailable: false, wired: { state: 'connected', ipAddress: '10.0.0.5', onInternet: 'no' }, wifi: { state: 'disconnected' } };
tv.networkStatus(function (r) { assert.strictEqual(r.kind, 'wifi', 'kept for 15 s'); });
assert.strictEqual(lunaCalls, 1);
now += 16000;
tv.networkStatus(function (r) {
  assert.deepEqual(r, { ok: true, kind: 'wired', state: 'limited', ssid: null, ip: '10.0.0.5' }, 'connected with no internet is limited');
});
now += 16000;
lunaReply = { wired: { state: 'disconnected' }, wifi: { state: 'disconnected' } };
tv.networkStatus(function (r) { assert.strictEqual(r.state, 'off'); assert.strictEqual(r.kind, 'none'); });
now += 16000;
lunaReply = { returnValue: false, errorText: 'Denied' };
tv.networkStatus(function (r) { assert.strictEqual(r.ok, false, 'a refused read is not "no network"'); });
lunaReply = { wired: { state: 'disconnected' }, wifi: { state: 'disconnected' } };
tv.networkStatus(function (r) { assert.strictEqual(r.ok, true, 'and is not kept'); });
console.log('  ✓ the network is Wi-Fi, cable or none; online, limited or off; a refused read is neither');

// ---- sleep timer: LG's own
assert.strictEqual(got(tv.sleepStatus).minutes, 0);
assert.strictEqual(got(tv.nextSleep).minutes, 30);
assert.strictEqual(lgSleep, '30', 'LG\'s own timer is set');
assert.strictEqual(got(tv.nextSleep).minutes, 60);
assert.strictEqual(got(tv.nextSleep).minutes, 90);
assert.strictEqual(got(tv.nextSleep).minutes, 120);
assert.strictEqual(got(tv.nextSleep).minutes, 0, 'after two hours, off');
assert.strictEqual(lgSleep, 'off');
assert.strictEqual(timers.length, 0, 'off leaves no timer behind');
controls = [];
got(tv.nextSleep);
advance(29 * 60000 - 1);
assert.deepEqual(controls, [['sleepTimer', '30']]);
advance(1);
assert.deepEqual(controls[1][0], 'toast', 'a minute before, a toast says so');
assert.strictEqual(got(tv.sleepStatus).minutes, 1);
advance(60000);
assert.strictEqual(controls.length, 2, 'LG switches off, not this');
console.log('  ✓ Home\'s button goes 30, 60, 90, 120 minutes, then off, on LG\'s timer, and warns a minute before');

// The minutes LG already has are set again through off, so its count starts again.
tv.powerChanged(false);
lgSleep = '30';
controls = [];
assert.strictEqual(got(tv.setSleep, 30).left, 30 * 60000);
assert.deepEqual(controls, [['sleepTimer', 'off'], ['sleepTimer', '30']]);
assert.strictEqual(got(tv.setSleep, 45).ok, false, 'LG takes no 45');
lgTakes = false;
assert.strictEqual(got(tv.setSleep, 60).ok, false, 'a refusal says so');
lgTakes = true;
console.log('  ✓ the same minutes again restart LG\'s count; minutes LG does not take are refused');

// Set on the Control tab or LG's menu: counted from when it is seen, with no toast.
tv.powerChanged(false);
lgSleep = '60';
var seen = got(tv.sleepStatus);
assert.strictEqual(seen.set, 60);
assert.strictEqual(seen.minutes, 60);
controls = [];
advance(60 * 60000);
assert.deepEqual(controls, [], 'no toast for a timer set elsewhere');
lgSleep = 'off';
assert.strictEqual(got(tv.sleepStatus).minutes, 0);
console.log('  ✓ a timer set elsewhere is shown, from when it is seen');

controls = [];
got(tv.setSleep, 30);
tv.powerChanged(false);
advance(31 * 60000);
assert.deepEqual(controls, [['sleepTimer', '30']], 'switched off some other way, the toast is gone');
console.log('  ✓ the TV switched off forgets the timer');

// A refused power-off leaves the timer as it was.
lgSleep = 'off';
got(tv.setSleep, 60);
powerTakes = false;
assert.strictEqual(got(tv.powerOff).ok, false);
assert.strictEqual(got(tv.sleepStatus).minutes, 60, 'the timer stays when the TV did not switch off');
powerTakes = true;
assert.strictEqual(got(tv.powerOff).ok, true);
got(tv.setSleep, 0);
console.log('  ✓ a refused power-off keeps the timer');

// Kept across a restart of the server, as an update at night makes.
var keptDir = path.join(dir, 'state');
fs.mkdirSync(keptDir);
var tvOpts = { luna: luna, control: control, toast: toast, now: function () { return now; }, stateDir: keptDir };
tv.init(tvOpts);
got(tv.setSleep, 60);
assert.ok(fs.existsSync(path.join(keptDir, 'auror-sleep.json')));
now += 10 * 60000;
tv.init(tvOpts);
assert.strictEqual(got(tv.sleepStatus).minutes, 50, 'the timer survives the restart');
controls = [];
advance(50 * 60000);
assert.deepEqual(controls.map(function (c) { return c[0]; }), ['toast']);
tv.powerChanged(false);
assert.ok(!fs.existsSync(path.join(keptDir, 'auror-sleep.json')), 'and is forgotten with the TV off');
fs.writeFileSync(path.join(keptDir, 'auror-sleep.json'), JSON.stringify({ at: now + 3600000 }));
tv.init(tvOpts);
assert.ok(!fs.existsSync(path.join(keptDir, 'auror-sleep.json')), 'AUROR\'s own timer from before is dropped');
console.log('  ✓ the timer is kept across a restart of the server');

// ---- switching off after the screen saver
var saver = { since: 0, minutes: 30, music: false };
controls = [];
tv.init({
  luna: function () {}, control: function (kind, value, cb) { controls.push([kind, value]); cb({ ok: true }); },
  now: function () { return now; }, saverState: function (cb) { cb(saver); }
});
tv.checkSaver();
assert.deepEqual(controls, [], 'no screen saver, nothing');
saver.since = now;
now += 29 * 60000;
tv.checkSaver();
assert.deepEqual(controls, []);
now += 2 * 60000;
saver.music = true;
tv.checkSaver();
assert.deepEqual(controls, [], 'music behind it keeps the TV on');
saver.music = false;
tv.checkSaver();
assert.deepEqual(controls, [], 'the music just stopped: counted from then, not from the saver coming on');
now += 29 * 60000;
tv.checkSaver();
assert.deepEqual(controls, []);
now += 60000;
tv.checkSaver();
assert.deepEqual(controls, [['powerOff', null]], '30 minutes after the music stopped, switched off');
tv.checkSaver();
assert.strictEqual(controls.length, 1, 'once for one screen saver');
saver = { since: now, minutes: 30, music: false };
now += 31 * 60000;
tv.checkSaver();
assert.strictEqual(controls.length, 2, 'a new screen saver counts from its own start');
saver = { since: now, minutes: 0, music: false };
now += 300 * 60000;
tv.checkSaver();
assert.strictEqual(controls.length, 2, 'never, when set so');
tv.init({
  luna: function () {}, control: function (kind, value, cb) { controls.push([kind, value]); cb({ ok: true }); },
  now: function () { return now; }, saverState: function (cb) { cb(saver); }, canPower: function () { return false; }
});
saver = { since: now - 60 * 60000, minutes: 30, music: false };
tv.checkSaver();
assert.strictEqual(controls.length, 2, 'not with allowPower off');
console.log('  ✓ the TV is switched off the screen saver\'s minutes after it came on or the music stopped, unless set to never or power is not allowed');
tv.init({
  luna: function () {}, control: function () {}, now: function () { return now; },
  procDir: proc, sshFlag: flag, dropbear: dropbear, sshStateDir: path.join(dir, 'sshd'),
  // dropbear goes to the background, where it is found by its name.
  spawn: function (file, args) {
    spawned.push([file].concat(args));
    try { fs.mkdirSync(path.join(proc, '4242')); } catch (e) {}
    fs.writeFileSync(path.join(proc, '4242', 'comm'), 'dropbear\n');
    return { unref: function () {} };
  },
  kill: function (pid, signal) { killed.push([pid, signal]); }
});

// ---- SSH
var steps = [
  function (next) {
    tv.sshStatus(function (s) {
      assert.strictEqual(s.enabled, false);
      assert.strictEqual(s.running, false);
      tv.setSsh(true, function (r) {
        assert.ok(r.ok);
        assert.strictEqual(r.enabled, true);
        assert.strictEqual(fs.readFileSync(flag, 'utf8'), '1', 'the flag the Homebrew Channel reads at boot');
        assert.deepEqual(spawned, [[dropbear, '-R']], 'dropbear started as the Homebrew Channel starts it');
        next();
      });
      advance(600);
    });
  },
  function (next) {
    // Running: switched on again, it is not started twice; off, it is stopped.
    fs.mkdirSync(path.join(proc, '77'));
    fs.writeFileSync(path.join(proc, '77', 'comm'), 'node\n');
    tv.setSsh(true, function () {
      assert.strictEqual(spawned.length, 1);
      tv.setSsh(false, function (r) {
        assert.strictEqual(r.enabled, false);
        assert.ok(!fs.existsSync(flag));
        assert.deepEqual(killed, [[4242, 'SIGTERM']], 'only dropbear is stopped');
        next();
      });
      advance(600);
    });
    advance(600);
  },
  function (next) {
    // One that cannot run: an 'error' on the child, not an uncaught one; the flag is put back.
    fs.unlinkSync(path.join(proc, '4242', 'comm'));
    var listeners = {};
    tv.init({ luna: function () {}, control: function () {}, now: function () { return now; },
      procDir: proc, sshFlag: flag, dropbear: dropbear, sshStateDir: path.join(dir, 'sshd'),
      spawn: function () { return { on: function (ev, fn) { listeners[ev] = fn; }, unref: function () {} }; } });
    tv.setSsh(true, function (r) {
      assert.strictEqual(r.ok, false);
      assert.ok(/did not start: EACCES/.test(r.error), r.error);
      assert.ok(!fs.existsSync(flag), 'not left switched on for the next boot');
      assert.strictEqual(r.enabled, false);
      next();
    });
    listeners.error(new Error('EACCES'));
    advance(600);
  },
  function (next) {
    // Started, then gone at once.
    var stops = 0;
    tv.setSsh(true, function (r) {
      assert.strictEqual(r.ok, false);
      assert.ok(/stopped as soon as it started/.test(r.error), r.error);
      assert.ok(!fs.existsSync(flag));
      next();
    });
    for (; stops < 5; stops++) advance(600);
  },
  function (next) {
    fs.unlinkSync(dropbear);
    fs.rmdirSync(path.join(dir, 'sshd'));
    tv.setSsh(true, function (r) {
      assert.strictEqual(r.ok, false, 'without the Homebrew Channel\'s dropbear, it says so');
      assert.ok(!fs.existsSync(flag), 'and the flag is not set');
      next();
    });
  },
  function (next) {
    // What lets in, from lib/sshkeys: the password now, and after the next boot.
    tv.init({ luna: function () {}, control: function () {}, procDir: proc, sshFlag: flag,
      sshkeys: { status: function (cb) { cb({ keys: [{}], passwordNow: true, passwordAfterReboot: false }); } } });
    tv.sshStatus(function (s) {
      assert.strictEqual(s.keys, 1);
      assert.strictEqual(s.passwordNow, true);
      assert.strictEqual(s.passwordAfterReboot, false, 'a key in place: the password goes at the next boot');
      tv.init({ luna: function () {}, control: function () {}, procDir: proc, sshFlag: flag,
        sshkeys: { status: function (cb) { cb(null); } } });
      tv.sshStatus(function (s2) {
        assert.strictEqual(s2.passwordNow, null, 'unknown when lib/sshkeys does not say');
        next();
      });
    });
  }
];
function removeAll(p) {
  if (fs.statSync(p).isDirectory()) {
    fs.readdirSync(p).forEach(function (f) { removeAll(path.join(p, f)); });
    return fs.rmdirSync(p);
  }
  fs.unlinkSync(p);
}
(function run(i) {
  if (i < steps.length) return steps[i](function () { run(i + 1); });
  console.log('  ✓ SSH: the Homebrew Channel\'s flag, and dropbear started or stopped at once; a failed start says so');
  global.setTimeout = realSetTimeout;
  global.clearTimeout = realClearTimeout;
  removeAll(dir);
  console.log('ALL test-auror-tv.js assertions passed!');
})(0);
