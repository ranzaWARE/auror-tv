/*
 * lib/auror-ha.js - Home Assistant on AUROR's Glasshouse Home: its tile in the
 * Apps row opens a panel of the entities chosen for the TV, as AUROR's own
 * tiles: lights and switches turned on and off, heating and air conditioning
 * set, covers opened and closed, scenes and scripts run, sensors read and
 * cameras watched. The tile can also open Home Assistant's own dashboard in
 * the TV's browser.
 *
 * This is the other way round from lib/ha, which puts the TV into Home
 * Assistant over MQTT: here the TV asks Home Assistant, over its REST API,
 * with a long-lived access token of the owner's. Address and token are
 * linked from a phone, as Jellyfin's are, and kept in auror-ha.json readable
 * by root only, with the entities chosen on the same page. The view never
 * has the token, and only the entities chosen can be acted on, with the
 * services each kind has here and no others.
 *
 * Strict ES5: runs on node 0.12.
 */
var parseUrl = require('url').parse;
var auror = require('./auror-request');
var msg = require('./say').msg;

var STATES_TTL_MS = 2000;
var CODE_IDLE_MS = 30 * 60000;
var MAX_CHOSEN = 80;
var ENTITY = /^[a-z_]+\.[a-z0-9_]{1,200}$/;

/*
 * The kinds of entity the panel shows, in its order, each with the domains it
 * takes. Locks and alarms are left out: not something to open from a remote.
 */
var GROUPS = [
  { id: 'climate', domains: ['climate'] },
  { id: 'power', domains: ['light', 'switch', 'input_boolean', 'fan'] },
  { id: 'covers', domains: ['cover'] },
  { id: 'scenes', domains: ['scene', 'script'] },
  { id: 'sensors', domains: ['sensor', 'binary_sensor'] },
  { id: 'cameras', domains: ['camera'] }
];
// What each panel tile may ask for, as Home Assistant's services.
var ACTIONS = {
  toggle: ['light', 'switch', 'input_boolean', 'fan', 'cover'],
  run: ['scene', 'script'],
  temperature: ['climate'],
  mode: ['climate'],
  open: ['cover'],
  close: ['cover'],
  stop: ['cover']
};
// Picked to start with, before anything is chosen: few enough to read.
var SUGGESTED = { climate: true, light: true, cover: true, scene: true, camera: true };
var SENSOR_CLASSES = { temperature: true, humidity: true, power: true, energy: true, pm25: true, carbon_dioxide: true };

// What is linked: { server, token, place, chosen }, chosen null until something is.
var linked = require('./auror-link').create({ file: 'auror-ha.json', page: '/ha', codeMs: CODE_IDLE_MS, read: function (raw) {
  if (typeof raw.server !== 'string' || typeof raw.token !== 'string') return null;
  return { server: raw.server, token: raw.token, place: String(raw.place || ''),
    chosen: Array.isArray(raw.chosen) ? raw.chosen.filter(isEntity).slice(0, MAX_CHOSEN) : null };
} });
var nowMs = Date.now;
var control = null;
var statesCache = null;

/**
 * @param {Object} opts
 * @param {string} opts.stateDir
 * @param {function(string, any, function(Object): void): void} [opts.control] doControl, for launchUrl
 * @param {function(): number} [opts.now] for tests
 */
function init(opts) {
  linked.init(opts.stateDir, opts.now);
  control = opts.control || null;
  nowMs = opts.now || Date.now;
  statesCache = null;
}

function isEntity(id) { return typeof id === 'string' && ENTITY.test(id); }

// As typed, on port 8123 where http:// has none given.
function serverAddress(typed) {
  var s = auror.serverAddress(typed, /\/(api|lovelace)(\/.*)?$/i), u = s && parseUrl(s);
  return u && u.protocol === 'http:' && !u.port ? s.replace(/^(http:\/\/[^\/]+)/i, '$1:8123') : s;
}

// auror-request's, with the token: GET, or POST with opts.body.
function request(c, pathAndQuery, opts, cb) {
  auror.request(c.server + pathAndQuery, { body: opts.body, raw: opts.raw, headers: { 'Authorization': 'Bearer ' + c.token } }, cb);
}

