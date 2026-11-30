/* Which search Glasshouse Home asks (lib/home): AUROR's by default, LG's once
 * chosen in Settings, Search, with only LG's blocked by the ad blocker, and
 * TMDB's linking AUROR's either way. Strict ES5: also runs on node 0.10. */
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var home = require('../server/lib/home');

var dir = path.join(os.tmpdir(), 'auror-search-choice-' + process.pid);
fs.mkdirSync(dir);
fs.writeFileSync(path.join(dir, 'home.json'), JSON.stringify({ search: true }));

var subscribed = [];
// LG's search answers with an error at once: enough to tell it was asked.
function Subscription(uri, params, x, handlers) {
  this.handlers = handlers;
  if (uri !== 'com.webos.service.nlpmanager/search') return;
  subscribed.push(uri);
  setTimeout(function () { handlers.message({ returnValue: false, errorText: 'test' }); }, 0);
}
Subscription.prototype.start = function () {};
Subscription.prototype.stop = function () {};
function luna(uri, params, cb) {
  if (uri === 'com.webos.service.sdx/getHttpHeaderForServiceRequest') return cb({ returnValue: true, HOST: 'GB.nextlgsdp.com' });
  cb({ returnValue: true });
}
home.init({ stateDir: dir, webosVersion: '6.5.3', port: 8080, luna: luna, Subscription: Subscription,
  blockedBy: function (host) { return blocking && host === 'gb.nextlgsdp.com' ? 'list' : null; } });
var blocking = true;

function removeAll(p) {
  if (fs.statSync(p).isDirectory()) {
    fs.readdirSync(p).forEach(function (f) { removeAll(path.join(p, f)); });
    return fs.rmdirSync(p);
  }
  fs.unlinkSync(p);
}

home.search.find('dune', function (r) {
  assert.ok(r.ok, 'AUROR\'s search, with nothing linked, answers empty');
  assert.strictEqual(r.from, undefined);
  assert.deepEqual(subscribed, [], 'LG is not asked');
  assert.strictEqual(home.search.blocked(), null, 'and the ad blocker blocks nothing of AUROR\'s');
  console.log('  ✓ AUROR\'s search by default, never asking LG');
  home.setLook({ searchFrom: 'lg' }, function (s) {
    assert.ok(s.ok);
    assert.strictEqual(home.layout().look.searchFrom, 'lg');
    assert.deepEqual(home.search.blocked(), { host: 'gb.nextlgsdp.com', by: 'list' }, 'LG\'s search, blocked by the hosts list');
    assert.strictEqual(home.layout().searchBlocked.host, 'gb.nextlgsdp.com', 'and the view is told');
    assert.strictEqual(typeof home.search.pair, 'function', 'TMDB linked as before');
    home.search.find('dune', function (r2) {
      assert.strictEqual(r2.from, 'lg');
      assert.ok(r2.blocked, 'refused while blocked, as Glasshouse does');
      assert.deepEqual(subscribed, []);
      blocking = false;
      home.search.find('dune', function (r3) {
        assert.strictEqual(r3.from, 'lg');
        assert.deepEqual(subscribed, ['com.webos.service.nlpmanager/search'], 'not blocked, LG is asked');
        home.setLook({ searchFrom: 'auror' }, after);
      });
      function after() {
        assert.strictEqual(home.layout().look.searchFrom, undefined, 'back to AUROR\'s');
        console.log('  ✓ LG\'s search once chosen, blocked by the ad blocker where its host is');
        removeAll(dir);
        console.log('ALL test-auror-search-choice.js assertions passed!');
        process.exit(0);
      }
    });
  });
});
