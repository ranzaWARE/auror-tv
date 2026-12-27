/* What AUROR's Home asks the owner's servers through (lib/auror-request):
 * addresses as typed, an address Node cannot ask reported rather than thrown,
 * a reply cut short ended for the page too, and no page of another server's
 * passed on as the TV's own. Strict ES5: also runs on node 0.10. */
var assert = require('assert');
var http = require('http');
var auror = require('../server/lib/auror-request');

var steps = [];
function step(name, fn) { steps.push([name, fn]); }
var base = '';

var upstream = http.createServer(function (req, res) {
  if (req.url === '/cut') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': '1000' });
    res.write('{"half":');
    return setTimeout(function () { req.socket.destroy(); }, 20);
  }
  if (req.url === '/cut.jpg') {
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': '1000' });
    res.write('half a picture');
    return setTimeout(function () { req.socket.destroy(); }, 20);
  }
  if (req.url === '/page') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end('<script></script>');
  }
  if (req.url === '/live') {
    res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=frame' });
    return res.end('--frame');
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ asked: req.url, key: req.headers['x-api-key'] || null, range: req.headers.range || null }));
});

// The TV's page asking this server, which asks the other one.
var front = http.createServer(function (req, res) {
  auror.request(base + req.url, { raw: true }, function (err, status, reply) {
    auror.passPicture(res, err, status, reply, 'no-store', req.url === '/live' ? /^multipart\/x-mixed-replace/ : undefined);
  });
});

function fromFront(path, cb) {
  var done = false;
  function finish(r) { if (!done) { done = true; cb(r); } }
  http.get({ hostname: '127.0.0.1', port: front.address().port, path: path, agent: false }, function (res) {
    res.on('data', function () {});
    res.on('end', function () { finish({ status: res.statusCode, type: res.headers['content-type'] }); });
    res.on('aborted', function () { finish({ status: res.statusCode, cut: true }); });
    res.on('error', function () {});
  }).on('error', function (e) { finish({ error: e }); });
}

step('an address as typed: http:// assumed, the slash, the query and the app\'s own page taken off', function (done) {
  assert.strictEqual(auror.serverAddress(' 192.168.1.10:8096/ '), 'http://192.168.1.10:8096');
  assert.strictEqual(auror.serverAddress('https://jf.example.org/web/index.html#!/home', /\/web(\/.*)?$/i), 'https://jf.example.org');
  assert.strictEqual(auror.serverAddress('http://nas/jellyfin'), 'http://nas/jellyfin');
  assert.strictEqual(auror.serverAddress('http://[fe80::1]:8096'), 'http://[fe80::1]:8096');
  ['', '  ', 'http://', 'http://[::1', 'http://192.168.1.10:99999'].forEach(function (typed) {
    assert.strictEqual(auror.serverAddress(typed), null, typed);
  });
  done();
});

step('the key and the range go along, and only when there are any', function (done) {
  auror.request(base + '/x', { headers: { 'x-api-key': 'k', Range: null } }, function (err, status, body) {
    assert.ok(!err);
    assert.deepEqual(body, { asked: '/x', key: 'k', range: null });
    done();
  });
});

step('an address Node cannot ask is an error, not an exception that ends the server', function (done) {
  var tries = ['http://127.0.0.1:99999/', 'http://[::1/'], left = tries.length;
  tries.forEach(function (address) {
    auror.request(address, {}, function (err) {
      assert.ok(err, address);
      if (--left === 0) done();
    });
  });
});

step('a reply cut short is not waited for', function (done) {
  auror.request(base + '/cut', {}, function (err, status, body) {
    assert.ok(err || !body, 'no half a reply');
    fromFront('/cut.jpg', function (r) {
      assert.ok(r.cut || r.error || r.status === 200, 'the page\'s picture ends');
      done();
    });
  });
});

step('only a picture\'s type is passed on, or the one wanted', function (done) {
  fromFront('/page', function (r) {
    assert.strictEqual(r.type, 'image/jpeg');
    fromFront('/live', function (live) {
      assert.ok(/^multipart\/x-mixed-replace/.test(live.type));
      done();
    });
  });
});

upstream.listen(0, '127.0.0.1', function () {
  base = 'http://127.0.0.1:' + upstream.address().port;
  front.listen(0, '127.0.0.1', function () {
    (function next(i) {
      if (i >= steps.length) {
        upstream.close();
        front.close();
        console.log('ALL test-auror-request.js assertions passed!');
        return;
      }
      steps[i][1](function () {
        console.log('  ✓ ' + steps[i][0]);
        next(i + 1);
      });
    })(0);
  });
});