function notLinked() { return msg('srv.ha.none', 'Home Assistant is not linked'); }
function unreachable(err) { return msg('srv.ha.unreachable', 'Home Assistant did not answer: {error}', { error: err.message }); }
function tokenRefused() { return msg('srv.ha.refused', 'Home Assistant refused the token'); }
function notSaved() { return msg('srv.ha.saveFailed', 'could not save the Home Assistant details'); }

function api(pathAndQuery, body, cb) {
  var c = linked.details();
  if (!c) return cb(notLinked());
  request(c, pathAndQuery, { body: body }, function (err, status, b) {
    // Unlinked, or linked anew, while it answered: not kept as the new server's.
    if (linked.details() !== c) return cb(notLinked());
    if (err) return cb(unreachable(err));
    if (status === 401 || status === 403) return cb(tokenRefused());
    if (status < 200 || status > 299) return cb(msg('srv.ha.status', 'Home Assistant answered {status}', { status: status }));
    cb(null, b);
  });
}

function domainOf(id) { return id.split('.')[0]; }
function groupOf(id) {
  var d = domainOf(id);
  for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].domains.indexOf(d) !== -1) return GROUPS[i].id;
  return null;
}

// ------------------------------------------------------------- states

function allStates(cb) {
  if (statesCache && nowMs() - statesCache.at < STATES_TTL_MS) return cb(null, statesCache.list);
  api('/api/states', null, function (error, list) {
    if (error) return cb(error);
    var out = (Array.isArray(list) ? list : []).filter(function (s) { return s && ENTITY.test(String(s.entity_id)) && groupOf(s.entity_id); });
    statesCache = { at: nowMs(), list: out };
    cb(null, out);
  });
}

function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

// What the view needs of one entity, and nothing it does not.
function view(s) {
  var a = s.attributes || {}, d = domainOf(s.entity_id);
  var v = { id: s.entity_id, group: groupOf(s.entity_id), domain: d, name: String(a.friendly_name || s.entity_id), state: String(s.state) };
  if (d === 'climate') {
    v.current = num(a.current_temperature);
    v.target = num(a.temperature);
    v.min = num(a.min_temp);
    v.max = num(a.max_temp);
    v.step = num(a.target_temp_step) || 0.5;
    v.modes = Array.isArray(a.hvac_modes) ? a.hvac_modes.filter(function (m) { return typeof m === 'string'; }) : [];
    v.action = typeof a.hvac_action === 'string' ? a.hvac_action : null;
    v.humidity = num(a.current_humidity);
  } else if (d === 'light') {
    v.brightness = num(a.brightness) !== null ? Math.round(a.brightness / 2.55) : null;
  } else if (d === 'cover') {
    v.position = num(a.current_position);
  } else if (d === 'sensor' || d === 'binary_sensor') {
    v.unit = typeof a.unit_of_measurement === 'string' ? a.unit_of_measurement : null;
    v.deviceClass = typeof a.device_class === 'string' ? a.device_class : null;
  }
  return v;
}

// The first pick's size, shared among the groups (firstPick).
var FIRST_PICK = 40;

function byPanelOrder(x, y) {
  var order = GROUPS.map(function (g) { return g.id; });
  return order.indexOf(x.group) - order.indexOf(y.group) || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0);
}

/*
 * With none chosen yet, FIRST_PICK taken a group at a time, one of each in
 * turn: so many lights and readings do not crowd out heating and cameras.
 */
function firstPick(views) {
  var byGroup = {};
  views.slice().sort(byPanelOrder).forEach(function (v) { (byGroup[v.group] = byGroup[v.group] || []).push(v); });
  var out = [];
  for (var round = 0, added = true; added && out.length < FIRST_PICK; round++) {
    added = false;
    GROUPS.forEach(function (g) {
      var list = byGroup[g.id];
      if (list && list[round] && out.length < FIRST_PICK) { out.push(list[round]); added = true; }
    });
  }
  return out;
}

/*
 * The entities chosen for the TV, in the panel's order, or with none chosen
 * yet, a first pick: heating, lights, covers, scenes, cameras and the usual
 * readings, at most 40.
 */
