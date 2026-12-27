/* AUROR's search: titles from TMDB with where they are in Italy, the
 * library's own from Jellyfin, offered on the apps the TV has, and the TMDB
 * key linked from a phone. Strict ES5: also runs on node 0.10. */
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var search = require('../server/lib/auror-search');

var KEY = '0123456789abcdef0123456789abcdef';
var dir = fs.mkdtempSync ? fs.mkdtempSync(path.join(os.tmpdir(), 'auror-search-')) : path.join(os.tmpdir(), 'auror-search-' + process.pid);
try { fs.mkdirSync(dir); } catch (e) {}

var asked, launched, library, tmdbDown, tmdbRefuses, held;
var APPS = [
  { id: 'netflix', title: 'Netflix', icon: '/x/n.png' },
  { id: 'amazon', title: 'Prime Video', icon: '' },
  { id: 'org.jellyfin.webos', title: 'Jellyfin', icon: '/x/j.png' }
];
var TITLES = {
  '/movie/10': { id: 10, title: 'Dune', original_title: 'Dune', release_date: '2021-09-15', runtime: 155, genres: [{ name: 'Fantascienza' }],
    backdrop_path: '/d.jpg', 'watch/providers': { results: { IT: {
      flatrate: [{ provider_name: 'Netflix' }, { provider_name: 'NOW' }],
      rent: [{ provider_name: 'Apple TV' }, { provider_name: 'Netflix' }], buy: [{ provider_name: 'Apple TV' }] } } } },
  '/tv/20': { id: 20, name: 'Dune: Prophecy', original_name: 'Dune: Prophecy', first_air_date: '2024-11-17', episode_run_time: [60],
    poster_path: '/p.jpg', 'watch/providers': { results: { IT: { flatrate: [{ provider_name: 'Amazon Prime Video with Ads' }] } } } },
  '/movie/30': { id: 30, title: 'Dune (1984)', release_date: '1984-12-14', 'watch/providers': { results: { US: { flatrate: [{ provider_name: 'Max' }] } } } }
};
function getJson(url, cb) {
  asked.push(url);
  var u = url.replace('https://api.themoviedb.org/3', '');
  if (tmdbDown) return setImmediate(function () { cb(new Error('offline')); });
  // As lib/fetch words a refusal, with the address in it.
  if (tmdbRefuses) return setImmediate(function () { cb(new Error('api.themoviedb.org returned 401 for /3' + u)); });
  if (held && /^\/tv\//.test(u)) return held.push(function () { cb(null, TITLES[u.split('?')[0]]); });
  assert.ok(/[?&]api_key=0123456789abcdef0123456789abcdef(&|$)/.test(u), 'the key goes with every request');
  setImmediate(function () {
    if (/^\/configuration\?/.test(u)) return cb(null, { images: {} });
    if (/^\/search\/multi\?/.test(u)) {
      assert.ok(/language=it-IT/.test(u) && /region=IT/.test(u));
      return cb(null, { results: [{ media_type: 'movie', id: 10 }, { media_type: 'person', id: 99 }, { media_type: 'tv', id: 20 }, { media_type: 'movie', id: 30 }] });
    }
    var m = /^(\/(?:movie|tv)\/\d+)\?/.exec(u);
    if (m && TITLES[m[1]]) return cb(null, TITLES[m[1]]);
    cb(new Error('not found'));
  });
}
var jellyfin = { search: function (q, cb) { setImmediate(function () { cb(library); }); } };

function setUp(opts) {
  asked = []; launched = []; tmdbDown = false; tmdbRefuses = false; held = null;
  library = [
    { title: 'Dune', kind: 'film', year: 2021, minutes: 155, genre: 'Sci-Fi', tmdb: '10', image: '/api/home/jellyfin/image?id=a' },
    { title: 'Il mio film di casa', kind: 'film', year: 2019, minutes: 90, genre: null, tmdb: null, image: null }
  ];
  search.init({ stateDir: dir, getJson: getJson, jellyfin: (opts && opts.jellyfin) || jellyfin, now: Date.now,
    deadlineMs: opts && opts.deadlineMs, apps: function (cb) { cb((opts && opts.apps) || APPS); },
    launch: function (id, params, cb) { launched.push(id); cb({ ok: true }); } });
}

var steps = [];
// Whether the phone's page finds its code still good.
function live(c) {
  var ok = null;
  search.link({ c: c, check: true }, function (r) { ok = r.ok; });
  return ok;
}

function step(name, fn) { steps.push([name, fn]); }

step('without a TMDB key, only the library is searched', function (done) {
  try { fs.unlinkSync(path.join(dir, 'tmdb.json')); } catch (e) {}
  setUp();
  search.find('dune', function (r) {
    assert.ok(r.ok);
    assert.strictEqual(asked.length, 0, 'TMDB is not asked');
    assert.strictEqual(r.tmdb, false);
    assert.deepEqual(r.results.map(function (h) { return h.title; }), ['Dune', 'Il mio film di casa']);
    assert.deepEqual(r.results[0].apps.map(function (a) { return a.id; }), ['org.jellyfin.webos']);
    done();
  });
});

step('the key is tried before it is kept, and only with a live code', function (done) {
  setUp();
  search.link({ c: 'nope', key: KEY }, function (r) {
    assert.ok(r.expired);
    var code = /c=([0-9a-f]+)/.exec(search.pair('http://tv:8080').url)[1];
    search.link({ c: code, key: 'short' }, function (r2) {
      assert.strictEqual(r2.ok, false);
      search.link({ c: code, key: KEY }, function (r3) {
        assert.ok(r3.ok);
        assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'tmdb.json'), 'utf8')).key, KEY);
        assert.strictEqual(search.status().configured, true);
        done();
      });
    });
  });
});

