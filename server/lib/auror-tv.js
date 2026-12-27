/*
 * lib/auror-tv.js - the TV's own controls on AUROR's Glasshouse Home: the
 * network's state behind the Wi-Fi button, the sleep timer and switching
 * off beside it, and SSH in its settings.
 *
 * The sleep timer is LG's own (com.webos.service.settings' sleepTimer), the
 * one the dashboard's Control tab and Home Assistant set, so there is one
 * timer wherever it is set, and LG switches the TV off. LG says only the
 * minutes it was set to, not what is left: the end of one set here is kept,
 * in auror-sleep.json across a restart of the server, for the countdown on
 * Home and a toast a minute before; one set elsewhere is counted from when
 * it is first seen here, and gets no toast.
 *
 * After the minutes set in Home's settings (30 unless changed) of screen
 * saver, the TV is switched off as by the sleep timer, unless music plays
 * behind the screen saver: with Mimus dancing to it the TV stays on.
 *
 * SSH is the Homebrew Channel's: its switch is a flag file its startup
 * script reads at boot, and dropbear, which it then starts. Here the flag
 * is set or cleared and dropbear started or stopped at once as well.
 *
 * Strict ES5: runs on node 0.12.
 */
var fs = require('fs');
var path = require('path');
var spawn = require('child_process').spawn;
var msg = require('./say').msg;
var util = require('./util');

// The timer button goes through these minutes, then off.
var SLEEP_STEPS = [30, 60, 90, 120];
// What LG's timer takes (lib/controls): 15 is refused.
var LG_SLEEP = [0, 10, 30, 60, 90, 120];
var WARN_MS = 60000;
var NETWORK_TTL_MS = 15000;
var SAVER_CHECK_MS = 60000;
var SSH_FLAG = '/var/luna/preferences/webosbrew_sshd_enabled';
var SSH_STATE_DIR = '/var/lib/webosbrew/sshd';
var DROPBEAR = '/media/developer/apps/usr/palm/services/org.webosbrew.hbchannel.service/bin/dropbear';

var luna = null;
var control = null;
/** @type {function(string): void} */
var toast = function () {};
var sshkeys = null;
var nowMs = Date.now;
var procDir = '/proc';
var sshFlag = SSH_FLAG;
var dropbear = DROPBEAR;
/** @type {any} */
var spawnFn = spawn;
var sleepFile = null;
var sshStateDir = SSH_STATE_DIR;
var killFn = function (pid, signal) { process.kill(pid, signal); };
var sleep = { at: 0, minutes: 0, mine: false, warn: null };
var canPower = function () { return true; };
var network = { at: 0, value: null, waiting: null };
var saverState = null;
var saverCheck = null;
// The screen saver's start the TV was last switched off for, so it is not switched off twice for one.
var saverActedOn = 0;
// When a check last found music behind the screen saver.
var musicSeenAt = 0;

/**
 * @param {Object} opts
 * @param {function(string, Object, function(Object): void): void} opts.luna
 * @param {function(string, any, function(Object): void): void} opts.control doControl: 'sleepTimer' and 'powerOff'
 * @param {function(string): void} [opts.toast] a message on the TV, in its language
 * @param {Object} [opts.sshkeys] lib/sshkeys, for whether dropbear runs and what lets in
 * @param {string} [opts.stateDir] where the sleep timer's end is kept
 * @param {function(function({since: number, minutes: number, music: boolean}): void): void} [opts.saverState]
 *   when the screen saver came on (0 while it is not), the minutes set before
 *   switching off (0 for never), and whether music plays behind it
 * @param {function(): boolean} [opts.canPower] false with config.json's allowPower off: nothing here switches off
 * @param {function(): number} [opts.now] for tests
 * @param {string} [opts.procDir] for tests
 * @param {string} [opts.sshFlag] for tests
 * @param {string} [opts.dropbear] for tests
 * @param {Function} [opts.spawn] for tests
 * @param {string} [opts.sshStateDir] for tests
 * @param {function(number, string): void} [opts.kill] for tests
 */
