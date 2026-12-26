/* The Immich view's sums (server/assets/auror-photos.js): the orders of the
 * albums and photos, the grid's lines and headings, a zoomed photo's limits
 * and the part of it in view, and the videos next to one and their seeking. Strict ES5: also runs on node 0.10. */
var assert = require('assert');
var photos = require('../server/assets/auror-photos');

function names(list) { return list.map(function (a) { return a.name || a.id; }).join(' '); }
function check(name, fn) { fn(); console.log('  ✓ ' + name); }

check('albums by each order, ones without dates last, equals as they were', function () {
  var albums = [
    { name: 'Neve', count: 1, from: '2026-02-01', to: '2026-02-01' }, { name: 'èra', count: 9, from: null, to: null },
    { name: 'Anni', count: 9, from: '2020-01-01', to: '2026-09-01' }, { name: 'Lago', count: 3, from: '2026-07-12', to: '2026-07-26' }
  ];
  assert.strictEqual(names(photos.sortAlbums(albums, 'added')), 'Neve èra Anni Lago');
  assert.strictEqual(names(photos.sortAlbums(albums, 'newest')), 'Anni Lago Neve èra');
  assert.strictEqual(names(photos.sortAlbums(albums, 'oldest')), 'Anni Neve Lago èra');
  assert.strictEqual(names(photos.sortAlbums(albums, 'count')), 'èra Anni Lago Neve');
  assert.strictEqual(photos.sortAlbums(albums, 'name')[0].name, 'Anni');
  assert.strictEqual(names(albums), 'Neve èra Anni Lago', 'the list given is left as it was');
});

// As Immich gives them, the newest first.
var ASSETS = [
  { id: 'a', date: '2026-07-26', place: 'Verona', country: 'Italia' }, { id: 'b', date: '2026-07-02', place: null, video: true },
  { id: 'c', date: '2026-06-30', place: 'Nizza', country: 'Francia' }, { id: 'd', date: '2026-06-01', place: 'Garda', country: 'Italia' },
  { id: 'e', date: '2025-01-01', place: 'Verona', country: 'Italia', video: true }, { id: 'f', date: null, place: 'Francia' }
];
function shown(assets, order, how) {
  var r = photos.arrange(assets, order, how);
  return names(r.list) + ' | ' + r.groups.map(function (g) { return g.at + g.first.id; }).join(' ');
}

check('photos by date in months, by place in countries, by type; an album\'s own order until one is chosen', function () {
  var newest = 'a b c d e f | 0a 2c 4e 5f', oldest = 'f e d c b a | 0f 1e 2d 4b';
  assert.strictEqual(shown(ASSETS, 'desc', 'newest'), newest);
  assert.strictEqual(shown(ASSETS, 'desc', 'oldest'), oldest);
  assert.strictEqual(shown(ASSETS, 'desc', undefined), newest);
  var turned = ASSETS.slice().reverse();
  assert.strictEqual(shown(turned, 'asc', undefined), oldest);
  assert.strictEqual(shown(turned, 'asc', 'newest'), newest);
  assert.strictEqual(shown(ASSETS, 'desc', 'place'), 'f c d a e b | 0f 1c 2d 3a 5b', 'no place last, the newest first in each');
  assert.strictEqual(shown(turned, 'asc', 'place'), 'f c d a e b | 0f 1c 2d 3a 5b');
  assert.strictEqual(shown(ASSETS, 'desc', 'type'), 'a c d f b e | 0a 4b');
  assert.strictEqual(shown([], 'desc', 'place'), ' | ');
});

var L = { cols: 3, pitch: 100 };
check('lines: each group on its own under a heading; up and down keep the column', function () {
  var all = photos.lines(8, [{ at: 0 }, { at: 4 }, { at: 5 }], L, 40);
  assert.deepEqual(all, [
    { top: 0, y: 40, from: 0, to: 3, head: 0 }, { top: 140, y: 140, from: 3, to: 4, head: -1 },
    { top: 240, y: 280, from: 4, to: 5, head: 1 }, { top: 380, y: 420, from: 5, to: 8, head: 2 }
  ]);
  assert.deepEqual([0, 2, 3, 4, 5, 7].map(function (i) { return photos.lineOf(all, i); }), [0, 0, 1, 2, 3, 3]);
  assert.strictEqual(photos.vertical(all, 2, 1), 3, 'the last of a shorter line');
  assert.strictEqual(photos.vertical(all, 7, -1), 4);
  assert.strictEqual(photos.vertical(all, 1, -1), -1);
  assert.strictEqual(photos.vertical(all, 6, 1), -1);
  assert.strictEqual(photos.lines(7, null, L, 40).length, 3, 'the albums have no headings');
  assert.deepEqual(photos.lines(0, [], L, 40), []);
});