step('titles come with the apps here, the services not here, and rent or buy', function (done) {
  setUp();
  search.find('dune', function (r) {
    assert.ok(r.ok && r.tmdb);
    var titles = r.results.map(function (h) { return h.title; });
    // The library's own first, then what is to watch here; one not in Italy is counted.
    assert.deepEqual(titles, ['Il mio film di casa', 'Dune', 'Dune: Prophecy']);
    assert.strictEqual(r.elsewhere, 1);
    var dune = r.results[1];
    assert.deepEqual(dune.apps.map(function (a) { return a.id; }), ['org.jellyfin.webos', 'netflix'], 'Jellyfin by its TMDB id, and Netflix');
    assert.deepEqual(dune.also, ['NOW']);
    assert.deepEqual(dune.rent, ['Apple TV'], 'a service that streams it is not named again to rent');
    assert.deepEqual(dune.buy, ['Apple TV']);
    assert.strictEqual(dune.minutes, 155);
    assert.strictEqual(dune.poster, 'https://image.tmdb.org/t/p/w780/d.jpg');
    assert.deepEqual(r.results[2].apps.map(function (a) { return a.id; }), ['amazon'], 'Prime Video with Ads is the Prime Video app');
    assert.strictEqual(r.results[2].kind, 'series');
    var before = asked.length;
    search.find('Dune', function () {
      assert.strictEqual(asked.length, before, 'asked again, it is answered from what was kept');
      done();
    });
  });
});

step('only an app the last search offered for that title opens, at its start', function (done) {
  setUp();
  search.find('dune', function (r) {
    var dune = r.results[1];
    search.open({ id: dune.id, app: 'amazon' }, function (no) {
      assert.strictEqual(no.ok, false);
      search.open({ id: dune.id, app: 'netflix' }, function (yes) {
        assert.ok(yes.ok);
        assert.deepEqual(launched, ['netflix']);
        done();
      });
    });
  });
});