function states(cb) {
  var c = linked.details();
  if (!c) return cb({ ok: false, error: notLinked() });
  allStates(function (error, list) {
    if (error) return cb({ ok: false, error: error });
    var out = c.chosen
      ? list.filter(function (s) { return c.chosen.indexOf(s.entity_id) !== -1; }).map(view)
      : firstPick(list.filter(function (s) {
        var d = domainOf(s.entity_id);
        return SUGGESTED[d] || (d === 'sensor' && SENSOR_CLASSES[(s.attributes || {}).device_class]);
      }).map(view));
    out.sort(byPanelOrder);
    cb({ ok: true, place: c.place, chosen: !!c.chosen, entities: out });
  });
}

// ------------------------------------------------------------- acting

/*
 * { id, action, value }: only an entity chosen (or first picked) for the TV,
 * and only what its kind may do here.
 */
function act(body, cb) {
  var id = String(body && body.id || ''), action = String(body && body.action || '');
  if (!isEntity(id) || !Object.prototype.hasOwnProperty.call(ACTIONS, action) || ACTIONS[action].indexOf(domainOf(id)) === -1) {
    return cb({ ok: false, error: msg('srv.ha.notAllowed', 'that is not something the TV can do here') });
  }
  states(function (r) {
    if (!r.ok) return cb(r);
    /** @type {any} */
    var hit = null;
    r.entities.forEach(function (e) { if (e.id === id) hit = e; });
    if (!hit) return cb({ ok: false, error: msg('srv.ha.notChosen', 'that entity is not one chosen for the TV') });
    var d = hit.domain, service, data = { entity_id: id };
    if (action === 'toggle') service = d === 'cover' ? 'cover/toggle' : 'homeassistant/toggle';
    else if (action === 'run') service = d + '/turn_on';
    else if (action === 'open') service = 'cover/open_cover';
    else if (action === 'close') service = 'cover/close_cover';
    else if (action === 'stop') service = 'cover/stop_cover';
    else if (action === 'temperature') {
      var t = Number(body.value);
      if (!isFinite(t) || (hit.min !== null && t < hit.min) || (hit.max !== null && t > hit.max)) {
        return cb({ ok: false, error: msg('srv.ha.range', 'that temperature is out of range') });
      }
      service = 'climate/set_temperature';
      data.temperature = Math.round(t * 10) / 10;
    } else if (action === 'mode') {
      if (hit.modes.indexOf(String(body.value)) === -1) return cb({ ok: false, error: msg('srv.ha.mode', 'that mode is not one this entity has') });
      service = 'climate/set_hvac_mode';
      data.hvac_mode = String(body.value);
    }
    api('/api/services/' + service, data, function (error) {
      if (error) return cb({ ok: false, error: error });
      statesCache = null;
      console.log('auror-ha: ' + service + ' ' + id);
      // Home Assistant takes a moment to report the new state.
      setTimeout(function () { states(cb); }, 400);
    });
  });
}

// ------------------------------------------------------------- cameras

/*
 * A camera to res: a still, or with live, Home Assistant's MJPEG stream,
 * which the TV's browser shows in an img as it comes. Only a camera chosen,
 * once anything is.
 */
function camera(query, res) {
  var c = linked.details(), id = String(query.id || '');
  if (!c || !isEntity(id) || domainOf(id) !== 'camera' || (c.chosen && c.chosen.indexOf(id) === -1)) return auror.refuse(res, 404);
  var live = query.live === '1';
  request(c, '/api/' + (live ? 'camera_proxy_stream/' : 'camera_proxy/') + id, { raw: true }, function (err, status, upstream) {
    auror.passPicture(res, err, status, upstream, 'no-store', /^(image\/|multipart\/x-mixed-replace)/i);
  });
}

// ------------------------------------------------------------- Home Assistant's own dashboard

function openDashboard(cb) {
  var c = linked.details();
  if (!c) return cb({ ok: false, error: notLinked() });
  if (!control) return cb({ ok: false, error: 'not ready' });
  control('launchUrl', c.server + '/', function (r) { cb(r && r.ok ? { ok: true } : { ok: false, error: (r && r.error) || 'no answer' }); });
}

// ------------------------------------------------------------- linking and choosing, from a phone

function status() {
  var c = linked.details();
  if (!c) return { ok: true, configured: false };
  return { ok: true, configured: true, server: parseUrl(c.server).host, place: c.place, chosen: c.chosen ? c.chosen.length : null };
}

