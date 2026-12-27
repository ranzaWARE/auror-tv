/*
 * test/test-home-use.js - the counts behind a Home row set to Most used
 * (lib/home-use): one open counted once, and a clock set back.
 *
 * Strict ES5: runs on node 0.10.
 */
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var use = require('../server/lib/home-use');

console.log('Running test-home-use.js ...');

var DAY = 24 * 3600000;
var dir = path.join(os.tmpdir(), 'home-use-' + process.pid);
fs.mkdirSync(dir);
var now = 100 * DAY;
use.init(dir, function () { return now; });

use.count('app', 'netflix');
now += 2000;
use.count('app', 'netflix');
assert.strictEqual(Math.round(use.of('app').netflix), 1, 'the tile, then its app in front: one open');
now += 3600000;
use.count('app', 'netflix');
assert.strictEqual(Math.round(use.of('app').netflix), 2, 'an hour on, another');
now += 21 * DAY;
assert.strictEqual(Math.round(use.of('app').netflix * 10) / 10, 1, 'half after three weeks');

// Booted with no time yet: the count neither grows without end nor is dated in the past.
var kept = now;
now = 0;
assert.ok(use.of('app').netflix <= 2.001, 'a clock set back makes nothing heavier');
use.count('app', 'netflix');
now = kept;
assert.strictEqual(Math.round(use.of('app').netflix * 10) / 10, 1.5, 'and the open counted then is kept');

use.count('app', '');
use.count('nope', 'netflix');
assert.deepEqual(Object.keys(use.of('app')), ['netflix']);
use.flush();
use.init(dir, function () { return now; });
assert.strictEqual(Math.round(use.of('app').netflix * 10) / 10, 1.5, 'read back from the file');
use.forget('app');
assert.deepEqual(use.of('app'), {});
assert.deepEqual(fs.readdirSync(dir), [], 'and the file goes with the last row');
fs.rmdirSync(dir);
console.log('  \u2713 an open is counted once, halves every three weeks, and survives a clock set back');

console.log('test-home-use.js passed');