step('TMDB not answering still gives the library, and says so', function (done) {
  setUp();
  tmdbDown = true;
  search.find('altro', function (r) {
    assert.ok(r.ok && r.tmdbFailed && !r.tmdbRefused);
    assert.deepEqual(r.results.map(function (h) { return h.title; }), ['Dune', 'Il mio film di casa']);
    library = [];
    search.find('altro ancora', function (r2) {
      assert.ok(r2.ok && r2.tmdbFailed, 'an empty library does not hide it');
      assert.strictEqual(search.blocked(), null, 'LG is never asked, so nothing blocks it');
      done();
    });
  });
});

step('a key TMDB refuses is told apart from TMDB not answering', function (done) {
  setUp();
  tmdbRefuses = true;
  search.find('rifiuto', function (r) {
    assert.ok(r.tmdbFailed && r.tmdbRefused);
    var code = /c=([0-9a-f]+)/.exec(search.pair('http://tv:8080').url)[1];
    search.link({ c: code, key: KEY }, function (r2) {
      assert.strictEqual(r2.ok, false);
      assert.ok(/did not accept the key/.test(r2.error), r2.error);
      assert.ok(r2.error.indexOf(KEY) === -1, 'the key is not echoed');
      tmdbRefuses = false;
      tmdbDown = true;
      search.link({ c: code, key: KEY }, function (r3) {
        assert.ok(/did not answer/.test(r3.error), r3.error);
        search.link({ c: code, key: 'short' }, function (r4) {
          assert.ok(/^A TMDB API key/.test(r4.error));
          done();
        });
      });
    });
  });
});

step('a search overtaken by a newer one is answered at once', function (done) {
  setUp();
  var first = null;
  search.find('du', function (r) { first = r; });
  search.find('dune', function (r) {
    assert.ok(first && first.stale && !first.results.length, 'the first is answered, empty');
    assert.ok(!r.stale && r.results.length);
    done();
  });
});

step('the deadline answers with what has arrived', function (done) {
  setUp({ deadlineMs: 30 });
  held = [];
  search.find('lento', function (r) {
    assert.ok(r.ok && r.partial);
    var titles = r.results.map(function (h) { return h.title; });
    assert.ok(titles.indexOf('Dune') !== -1 && titles.indexOf('Dune: Prophecy') === -1, 'the series still on its way is left out');
    held.forEach(function (f) { f(); });
    done();
  });
});

step('without Jellyfin linked or TMDB, nothing is reported as found in Jellyfin', function (done) {
  try { fs.unlinkSync(path.join(dir, 'tmdb.json')); } catch (e) {}
  setUp({ jellyfin: { search: function (q, cb) { cb(null); }, status: function () { return { configured: false }; } } });
  search.find('dune', function (r) {
    assert.ok(r.ok && r.tmdb === false && r.jellyfin === false && r.jellyfinLinked === false);
    setUp({ jellyfin: { search: function (q, cb) { cb(null); }, status: function () { return { configured: true }; } } });
    search.find('dune', function (r2) {
      assert.ok(r2.jellyfin === false && r2.jellyfinLinked === true, 'linked but not answering');
      fs.writeFileSync(path.join(dir, 'tmdb.json'), JSON.stringify({ key: KEY }));
      done();
    });
  });
});

step('a library series is not matched to a TMDB film with its number', function (done) {
  setUp();
  library = [{ title: 'Game of Thrones', kind: 'series', year: 2011, tmdb: '10', image: null }];
  search.find('trono', function (r) {
    var titles = r.results.map(function (h) { return h.title; });
    assert.strictEqual(titles[0], 'Game of Thrones', 'the series is kept as the library\'s own');
    var dune = r.results[titles.indexOf('Dune')];
    assert.ok(dune.apps.every(function (a) { return a.id !== 'org.jellyfin.webos'; }), 'the film gets no Jellyfin chip');
    done();
  });
});

