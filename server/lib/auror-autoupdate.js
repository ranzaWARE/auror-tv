// Strict ES5 - node v0.12.2 on webOS 4 (LG OLED B8) has no ES6 support.
var msg = require('./say').msg;
var util = require('./util');

/*
 * AUROR keeps the TV on its own releases without anyone pressing Install.
 * Every few hours it asks GitHub for the latest AUROR release, and installs
 * one that is newer while the TV is off with the server still up, or in the
 * small hours, so nothing on screen is cut short by the server's restart.
 * config.json's update.auto set to false leaves it to the Install button.
 *
 * A TV switched off is suspended a few minutes later and the server with it
 * (about 6 min on a C1, webOS 6.5.3), so it looks at once when the TV goes
 * off, with a release already asked for when it came on.
 *
 * What it installed, the version found rolled back and the last failure are
 * kept in auror-update.json: a version rolled back is not installed again
 * until a newer one is out, and a failure is shown on Home and the dashboard.
 */
var CHECK_EVERY_MS = 3 * 3600000;
// Local hours [from, to) in which an install may go ahead with the TV on.
var NIGHT_FROM = 3, NIGHT_TO = 5;
// A failed install waits this long before it is tried again.
var RETRY_AFTER_MS = 12 * 3600000;
// After the TV goes off, the look waits for the switch-off to settle; after it
// comes on, the release is asked for once the TV's own start is over.
var AFTER_OFF_MS = 20000, AFTER_ON_MS = 60000;
var afterOffMs = AFTER_OFF_MS, afterOnMs = AFTER_ON_MS;

/** @type {typeof import('./updater')} */
var updater = null;
var config = {};
var control = null;
var tvOff = function () { return false; };
var writeSettings = null;
var now = function () { return new Date(); };
var nowMs = function () { return Date.now(); };
var log = console.log;
var timer = null;
var powerTimer = null;
var stateFile = null;
// installed: the version that last ran, or that this installed; skip: one found rolled back;
// error and failedAt: the last install that failed.
/** @type {{installed: ?string, skip: ?string, error: ?string, failedAt: number}} */
var state = { installed: null, skip: null, error: null, failedAt: 0 };

function autoOn() { return !(config.update && config.update.auto === false); }

function quietTime() {
  var h = now().getHours();
  return tvOff() || (h >= NIGHT_FROM && h < NIGHT_TO);
}

function newer(a, b) {
  var x = String(a || '').split('.'), y = String(b || '').split('.');
  for (var i = 0; i < Math.max(x.length, y.length); i++) {
    var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
    if (d) return d > 0;
  }
  return false;
}

function readState() {
  var s = stateFile ? util.readJson(stateFile, null) : null;
  state = {
    installed: s && typeof s.installed === 'string' ? s.installed : null,
    skip: s && typeof s.skip === 'string' ? s.skip : null,
    error: s && typeof s.error === 'string' ? s.error : null,
    failedAt: s && typeof s.failedAt === 'number' ? s.failedAt : 0
  };
}

function saveState() {
  if (!stateFile) return;
  try { util.writeJsonAtomic(stateFile, state, 420); } catch (e) { console.error('update: could not save ' + stateFile + ': ' + e.message); }
}

/*
 * Running an older version than the last one that ran means it was rolled
 * back, from the dashboard or by tvwebctl after it would not stay up: that
 * version is left alone until a newer one is out.
 */
function noteRunning(version) {
  if (!version || version === state.installed) return;
  if (state.installed && newer(state.installed, version)) {
    log('update: v' + state.installed + ' was rolled back to v' + version + '; it is not installed again on its own');
    state.skip = state.installed;
  }
  if (state.skip && !newer(state.skip, version)) state.skip = null;
  state.installed = version;
  saveState();
}

function installed(version) {
  state.installed = version;
  state.error = null;
  state.failedAt = 0;
  saveState();
}

function failed(error) {
  state.error = String(error || 'unknown error');
  state.failedAt = nowMs();
  saveState();
}

// One look: a check (kept for three hours), then an install if one is due and the time is right.
function tick(cb) {
  cb = cb || function () {};
  if (!autoOn() || !updater || updater.isBusy()) return cb('skipped');
  updater.checkForUpdate(CHECK_EVERY_MS, function (err, summary) {
    if (err || !summary || !summary.available) return cb('current');
    if (state.skip && !newer(summary.latest, state.skip)) return cb('rolled back');
    if (!quietTime()) return cb('waiting');
    if (state.failedAt && nowMs() - state.failedAt < RETRY_AFTER_MS) return cb('waiting');
    log('update: installing v' + summary.latest + ' on its own (AUROR automatic updates)');
    control('update', null, function (r) {
      if (!r || !r.ok) {
        failed((r && r.error) || 'unknown error');
        console.error('update: the automatic install failed: ' + state.error);
        return cb('failed');
      }
      installed(summary.latest);
      cb('installed');
    });
  });
}

