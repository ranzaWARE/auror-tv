/**
 * test/test-put-back.js - tvwebctl's restore_previous, taken out of the script
 * and run by itself: an update that will not stay up gives way to the files it
 * replaced only within the hour, not where the TV's clock is behind, with no
 * copy made (a full disk may be the cause), and the version taken out is noted
 * for the Homebrew Channel app's installer. Where a file cannot be put back,
 * what is left is kept.
 *
 * Strict ES5: runs on node 0.10.
 */
var assert = require('assert');
var execFile = require('child_process').execFile;
var fs = require('fs');
var os = require('os');
var path = require('path');

console.log('Running test-put-back.js ...');

if (process.platform === 'win32') {
  console.log('  - skipped: needs a POSIX shell');
  console.log('ALL test-put-back.js assertions passed!\n');
  process.exit(0);
}

var CTL = path.join(__dirname, '..', 'server', 'tvwebctl');
var root = path.join(os.tmpdir(), 'put-back-' + process.pid);
var RESTARTS = 'tvweb.restarts';
var n = 0;

function put(dir, rel, text) {
  var full = path.join(dir, rel);
  if (!fs.existsSync(path.dirname(full))) fs.mkdirSync(path.dirname(full));
  fs.writeFileSync(full, text);
}
function read(dir, rel) { try { return fs.readFileSync(path.join(dir, rel), 'utf8'); } catch (e) { return ''; } }

// 2.0.0 installed over 1.0.0, `ageSec` seconds ago by the TV's clock.
function setUp(ageSec) {
  var d = path.join(root, 'n' + (++n)), prev = path.join(d, '.previous');
  fs.mkdirSync(d);
  fs.mkdirSync(prev);
  put(d, 'tvweb.js', "var TVWEB_VERSION = '2.0.0';\n");
  put(d, 'tvwebctl', 'new ctl\n');
  put(d, 'lib/a.js', 'new a\n');
  put(d, 'lib/added.js', 'new only\n');
  put(prev, 'tvweb.js', "var TVWEB_VERSION = '1.0.0';\n");
  put(prev, 'tvwebctl', 'old ctl\n');
  put(prev, 'lib/a.js', 'old a\n');
  var at = Date.now() / 1000 - ageSec;
  fs.utimesSync(prev, at, at);
  return d;
}

// cb once restore_previous has run on `d`, with `extra` said to the shell first.
function restore(d, extra, cb) {
  var sh = extra + "\neval \"$(sed -n -e '/^PREV_WINDOW=/p' -e '/^restore_previous() {/,/^}/p' -e '/^app_version() {/p' \"$CTL\")\"\nrestore_previous\n";
  var env = { PATH: process.env.PATH, CTL: CTL, APP: path.join(d, 'tvweb.js'), RESTARTS: path.join(d, RESTARTS) };
  execFile('sh', ['-c', sh], { env: env }, function (err, stdout, stderr) {
    assert.ifError(err);
    assert.strictEqual(String(stderr), '');
    cb();
  });
}

function isOld(d) { return /'1\.0\.0'/.test(read(d, 'tvweb.js')) && read(d, 'lib/a.js') === 'old a\n' && read(d, 'tvwebctl') === 'old ctl\n'; }

function putBack(done) {
  var d = setUp(120);
  restore(d, '', function () {
    assert.ok(isOld(d));
    assert.ok(fs.statSync(path.join(d, 'tvwebctl')).mode & 64, 'tvwebctl can be run');
    assert.ok(!fs.existsSync(path.join(d, '.previous')));
    assert.strictEqual(read(d, '.put-back'), '2.0.0\n', 'the version taken out is noted');
    assert.ok(/v1\.0\.0 put back from \.previous/.test(read(d, RESTARTS)));
    console.log('  ✓ an update that will not stay up gives way to the files it replaced, and is noted');
    done();
  });
}

function leftAlone(age, said) {
  return function (done) {
    var d = setUp(age);
    restore(d, '', function () {
      assert.ok(/'2\.0\.0'/.test(read(d, 'tvweb.js')));
      assert.ok(fs.existsSync(path.join(d, '.previous', 'tvweb.js')));
      assert.ok(!fs.existsSync(path.join(d, '.put-back')));
      console.log('  ✓ ' + said);
      done();
    });
  };
}

function fullDisk(done) {
  var d = setUp(120);
  restore(d, 'cp() { return 1; }', function () {
    assert.ok(isOld(d));
    console.log('  ✓ on a full disk too, as nothing is copied');
    done();
  });
}

function stuckFile(done) {
  var d = setUp(120);
  restore(d, 'mv() { case "$2" in */lib/a.js) return 1 ;; esac; command mv "$@"; }', function () {
    assert.ok(/'1\.0\.0'/.test(read(d, '.previous/tvweb.js')), 'the copy is not deleted');
    assert.strictEqual(read(d, '.previous/lib/a.js'), 'old a\n');
    assert.ok(!fs.existsSync(path.join(d, '.put-back')));
    assert.ok(/could not be put back/.test(read(d, RESTARTS)));
    restore(d, '', function () {
      assert.ok(isOld(d));
      console.log('  ✓ a file that cannot go back leaves the rest kept, and the next try finishes');
      done();
    });
  });
}

fs.mkdirSync(root);
(function next(steps) {
  if (steps.length) return steps[0](function () { next(steps.slice(1)); });
  execFile('rm', ['-r', root], function () { console.log('ALL test-put-back.js assertions passed!\n'); });
})([putBack, leftAlone(7200, 'not hours after the update'), leftAlone(-86400, 'nor where the TV\'s clock is behind, its age unknown'), fullDisk, stuckFile]);