function init(opts) {
  luna = opts.luna;
  control = opts.control;
  toast = opts.toast || function () {};
  sshkeys = opts.sshkeys || null;
  nowMs = opts.now || Date.now;
  procDir = opts.procDir || '/proc';
  sshFlag = opts.sshFlag || SSH_FLAG;
  dropbear = opts.dropbear || DROPBEAR;
  spawnFn = opts.spawn || spawn;
  sshStateDir = opts.sshStateDir || SSH_STATE_DIR;
  if (opts.kill) killFn = opts.kill;
  canPower = opts.canPower || function () { return true; };
  network = { at: 0, value: null, waiting: null };
  saverState = opts.saverState || null;
  saverActedOn = 0;
  musicSeenAt = 0;
  clearInterval(saverCheck);
  saverCheck = saverState ? setInterval(checkSaver, SAVER_CHECK_MS) : null;
  // The server's own sockets keep it running. Unref'd, a check left behind does not hold up an exit: on
  // node 0.10 and 0.12 clearInterval goes through the global clearTimeout, which a test can replace.
  if (saverCheck && saverCheck.unref) saverCheck.unref();
  clearTimeout(sleep.warn);
  sleep = { at: 0, minutes: 0, mine: false, warn: null };
  sleepFile = opts.stateDir ? path.join(opts.stateDir, 'auror-sleep.json') : null;
  var kept = null;
  try { kept = JSON.parse(fs.readFileSync(sleepFile, 'utf8')); } catch (e) {}
  // One without minutes was AUROR's own timer, from before LG's was used: gone with its server.
  if (kept && typeof kept.at === 'number' && kept.at > nowMs() + 1000 && LG_SLEEP.indexOf(kept.minutes) > 0) {
    console.log('auror: sleep timer kept from before the restart');
    noteSleep(kept.at, kept.minutes, kept.mine !== false);
  } else if (kept) {
    keepSleep();
  }
}

// ------------------------------------------------------------- network

/*
 * { kind: 'wifi' | 'wired' | 'none', state: 'online' | 'limited' | 'off',
 * ssid, ip }: limited is connected with no way out to the internet, as
 * behind a hotel's sign-in page. Kept 15 s: the view asks with its heartbeat.
 */
function networkStatus(cb) {
  if (!luna) return cb({ ok: false, kind: 'none', state: 'off', ssid: null, ip: null });
  if (network.value && nowMs() - network.at < NETWORK_TTL_MS) return cb(network.value);
  if (network.waiting) return network.waiting.push(cb);
  network.waiting = [cb];
  luna('com.palm.connectionmanager/getStatus', {}, function (r) {
    var wifi = (r && r.wifi) || {}, wired = (r && r.wired) || {};
    var kind = wired.state === 'connected' ? 'wired' : wifi.state === 'connected' ? 'wifi' : 'none';
    var link = kind === 'wired' ? wired : wifi;
    var online = r && (r.isInternetConnectionAvailable === true || link.onInternet === 'yes');
    // A refusal is not "no network": the view keeps what it had.
    var value = { ok: !!r && r.returnValue !== false, kind: kind, state: kind === 'none' ? 'off' : online ? 'online' : 'limited',
      ssid: kind === 'wifi' && wifi.ssid ? String(wifi.ssid) : null, ip: link.ipAddress ? String(link.ipAddress) : null };
    network.at = value.ok ? nowMs() : 0;
    network.value = value.ok ? value : null;
    var waiting = network.waiting;
    network.waiting = null;
    waiting.forEach(function (w) { w(value); });
  });
}

// ------------------------------------------------------------- sleep timer

function keepSleep() {
  if (!sleepFile) return;
  if (!sleep.at) return util.unlinkQuiet(sleepFile);
  try { util.writeJsonAtomic(sleepFile, { at: sleep.at, minutes: sleep.minutes, mine: sleep.mine }, 384); } catch (e) {}
}

function forgetSleep() {
  clearTimeout(sleep.warn);
  sleep = { at: 0, minutes: 0, mine: false, warn: null };
  keepSleep();
}