check('scrolling: the line in focus whole in view, with its heading going up, a line at the top', function () {
  var all = photos.lines(30, [{ at: 0 }, { at: 9 }], L, 40);
  assert.strictEqual(photos.scrollFor(all, 0, 0, 100, 350), 0);
  assert.strictEqual(photos.scrollFor(all, 2, 0, 100, 350), 0);
  assert.strictEqual(photos.scrollFor(all, 3, 0, 100, 350), 140, 'the first line that leaves room for it');
  assert.strictEqual(photos.scrollFor(all, 3, 600, 100, 350), 340, 'up to its heading');
  all.forEach(function (line, n) {
    var top = photos.scrollFor(all, n, 0, 100, 350);
    assert.ok(line.top >= top && line.y + 100 <= top + 350, 'line ' + n);
  });
  assert.strictEqual(photos.scrollFor([], 0, 50, 100, 350), 0);
});

check('a zoomed photo moves to its edges and no further, whatever its shape', function () {
  assert.deepEqual(photos.panLimits(16 / 9, 1, 1920, 1080), { x: 0, y: 0 });
  assert.deepEqual(photos.panLimits(16 / 9, 2, 1920, 1080), { x: 960, y: 540 });
  assert.deepEqual(photos.panLimits(3 / 4, 2, 1920, 1080), { x: 0, y: 540 }, 'an upright one still narrower than the screen');
  assert.deepEqual(photos.panLimits(0, 2, 1920, 1080), { x: 960, y: 540 }, 'as the screen until its shape is known');
});

check('the part of a zoomed photo in view, for the map of it', function () {
  function part(ratio, zoom, x, y) {
    var r = photos.inView(ratio, zoom, x, y, 1920, 1080);
    return [r.left, r.top, r.width, r.height].map(function (n) { return Math.round(n * 1000) / 1000; }).join(' ');
  }
  assert.strictEqual(part(16 / 9, 1, 0, 0), '0 0 1 1');
  assert.strictEqual(part(16 / 9, 2, 0, 0), '0.25 0.25 0.5 0.5', 'its middle');
  assert.strictEqual(part(16 / 9, 2, 960, -540), '0 0.5 0.5 0.5', 'moved to its bottom left corner');
  assert.strictEqual(part(3 / 4, 2, 0, 540), '0 0 1 0.5', 'an upright one, all its width');
  assert.strictEqual(part(0, 4, 0, 0), '0.375 0.375 0.25 0.25', 'as the screen until its shape is known');
});

check('the videos before and after, past the photos between them', function () {
  var list = [{}, { video: true }, {}, {}, { video: true }];
  assert.deepEqual([photos.videoNear(list, 1, 1), photos.videoNear(list, 4, -1), photos.videoNear(list, 1, -1), photos.videoNear(list, 4, 1), photos.videoNear(list, 2, 1)], [4, 1, -1, -1, 4]);
});

check('a held key seeks further, and times read as a clock', function () {
  assert.deepEqual([0, 4, 5, 14, 15, 40].map(photos.seekStep), [10, 10, 30, 30, 60, 60]);
  assert.deepEqual([0, 9.9, 83, 3683, NaN, -5].map(photos.clock), ['0:00', '0:09', '1:23', '1:01:23', '0:00', '0:00']);
});

check('20,000 photos in 2,000 places are arranged in well under a second', function () {
  var many = [];
  for (var i = 0; i < 20000; i++) many.push({ id: i, date: '2026-01-01', place: 'P' + (i * 7919 % 2000), country: 'C' + (i % 40) });
  var start = Date.now(), r = photos.arrange(many, 'desc', 'place');
  assert.strictEqual(photos.lines(r.list.length, r.groups, { cols: 6, pitch: 168 }, 64)[0].from, 0);
  assert.ok(Date.now() - start < 1000);
});

console.log('ALL test-auror-photos.js assertions passed!');
