/* AUROR's daily Glasshouse merge (scripts/auror-release.py sync), in throwaway
 * repositories: Glasshouse, AUROR's origin and its clone, with a stand-in gh
 * that keeps its pull requests in a file. Strict ES5: also runs on node 0.10. */
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var execFile = require('child_process').execFile;

var SCRIPT = path.join(__dirname, '..', 'scripts', 'auror-release.py');
var dir = path.join(os.tmpdir(), 'auror-release-' + process.pid);
var up = path.join(dir, 'glasshouse'), origin = path.join(dir, 'origin.git'), work = path.join(dir, 'work');
var bin = path.join(dir, 'bin'), prsFile = path.join(dir, 'prs.json');

// The stand-in gh: pr list, pr create and pr close, on prs.json.
var FAKE_GH = [
  '#!/usr/bin/env python3',
  'import json, os, sys',
  'f = os.environ["FAKE_GH_PRS"]',
  'prs = json.load(open(f))',
  'a = sys.argv[1:]',
  'if a[:2] == ["pr", "list"]:',
  '    print(json.dumps(prs))',
  'elif a[:2] == ["pr", "create"]:',
  '    prs.append({"number": len(prs) + 1, "headRefName": a[a.index("--head") + 1], "state": "OPEN", "mergedAt": None,',
  '                "title": a[a.index("--title") + 1]})',
  'elif a[:2] == ["pr", "close"]:',
  '    for p in prs:',
  '        if p["number"] == int(a[2]): p["state"] = "CLOSED"',
  'else:',
  '    sys.exit("gh: " + " ".join(a))',
  'json.dump(prs, open(f, "w"))'
].join('\n') + '\n';

var env = {};
Object.keys(process.env).forEach(function (k) { env[k] = process.env[k]; });
env.PATH = bin + path.delimiter + env.PATH;
env.HOME = dir;
env.GIT_AUTHOR_NAME = env.GIT_COMMITTER_NAME = 'Test';
env.GIT_AUTHOR_EMAIL = env.GIT_COMMITTER_EMAIL = 'test@example.invalid';
env.GIT_CONFIG_NOSYSTEM = '1';
env.FAKE_GH_PRS = prsFile;
env.AUROR_UPSTREAM_URL = up;

function run(cmd, args, cwd, cb) {
  execFile(cmd, args, { cwd: cwd, env: env }, function (err, stdout, stderr) {
    if (err) throw new Error(cmd + ' ' + args.join(' ') + ': ' + stderr);
    cb(String(stdout).trim());
  });
}
// Several git commands in one shell, for speed.
function git(cwd, script, cb) { run('sh', ['-ec', script], cwd, cb); }
function sync(tag, cb) {
  env.AUROR_GLASSHOUSE_TAG = tag;
  run('python3', [SCRIPT, 'sync'], work, function (out) {
    var kv = {};
    out.split('\n').forEach(function (l) { var i = l.indexOf('='); if (i > 0) kv[l.slice(0, i)] = l.slice(i + 1); });
    cb(kv);
  });
}
function prs() { return JSON.parse(fs.readFileSync(prsFile, 'utf8')); }
function write(p, text) { fs.writeFileSync(p, text); }
function strings(o) {
  return '{\n' + Object.keys(o).map(function (k) { return ' ' + JSON.stringify(k) + ': ' + JSON.stringify(o[k]); }).join(',\n') + '\n}\n';
}
function t(text, from) { return { text: text, from: from }; }

var steps = [];
function step(name, fn) { steps.push([name, fn]); }

step('set up Glasshouse, and AUROR on it', function (done) {
  fs.mkdirSync(dir);
  fs.mkdirSync(bin);
  write(path.join(bin, 'gh'), FAKE_GH);
  fs.chmodSync(path.join(bin, 'gh'), 493);
  write(prsFile, '[]');
  fs.mkdirSync(up);
  fs.mkdirSync(path.join(up, 'server'));
  fs.mkdirSync(path.join(up, 'server', 'assets'));
  fs.mkdirSync(path.join(up, 'server', 'assets', 'i18n'));
  write(path.join(up, 'README.md'), 'Glasshouse\n');
  write(path.join(up, 'server', 'tvweb.js'), "var TVWEB_VERSION = '0.1.0';\n");
  write(path.join(up, 'server', 'app.js'), 'one\ntwo\nthree\n');
  write(path.join(up, 'server', 'assets', 'i18n', 'it.json'), strings({ a: t('A', 'A'), m: t('M', 'M'), z: t('Z', 'Z') }));
  git(up, 'git init -q; git symbolic-ref HEAD refs/heads/main; git add -A; git commit -qm base; git tag v0.1.0;' +
      'git init -q --bare ../origin.git; git push -q ../origin.git main;' +
      'git clone -q -b main ../origin.git ../work', function () {
    // AUROR's own README and strings, and its version.
    write(path.join(work, 'README.md'), 'AUROR\n');
    write(path.join(work, 'server', 'tvweb.js'), "var TVWEB_VERSION = '0.1.101';\n");
    write(path.join(work, 'server', 'assets', 'i18n', 'it.json'),
      strings({ a: t('A', 'A'), b: t('B auror', 'B auror'), m: t('M', 'M'), z: t('Z', 'Z') }));
    git(work, 'git add -A; git commit -qm auror; git push -q origin main', function () { done(); });
  });
});