function status() {
  var s = updater ? updater.updateSummary() : {};
  return { auto: autoOn(), installed: s.installed || null, latest: s.latest || null, available: !!s.available,
    error: state.error, failedAt: state.failedAt || null,
    skipped: state.skip && s.latest && !newer(s.latest, state.skip) ? state.skip : null };
}

/*
 * The TV switched on or off. Off, it looks within the minutes left before the
 * TV suspends; on, it asks for the latest release so that look has it.
 */
function powerChanged(on) {
  if (powerTimer) clearTimeout(powerTimer);
  powerTimer = null;
  if (!autoOn() || !updater) return;
  powerTimer = setTimeout(function () {
    powerTimer = null;
    if (on) updater.checkForUpdate(CHECK_EVERY_MS, function () {});
    else tick();
  }, on ? afterOnMs : afterOffMs);
}

/*
 * From Home's settings: GitHub asked now, and a newer release installed at
 * once, whatever the hour, a version rolled back too. The server restarts once
 * it is in, which the view rides out as it does any restart.
 */
function updateNow(cb) {
  if (!updater) return cb({ ok: false, error: 'no updater' });
  if (updater.isBusy()) return cb({ ok: false, error: msg('srv.update.busy', 'an update is already running') });
  updater.checkForUpdate(true, function (err, summary) {
    if (err) return cb({ ok: false, error: err.message, update: status() });
    if (!summary || !summary.available) return cb({ ok: true, installing: false, update: status() });
    log('update: installing v' + summary.latest + ' from Home\'s settings');
    control('update', null, function (r) {
      if (!r || !r.ok) {
        failed((r && r.error) || 'the install failed');
        return cb({ ok: false, error: state.error, update: status() });
      }
      state.skip = null;
      installed(summary.latest);
      cb({ ok: true, installing: true, version: summary.latest, update: status() });
    });
  });
}

function setAuto(on, cb) {
  if (!writeSettings) return cb({ ok: false, error: 'no writeSettings handler configured' });
  writeSettings({ update: { auto: on } }, function (err) {
    if (err) return cb({ ok: false, error: msg('srv.saveSettingFailed', 'could not save the setting: {error}', { error: err.message }) });
    config.update = config.update || {};
    config.update.auto = on;
    log('update: AUROR automatic updates switched ' + (on ? 'on' : 'off'));
    cb({ ok: true, update: status() });
  });
}

/**
 * @param {Object} opts
 * @param {typeof import('./updater')} opts.updater
 * @param {Object} opts.config the server's config, read for update.auto
 * @param {function(string, any, function(Object): void): void} opts.control doControl, whose 'update' installs and restarts
 * @param {function(): boolean} opts.tvOff true while the TV is in standby with the server up
 * @param {function(Object, function(?Error): void): void} opts.writeSettings
 * @param {string} [opts.version] the version running, to notice one rolled back
 * @param {string} [opts.stateFile] where what it installed, skips and failures are kept
 * @param {number} [opts.firstMs] the first look, after start
 * @param {number} [opts.powerDelayMs] for tests: the wait after the TV goes off or on
 * @param {function(): Date} [opts.now] for tests
 * @param {function(): number} [opts.nowMs] for tests
 * @param {function(string): void} [opts.log] for tests
 */
function start(opts) {
  updater = opts.updater;
  config = opts.config || {};
  control = opts.control;
  tvOff = opts.tvOff || tvOff;
  writeSettings = opts.writeSettings || null;
  if (opts.now) now = opts.now;
  if (opts.nowMs) nowMs = opts.nowMs;
  if (opts.log) log = opts.log;
  stateFile = opts.stateFile || null;
  afterOffMs = typeof opts.powerDelayMs === 'number' ? opts.powerDelayMs : AFTER_OFF_MS;
  afterOnMs = typeof opts.powerDelayMs === 'number' ? opts.powerDelayMs : AFTER_ON_MS;
  readState();
  noteRunning(opts.version);
  if (timer) clearInterval(timer);
  timer = null;
  if (powerTimer) clearTimeout(powerTimer);
  powerTimer = null;
  if (opts.firstMs === 0) return;
  setTimeout(function () { tick(); }, opts.firstMs || 600000);
  // Half-hourly, so a TV left on standby or switched off in the small hours
  // is updated soon after; GitHub itself is asked at most every three hours.
  timer = setInterval(function () { tick(); }, CHECK_EVERY_MS / 6);
}

module.exports = {
  start: start,
  tick: tick,
  status: status,
  setAuto: setAuto,
  updateNow: updateNow,
  powerChanged: powerChanged,
  autoOn: autoOn
};
