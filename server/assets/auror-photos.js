/*
 * The Immich view's sums, apart from the page so they can be tested: the
 * order of the albums and of an album's photos, the lines of the grid with
 * their headings, how far a zoomed photo moves and the part of it in view,
 * the videos before and after one, and a video's seeking.
 * home.html draws with them. Strict ES5, for webOS.
 */
(function (root) {
  var ALBUM_SORTS = ['added', 'name', 'newest', 'oldest', 'count'];
  var PHOTO_SORTS = ['newest', 'oldest', 'place', 'type'];
  var ZOOMS = [1, 2, 3, 4];

  // Sorted by compare, equals as they were: Array.sort did not keep them before Chromium 70.
  function sorted(list, compare) {
    return list.map(function (it, i) { return { it: it, i: i }; })
      .sort(function (x, y) { return compare(x.it, y.it) || x.i - y.i; })
      .map(function (x) { return x.it; });
  }

  // a before b, with what is missing last either way.
  function byText(a, b, down) {
    if (!a || !b) return a ? -1 : b ? 1 : 0;
    return a === b ? 0 : (a < b) === !down ? -1 : 1;
  }

  // 'added' is the server's own order: the album last added to first.
  function sortAlbums(albums, how) {
    if (how === 'name') return sorted(albums, function (a, b) { return a.name.localeCompare(b.name); });
    if (how === 'newest') return sorted(albums, function (a, b) { return byText(a.to || a.from, b.to || b.from, true); });
    if (how === 'oldest') return sorted(albums, function (a, b) { return byText(a.from || a.to, b.from || b.to); });
    if (how === 'count') return sorted(albums, function (a, b) { return b.count - a.count; });
    return albums.slice();
  }

  // The order an album is shown in: the one chosen, or its own on Immich.
  function photoSort(how, order) {
    return PHOTO_SORTS.indexOf(how) !== -1 ? how : order === 'asc' ? 'oldest' : 'newest';
  }

  /*
   * An album's photos in the order asked for, with where each group starts:
   * { list, groups: [{ at, first }] }, first being the group's first photo,
   * which its heading is written from. By date the groups are months; by
   * place, the places by country, those with none last, the newest first in
   * each; by type, the photos and then the videos.
   */
  function arrange(assets, order, how) {
    how = photoSort(how, order);
    var list = (how === 'oldest') === (order === 'asc') ? assets.slice() : assets.slice().reverse();
    var key = how === 'place' ? placeKey : how === 'type' ? typeKey : monthKey;
    if (how === 'place' || how === 'type') list = gathered(list, key);
    var groups = [], last = null;
    list.forEach(function (a, i) {
      var k = key(a);
      if (k !== last) groups.push({ at: i, first: a });
      last = k;
    });
    return { list: list, groups: groups };
  }
  function monthKey(a) { return a.date ? a.date.slice(0, 7) : ''; }
  function typeKey(a) { return a.video ? '2' : '1'; }
  function placeKey(a) { return a.place ? (a.country || a.place) + '\n' + a.place : ''; }

  // Each key's together, the keys in order: only they are compared, as an album may hold 20,000.
  function gathered(list, key) {
    var by = {}, keys = [];
    list.forEach(function (a) {
      var k = key(a);
      if (!by.hasOwnProperty(k)) { by[k] = []; keys.push(k); }
      by[k].push(a);
    });
    keys.sort(function (a, b) { return !a || !b ? (a ? -1 : 1) : a.localeCompare(b); });
    return [].concat.apply([], keys.map(function (k) { return by[k]; }));
  }

  /*
   * The grid's lines, each group starting one of its own under a heading:
   * { top, y, from, to, head }. top is the heading's, y the tiles', head the
   * group's index or -1.
   */
  function lines(count, groups, layout, headHeight) {
    var out = [], y = 0, i = 0, g = 0;
    groups = groups || [];
    while (i < count) {
      var head = g < groups.length && groups[g].at === i ? g++ : -1;
      var end = Math.min(count, i + layout.cols, g < groups.length ? groups[g].at : count);
      var top = y;
      if (head !== -1) y += headHeight;
      out.push({ top: top, y: y, from: i, to: end, head: head });
      y += layout.pitch;
      i = end;
    }
    return out;
  }

  function lineOf(all, i) {
    var a = 0, b = all.length - 1;
    while (a < b) {
      var mid = (a + b + 1) >> 1;
      if (all[mid].from <= i) a = mid; else b = mid - 1;
    }
    return a;
  }

  // Where the grid is scrolled to so that line n shows whole, from where it is, a line always at its top.
  function scrollFor(all, n, top, pitch, viewHeight) {
    if (!all[n]) return 0;
    if (all[n].top < top) return all[n].top;
    var need = all[n].y + pitch - viewHeight;
    if (need <= top) return top;
    for (var k = 0; k < n && all[k].top < need; k++);
    return all[k].top;
  }

  // The tile a line up (-1) or down (1) from tile i, in its column or the line's last; -1 past either end.
  function vertical(all, i, d) {
    var n = lineOf(all, i), to = all[n + d];
    return to ? Math.min(to.to - 1, to.from + i - all[n].from) : -1;
  }

  // How far from the middle a photo of that shape (width / height), shown whole at 1, can move at a zoom.
  function panLimits(ratio, zoom, width, height) {
    ratio = ratio || width / height;
    var w = Math.min(width, height * ratio), h = Math.min(height, width / ratio);
    return { x: Math.max(0, (w * zoom - width) / 2), y: Math.max(0, (h * zoom - height) / 2) };
  }

  // The part of that photo in view, zoomed and moved by x and y: { left, top, width, height } as shares of it.
  function inView(ratio, zoom, x, y, width, height) {
    ratio = ratio || width / height;
    var w = Math.min(width, height * ratio) * zoom, h = Math.min(height, width / ratio) * zoom;
    var across = Math.min(1, width / w), down = Math.min(1, height / h);
    return { left: clamp(0.5 - x / w - across / 2, 0, 1 - across), top: clamp(0.5 - y / h - down / 2, 0, 1 - down), width: across, height: down };
  }

  // The nearest video before (-1) or after (1) the one at i, or -1.
  function videoNear(list, i, d) {
    for (i += d; list[i]; i += d) if (list[i].video) return i;
    return -1;
  }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  // The seconds one press moves a video, longer the longer the key is held (presses so far).
  function seekStep(presses) { return presses < 5 ? 10 : presses < 15 ? 30 : 60; }

  // 83 as 1:23, 3683 as 1:01:23.
  function clock(seconds) {
    var s = Math.max(0, Math.floor(seconds || 0)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
  }

  var api = { ALBUM_SORTS: ALBUM_SORTS, PHOTO_SORTS: PHOTO_SORTS, ZOOMS: ZOOMS, sortAlbums: sortAlbums, photoSort: photoSort, arrange: arrange,
    lines: lines, lineOf: lineOf, scrollFor: scrollFor, vertical: vertical, panLimits: panLimits, inView: inView, videoNear: videoNear, clamp: clamp, seekStep: seekStep, clock: clock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AurorPhotos = api;
})(this);
