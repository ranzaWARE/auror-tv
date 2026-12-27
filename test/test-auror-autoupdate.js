/* AUROR's automatic updates: a newer release goes in with the TV off or in
 * the small hours, never while someone may be watching, and not at all once
 * switched off. Strict ES5: also runs on node 0.10. */
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var auto = require('../server/lib/auror-autoupdate');

var summary, installs, settings, off, hour, installOk, busy, occupied;
var config = { update: {} };
var updater = {
  isBusy: function () { return busy; },
  checkForUpdate: function (minAge, cb) { cb(null, summary); },
  updateSummary: function () { return summary; }
};
var stateFile = path.join(os.tmpdir(), 'auror-update-' + process.pid + '.json');
var clock = 1000000;
function reset(opts) {
  opts = opts || {};
  summary = { available: true, latest: '0.122.201', installed: opts.version || '0.122.200' };
  installs = 0; settings = []; off = false; hour = 14; installOk = true; busy = false; occupied = false;
  config.update = {};
  if (!opts.keepState) { try { fs.unlinkSync(stateFile); } catch (e) {} }
  auto.start({
    updater: updater, config: config, firstMs: 0, log: function () {},
    version: summary.installed, stateFile: stateFile, nowMs: function () { return clock; }, powerDelayMs: 0,
    control: function (action, v, cb) { assert.strictEqual(action, 'update'); installs++; cb(installOk ? { ok: true, updated: true } : { ok: false, error: 'no network' }); },
    tvOff: function () { return off; },
    occupied: function () { return occupied; },
    writeSettings: function (patch, cb) { settings.push(patch); cb(null); },
    now: function () { var d = new Date(2026, 9, 27, hour, 30); return d; }
  });
}
function tick() { var got; auto.tick(function (r) { got = r; }); return got; }

var steps = [];
function step(name, fn) { steps.push([name, fn]); }

step('a newer release waits while the TV is on in the day', function () {
  reset();
  assert.strictEqual(tick(), 'waiting');
  assert.strictEqual(installs, 0);
});

step('it goes in once the TV is off', function () {
  reset();
  off = true;
  assert.strictEqual(tick(), 'installed');
  assert.strictEqual(installs, 1);
});

step('or between 03:00 and 05:00 with the TV on', function () {
  reset();
  hour = 3;
  assert.strictEqual(tick(), 'installed');
  hour = 5;
  assert.strictEqual(tick(), 'waiting');
});

step('a recording or an app going in is not cut short, TV off or not', function () {
  reset();
  off = true;
  occupied = true;
  assert.strictEqual(tick(), 'waiting');
  assert.strictEqual(installs, 0);
  assert.strictEqual(auto.status().error, null, 'and it is no failure');
  occupied = false;
  assert.strictEqual(tick(), 'installed');
});

step('nothing newer, nothing installed', function () {
  reset();
  off = true;
  summary.available = false;
  assert.strictEqual(tick(), 'current');
  assert.strictEqual(installs, 0);
});

step('switched off in config.json, it leaves it to the Install button', function () {
  reset();
  off = true;
  config.update.auto = false;
  assert.strictEqual(tick(), 'skipped');
  assert.strictEqual(auto.status().auto, false);
});

step('a running update is not started again', function () {
  reset();
  off = true;
  busy = true;
  assert.strictEqual(tick(), 'skipped');
});

step('a failed install waits before it is tried again', function () {
  reset();
  off = true;
  installOk = false;
  assert.strictEqual(tick(), 'failed');
  installOk = true;
  assert.strictEqual(tick(), 'waiting');
  assert.strictEqual(installs, 1);
});

step('the view\'s switch is kept in config.json', function () {
  reset();
  var reply;
  auto.setAuto(false, function (r) { reply = r; });
  assert.deepEqual(settings, [{ update: { auto: false } }]);
  assert.strictEqual(reply.ok, true);
  assert.strictEqual(reply.update.auto, false);
  assert.strictEqual(reply.update.latest, '0.122.201');
});

step('Update now installs a newer release at once, by day with the TV on', function () {
  reset();
  var reply;
  auto.updateNow(function (r) { reply = r; });
  assert.strictEqual(installs, 1);
  assert.strictEqual(reply.installing, true);
  assert.strictEqual(reply.version, '0.122.201');
});

step('Update now with nothing newer says so and installs nothing', function () {
  reset();
  summary.available = false;
  var reply;
  auto.updateNow(function (r) { reply = r; });
  assert.strictEqual(installs, 0);
  assert.strictEqual(reply.ok, true);
  assert.strictEqual(reply.installing, false);
});

step('a version rolled back is not installed again until a newer one is out', function () {
  reset();
  off = true;
  assert.strictEqual(tick(), 'installed');
  // The server comes back on the older version: rolled back from the dashboard, or by tvwebctl.
  reset({ keepState: true });
  off = true;
  assert.strictEqual(auto.status().skipped, '0.122.201');
  assert.strictEqual(tick(), 'rolled back');
  assert.strictEqual(installs, 0);
  summary.latest = '0.122.202';
  assert.strictEqual(auto.status().skipped, null);
  assert.strictEqual(tick(), 'installed');
});

step('Update now installs a rolled-back version all the same', function () {
  reset();
  off = true;
  tick();
  reset({ keepState: true });
  var reply;
  auto.updateNow(function (r) { reply = r; });
  assert.strictEqual(reply.installing, true);
  assert.strictEqual(auto.status().skipped, null);
});

step('a failed install is shown, and still waits after a restart', function () {
  reset();
  off = true;
  installOk = false;
  assert.strictEqual(tick(), 'failed');
  assert.strictEqual(auto.status().error, 'no network');
  reset({ keepState: true });
  off = true;
  assert.strictEqual(auto.status().error, 'no network');
  assert.strictEqual(tick(), 'waiting');
  clock += 13 * 3600000;
  assert.strictEqual(tick(), 'installed');
  assert.strictEqual(auto.status().error, null);
});

steps.forEach(function (s) {
  s[1]();
  console.log('  ✓ ' + s[0]);
});

// The TV switched off is suspended minutes later (a C1): it looks at once.
reset();
var asked = 0, check = updater.checkForUpdate;
updater.checkForUpdate = function (minAge, cb) { asked++; check(minAge, cb); };
auto.powerChanged(true);
setTimeout(function () {
  assert.strictEqual(asked, 1, 'switched on, the latest release is asked for');
  assert.strictEqual(installs, 0, 'and nothing installed with the TV on');
  off = true;
  auto.powerChanged(false);
  setTimeout(function () {
    assert.strictEqual(installs, 1, 'switched off, it goes in before the TV suspends');
    updater.checkForUpdate = check;
    try { fs.unlinkSync(stateFile); } catch (e) {}
    console.log('  ✓ switched on it asks for the latest release, switched off it installs it at once');
    console.log('ALL test-auror-autoupdate.js assertions passed!');
  }, 20);
}, 20);