function expired() {
  return { ok: false, expired: true, error: msg('srv.ha.expired', 'This code has expired. Open Home Assistant in the TV\'s Home settings for a new one.') };
}

/*
 * From the phone: { c, server, token }, tried on /api/config before it is
 * kept; or { c, check: true } as the page opens, which says whether a server
 * is linked already, so the page can go straight to choosing.
 */
function link(body, cb) {
  if (!linked.codeValid(body.c)) return cb(expired());
  var was = linked.details();
  // The code is not spent by linking: choosing comes next, on the same page.
  if (body.check === true) return cb({ ok: true, valid: true, linked: !!was, place: was ? was.place : '' });
  var server = serverAddress(body.server);
  var token = String(body.token || '').trim();
  if (!server) return cb({ ok: false, error: msg('srv.home.jfServer', 'the server address is not valid') });
  if (!/^[A-Za-z0-9_\-.]{20,1000}$/.test(token)) return cb({ ok: false, error: msg('srv.ha.token', 'that is not a long-lived access token: make one in Home Assistant, Profile, Security') });
  request({ server: server, token: token }, '/api/config', {}, function (err, st, conf) {
    if (err) return cb({ ok: false, error: unreachable(err) });
    if (st === 401 || st === 403) return cb({ ok: false, error: tokenRefused() });
    if (st !== 200 || !conf || typeof conf !== 'object' || !conf.version) {
      return cb({ ok: false, error: msg('srv.ha.notHa', 'that address did not answer as Home Assistant; its port is usually 8123') });
    }
    var place = String(conf.location_name || '');
    was = linked.details();
    if (!linked.keep({ server: server, token: token, place: place, chosen: was && was.server === server ? was.chosen : null })) return cb({ ok: false, error: notSaved() });
    statesCache = null;
    console.log('auror-ha: linked from a phone, ' + (place || server) + ', Home Assistant ' + conf.version);
    cb({ ok: true, place: place, version: String(conf.version) });
  });
}

// Every entity the panel could show, for the phone to choose from.
function entities(code, cb) {
  if (!linked.codeValid(code)) return cb(expired());
  var c = linked.details();
  if (!c) return cb({ ok: false, error: notLinked() });
  allStates(function (error, list) {
    if (error) return cb({ ok: false, error: error });
    states(function (now) {
      if (!now.ok) return cb(now);
      var shown = now.entities.map(function (e) { return e.id; });
      var listed = {};
      var out = list.map(function (s) {
        listed[s.entity_id] = true;
        var v = view(s);
        return { id: v.id, group: v.group, name: v.name, shown: shown.indexOf(v.id) !== -1 };
      });
      // One chosen that Home Assistant does not list now, as while it starts, stays chosen until taken off.
      (c.chosen || []).forEach(function (id) { if (!listed[id]) out.push({ id: id, group: groupOf(id), name: id, shown: true }); });
      out.sort(function (x, y) { return x.name < y.name ? -1 : x.name > y.name ? 1 : 0; });
      cb({ ok: true, max: MAX_CHOSEN, entities: out });
    });
  });
}

function choose(body, cb) {
  if (!linked.codeValid(body.c)) return cb(expired());
  var c = linked.details();
  if (!c) return cb({ ok: false, error: notLinked() });
  var ids = (Array.isArray(body.ids) ? body.ids : []).filter(function (id) { return isEntity(id) && groupOf(id); });
  if (ids.length > MAX_CHOSEN) return cb({ ok: false, error: msg('srv.ha.tooMany', 'at most {n} on the TV', { n: MAX_CHOSEN }) });
  if (!linked.keep({ server: c.server, token: c.token, place: c.place, chosen: ids })) return cb({ ok: false, error: notSaved() });
  statesCache = null;
  cb({ ok: true, chosen: ids.length });
}

function forget(cb) {
  linked.forget();
  statesCache = null;
  cb({ ok: true, configured: false });
}

module.exports = {
  init: init,
  states: states,
  act: act,
  camera: camera,
  openDashboard: openDashboard,
  status: status,
  pair: linked.pair,
  link: link,
  entities: entities,
  choose: choose,
  forget: forget
};