// LG's timer as set: its end, and for one set here, the toast a minute before.
function noteSleep(at, minutes, mine) {
  clearTimeout(sleep.warn);
  sleep = { at: at, minutes: minutes, mine: mine, warn: null };
  if (mine) {
    sleep.warn = setTimeout(function () {
      sleep.warn = null;
      toast(msg('srv.auror.sleepWarn', 'The TV switches off in a minute. The timer on Home gives it longer.'));
    }, Math.max(0, at - nowMs() - WARN_MS));
  }
  keepSleep();
}

// LG's timer's minutes, 0 off; null when the TV did not say.
function readLgSleep(cb) {
  if (!luna) return cb(null);
  luna('com.webos.service.settings/getSystemSettings', { category: 'time', keys: ['sleepTimer'] }, function (r) {
    var v = r && r.returnValue !== false && r.settings ? r.settings.sleepTimer : null;
    var n = v === 'off' ? 0 : parseInt(v, 10);
    cb(v == null || isNaN(n) ? null : n);
  });
}

function statusFor(minutes) {
  if (minutes === null) return { ok: false, error: msg('srv.auror.sleepUnread', 'the TV did not say how its sleep timer is set') };
  if (!minutes) {
    if (sleep.at) forgetSleep();
    return { ok: true, minutes: 0, left: 0, at: null, set: 0, power: canPower() };
  }
  if (sleep.minutes !== minutes) noteSleep(nowMs() + minutes * 60000, minutes, false);
  var left = Math.max(0, sleep.at - nowMs());
  return { ok: true, minutes: left ? Math.ceil(left / 60000) : 0, left: left, at: sleep.at, set: minutes, power: canPower() };
}

/*
 * { ok, minutes, left, at, set, power }: minutes and left are what is left
 * (counted here), set what LG's timer is set to, power whether the switch
 * off is allowed.
 */
function sleepStatus(cb) {
  readLgSleep(function (minutes) { cb(statusFor(minutes)); });
}

// LG counts again from a change only, so the minutes it already has go through off.
function setSleep(minutes, cb) {
  if (!control) return cb({ ok: false, error: 'not ready' });
  minutes = Math.round(+minutes || 0);
  if (LG_SLEEP.indexOf(minutes) === -1) {
    return cb({ ok: false, error: msg('srv.auror.sleepSteps', 'the sleep timer takes 10, 30, 60, 90 or 120 minutes, or off') });
  }
  readLgSleep(function (current) {
    var values = minutes && current === minutes ? ['off', String(minutes)] : [minutes ? String(minutes) : 'off'];
    (function next(i) {
      if (i < values.length) {
        return control('sleepTimer', values[i], function (r) {
          if (r && r.ok) return next(i + 1);
          cb({ ok: false, error: (r && r.error) || msg('srv.auror.sleepRefused', 'the TV did not take the sleep timer') });
        });
      }
      if (minutes) noteSleep(nowMs() + minutes * 60000, minutes, true);
      else forgetSleep();
      console.log('auror: LG\'s sleep timer ' + (minutes ? minutes + ' min' : 'off'));
      cb(statusFor(minutes));
    })(0);
  });
}

// The next step from what is left: 30, 60, 90, 120 minutes, then off.
function nextSleep(cb) {
  sleepStatus(function (s) {
    var left = s.ok ? s.minutes : 0;
    for (var i = 0; i < SLEEP_STEPS.length; i++) if (SLEEP_STEPS[i] > left) return setSleep(SLEEP_STEPS[i], cb);
    setSleep(0, cb);
  });
}

// Switched off, by the timer or otherwise: LG's timer ends with it.
function powerChanged(on) {
  if (!on && sleep.at) {
    console.log('auror: the TV went off, sleep timer forgotten');
    forgetSleep();
  }
}

function powerOff(cb) {
  if (!control) return cb({ ok: false, error: 'not ready' });
  control('powerOff', null, function (r) {
    if (!r || !r.ok) return cb({ ok: false, error: (r && r.error) || 'no answer' });
    forgetSleep();
    cb({ ok: true });
  });
}

// ------------------------------------------------------------- screen saver