step('conflicts only in the README, the strings and the version merge on their own', function (done) {
  write(path.join(up, 'README.md'), 'Glasshouse, newer\n');
  write(path.join(up, 'server', 'tvweb.js'), "var TVWEB_VERSION = '0.2.0';\n");
  write(path.join(up, 'server', 'assets', 'i18n', 'it.json'),
    strings({ a: t('A', 'A'), c: t('C', 'C'), m: t('M2', 'M2'), z: t('Z', 'Z') }));
  git(up, 'git commit -qam v0.2.0; git tag v0.2.0', function () {
    sync('v0.2.0', function (r) {
      assert.strictEqual(r.sync, 'merged');
      assert.strictEqual(fs.readFileSync(path.join(work, 'README.md'), 'utf8'), 'AUROR\n', 'AUROR\'s README');
      assert.strictEqual(fs.readFileSync(path.join(work, 'server', 'tvweb.js'), 'utf8'), "var TVWEB_VERSION = '0.2.0';\n");
      var it = JSON.parse(fs.readFileSync(path.join(work, 'server', 'assets', 'i18n', 'it.json'), 'utf8'));
      assert.deepEqual(Object.keys(it), ['a', 'b', 'c', 'm', 'z'], 'both sides\' keys, AUROR\'s after the one it follows');
      assert.strictEqual(it.m.text, 'M2', 'Glasshouse\'s change');
      assert.deepEqual(prs(), []);
      git(work, 'git push -q origin main', function () { done(); });
    });
  });
});

step('any other conflict opens a pull request from a branch at the tag', function (done) {
  write(path.join(work, 'server', 'app.js'), 'one\nTWO (AUROR)\nthree\n');
  git(work, 'git commit -qam "auror app"; git push -q origin main', function () {
    write(path.join(up, 'server', 'app.js'), 'one\ntwo (Glasshouse)\nthree\n');
    git(up, 'git commit -qam v0.3.0; git tag v0.3.0', function () {
      sync('v0.3.0', function (r) {
        assert.strictEqual(r.sync, 'conflict');
        assert.deepEqual(prs().map(function (p) { return [p.headRefName, p.state]; }), [['sync/glasshouse-v0.3.0', 'OPEN']]);
        git(work, 'git status --porcelain; git ls-remote origin refs/heads/sync/glasshouse-v0.3.0', function (out) {
          assert.ok(/sync\/glasshouse-v0\.3\.0$/.test(out), 'the branch is pushed');
          assert.ok(!/^(UU|AA) /m.test(out), 'the merge is put back');
          done();
        });
      });
    });
  });
});

step('a merge done by hand on that branch is left as it is, and no second pull request is opened', function (done) {
  git(work, 'git fetch -q origin; git checkout -q -b hand origin/sync/glasshouse-v0.3.0; echo hand > HAND;' +
      'git add HAND; git commit -qm hand; git push -q origin hand:sync/glasshouse-v0.3.0; git checkout -q main;' +
      'git rev-parse HEAD~0', function () {
    sync('v0.3.0', function (r) {
      assert.strictEqual(r.sync, 'conflict');
      assert.strictEqual(prs().length, 1);
      git(work, 'git ls-remote origin refs/heads/sync/glasshouse-v0.3.0; git rev-parse hand', function (out) {
        var lines = out.split('\n');
        assert.strictEqual(lines[0].split(/\s/)[0], lines[1], 'not force-pushed back to the tag');
        done();
      });
    });
  });
});

step('a pull request closed unmerged is not opened again', function (done) {
  var list = prs();
  list[0].state = 'CLOSED';
  write(prsFile, JSON.stringify(list));
  sync('v0.3.0', function (r) {
    assert.strictEqual(r.sync, 'closed');
    assert.strictEqual(prs().length, 1);
    done();
  });
});

step('a newer release closes the older one\'s pull request and its branch', function (done) {
  var list = prs();
  list[0].state = 'OPEN';
  write(prsFile, JSON.stringify(list));
  write(path.join(up, 'server', 'app.js'), 'one\ntwo (Glasshouse 4)\nthree\n');
  git(up, 'git commit -qam v0.4.0; git tag v0.4.0', function () {
    sync('v0.4.0', function (r) {
      assert.strictEqual(r.sync, 'conflict');
      assert.deepEqual(prs().map(function (p) { return [p.headRefName, p.state]; }),
        [['sync/glasshouse-v0.3.0', 'CLOSED'], ['sync/glasshouse-v0.4.0', 'OPEN']]);
      git(work, 'git ls-remote origin "refs/heads/sync/*"', function (out) {
        assert.ok(!/v0\.3\.0/.test(out) && /v0\.4\.0/.test(out), 'the older branch is deleted');
        done();
      });
    });
  });
});

function removeAll(p) {
  var st;
  try { st = fs.lstatSync(p); } catch (e) { return; }
  if (st.isDirectory()) {
    fs.readdirSync(p).forEach(function (f) { removeAll(path.join(p, f)); });
    return fs.rmdirSync(p);
  }
  fs.unlinkSync(p);
}

(function next(i) {
  if (i >= steps.length) {
    removeAll(dir);
    console.log('ALL test-auror-release.js assertions passed!');
    return;
  }
  steps[i][1](function () {
    console.log('  ✓ ' + steps[i][0]);
    next(i + 1);
  });
})(0);