step('without Jellyfin\'s app, a library title is named, not dropped', function (done) {
  setUp({ apps: APPS.slice(0, 2) });
  library = [{ title: 'Dune (1984)', kind: 'film', year: 1984, tmdb: '30', image: null }];
  search.find('dune 84', function (r) {
    var old = r.results.filter(function (h) { return h.title === 'Dune (1984)'; })[0];
    assert.ok(old, 'listed although not in Italy');
    assert.deepEqual(old.apps, []);
    assert.deepEqual(old.also, ['Jellyfin']);
    assert.strictEqual(r.elsewhere, 0);
    done();
  });
});

step('a service\'s own app wins over its variants', function (done) {
  setUp({ apps: [{ id: 'kids', title: 'YouTube Kids' }, { id: 'yt', title: 'YouTube' }, { id: 'nf', title: 'Netflix' },
    { id: 'apv', title: 'Amazon Prime Video' }, { id: 'pv', title: 'Prime Video' }] });
  search.find('dune', function (r) {
    var series = r.results.filter(function (h) { return h.title === 'Dune: Prophecy'; })[0];
    assert.deepEqual(series.apps.map(function (a) { return a.id; }), ['pv']);
    done();
  });
});

step('accents fold, and other scripts are kept', function (done) {
  setUp();
  library = [{ title: 'Amelie', kind: 'film', year: 2001, tmdb: null, image: null }];
  TITLES['/movie/40'] = { id: 40, title: 'Il favoloso mondo di Am\u00e9lie', original_title: 'Le Fabuleux Destin d\u2019Am\u00e9lie Poulain', release_date: '2001-04-25',
    'watch/providers': { results: { IT: { flatrate: [{ provider_name: 'Netflix' }] } } } };
  library[0].title = 'Il favoloso mondo di Amelie';
  var multi = getJson;
  search.init({ stateDir: dir, now: Date.now, jellyfin: jellyfin, apps: function (cb) { cb(APPS); },
    getJson: function (url, cb) {
      if (/\/search\/multi\?/.test(url)) { asked.push(url); return setImmediate(function () { cb(null, { results: [{ media_type: 'movie', id: 40 }] }); }); }
      multi(url, cb);
    } });
  search.find('amelie', function (r) {
    assert.strictEqual(r.results.length, 1, 'one title, not the library\'s copy twice');
    assert.strictEqual(r.results[0].apps[0].id, 'org.jellyfin.webos');
    var n = asked.length;
    search.find('\u5343\u3068\u5343\u5c0b', function () {
      search.find('\uae30\uc0dd\ucda9', function () {
        assert.strictEqual(asked.length, n + 2, 'two queries in other scripts are two searches, not one');
        delete TITLES['/movie/40'];
        done();
      });
    });
  });
});

step('the code shown is kept while asked for or used, and lapses ten minutes after', function (done) {
  var clock = 1000000;
  search.init({ stateDir: dir, getJson: getJson, now: function () { return clock; } });
  var url = search.pair('http://tv:8080').url, code = /c=([0-9a-f]+)/.exec(url)[1];
  clock += 9 * 60000;
  assert.strictEqual(search.pair('http://tv:8080').url, url, 'asked again, the same code');
  clock += 9 * 60000;
  assert.ok(live(code));
  clock += 10 * 60000 + 1;
  assert.strictEqual(live(code), false, 'left alone, it lapses');
  assert.notStrictEqual(search.pair('http://tv:8080').url, url);
  done();
});

step('unlinking removes the key', function (done) {
  setUp();
  search.forget(function (r) {
    assert.strictEqual(r.configured, false);
    assert.ok(!fs.existsSync(path.join(dir, 'tmdb.json')));
    done();
  });
});

(function next(i) {
  if (i >= steps.length) {
    console.log('ALL test-auror-search.js assertions passed!');
    return;
  }
  steps[i][1](function () {
    console.log('  ✓ ' + steps[i][0]);
    next(i + 1);
  });
})(0);