function checkSaver() {
  if (!saverState || !control || !canPower()) return;
  saverState(function (s) {
    if (!s || !s.since || !s.minutes || s.since === saverActedOn) return;
    if (s.music) { musicSeenAt = nowMs(); return; }
    // From when the music stopped, if it played: a song paused after two hours of saver does not switch the TV off at once.
    if (nowMs() - Math.max(s.since, musicSeenAt) < s.minutes * 60000) return;
    saverActedOn = s.since;
    console.log('auror: ' + s.minutes + ' min of screen saver, switching the TV off');
    powerOff(function (r) {
      if (!r.ok) console.error('auror: could not switch off after the screen saver: ' + r.error);
    });
  });
}

// ------------------------------------------------------------- SSH

function dropbearPids() {
  var out = [];
  var pids = [];
  try { pids = fs.readdirSync(procDir).filter(function (p) { return /^\d+$/.test(p); }); } catch (e) {}
  pids.forEach(function (p) {
    try { if (fs.readFileSync(path.join(procDir, p, 'comm'), 'utf8').trim() === 'dropbear') out.push(+p); } catch (e) {}
  });
  return out;
}

function sshStatus(cb) {
  var enabled = fs.existsSync(sshFlag), running = dropbearPids().length > 0;
  if (!sshkeys) return cb({ ok: true, enabled: enabled, running: running, keys: null, passwordNow: null });
  sshkeys.status(function (s) {
    cb({ ok: true, enabled: enabled, running: running, keys: s && s.keys ? s.keys.length : null,
      passwordNow: s ? s.passwordNow : null, passwordAfterReboot: s ? s.passwordAfterReboot : null });
  });
}

/*
 * On: the flag for the next boot, and dropbear now, as the Homebrew
 * Channel's startup script runs it. Off: no flag, and dropbear stopped,
 * which ends the SSH sessions open now as well.
 */
function setSsh(on, cb) {
  var pids = dropbearPids();
  var start = on && !pids.length;
  if (start && !fs.existsSync(dropbear)) {
    return cb({ ok: false, error: msg('srv.auror.sshMissing', 'the Homebrew Channel\'s dropbear is not on this TV') });
  }
  try {
    if (on) fs.writeFileSync(sshFlag, '1');
    else if (fs.existsSync(sshFlag)) fs.unlinkSync(sshFlag);
  } catch (e) {
    return cb({ ok: false, error: msg('srv.auror.sshFlag', 'could not change the Homebrew Channel\'s SSH setting: {error}', { error: e.message }) });
  }
  /** @type {?Error} */
  var failed = null;
  if (start) {
    try {
      if (!fs.existsSync(sshStateDir)) fs.mkdirSync(sshStateDir);
    } catch (e) {}
    try {
      var child = spawnFn(dropbear, ['-R'], { detached: true, stdio: 'ignore' });
      // One that cannot run says so here, not as an uncaught error that ends the server.
      if (child && child.on) child.on('error', function (e) { failed = e; });
      if (child && child.unref) child.unref();
    } catch (e) {
      failed = e;
    }
  }
  if (!on) pids.forEach(function (p) { try { killFn(p, 'SIGTERM'); } catch (e) {} });
  console.log('auror: SSH switched ' + (on ? 'on' : 'off'));
  // dropbear -R goes to the background at once; given up on after about three seconds.
  (function look(tries) {
    setTimeout(function () {
      if (start && !failed && !dropbearPids().length && tries > 1) return look(tries - 1);
      if (start && (failed || !dropbearPids().length)) {
        // Not left switched on for the next boot, where it would fail the same way.
        try { if (fs.existsSync(sshFlag)) fs.unlinkSync(sshFlag); } catch (e) {}
        var why = failed ? msg('srv.auror.sshStart', 'dropbear did not start: {error}', { error: failed.message })
          : msg('srv.auror.sshStopped', 'dropbear stopped as soon as it started');
        console.error('auror: ' + why);
        return sshStatus(function (s) { s.ok = false; s.error = why; cb(s); });
      }
      sshStatus(cb);
    }, 600);
  })(5);
}

module.exports = {
  init: init,
  networkStatus: networkStatus,
  sleepStatus: sleepStatus,
  setSleep: setSleep,
  nextSleep: nextSleep,
  powerChanged: powerChanged,
  powerOff: powerOff,
  checkSaver: checkSaver,
  sshStatus: sshStatus,
  setSsh: setSsh
};
