/*
 * lib/auror-request.js - requests to the owner's own servers for AUROR's
 * Glasshouse Home (Immich, Jellyfin, Home Assistant), and their pictures and
 * videos passed on to the TV's page.
 *
 * Strict ES5: runs on Node 0.10 / 0.12.
 */
var fs = require('fs');
var path = require('path');
var http = require('http');
var https = require('https');
var parseUrl = require('url').parse;
var util = require('./util');

var REQUEST_MS = 8000;
var MAX_JSON = 16 * 1024 * 1024;

/*
 * webOS 4's Node 0.12 predates Let's Encrypt's root: a request that fails the
 * certificate check is tried once more with these, as lib/home-search-jellyfin
 * does, and the hosts that needed them have them from the start after that.
 */
var CA_FILE = path.join(__dirname, 'ca-roots.pem');
var CERT_RE = /CERT|SELF_SIGNED|UNABLE_TO_(?:VERIFY|GET)|ALTNAME|certificate/i;
var bundledCa = null;
var needsBundledCa = {};

function certRefused(err) { return CERT_RE.test(String((err && err.code) || '') + ' ' + String((err && err.message) || '')); }

function bundledRoots() {
  if (bundledCa === null) {
    try { bundledCa = fs.readFileSync(CA_FILE, 'utf8'); } catch (e) { bundledCa = ''; }
  }
  return bundledCa;
}

/**
 * A GET of an address, or with opts.body a POST of it as JSON.
 * cb(err, status, body, headers): body is the parsed JSON, null when it is
 * none, or with opts.raw the response itself, still to be read.
 * @param {string} address
 * @param {{headers?: Object, body?: any, raw?: boolean, ms?: number}} opts ms is the wait for the answer
 * @param {function(any, number=, any=, any=): void} cb
 */
function request(address, opts, cb) {
  var host = '';
  try { host = parseUrl(address).host || ''; } catch (e) { return cb(e); }
  if (needsBundledCa[host] || !/^https:/i.test(address)) return sendOnce(address, opts, needsBundledCa[host], cb);
  sendOnce(address, opts, false, function (err, status, body, headers) {
    if (!err || !certRefused(err) || !bundledRoots()) return cb(err, status, body, headers);
    sendOnce(address, opts, true, function (err2, status2, body2, headers2) {
      if (!err2) needsBundledCa[host] = true;
      cb(err2, status2, body2, headers2);
    });
  });
}

function sendOnce(address, opts, withCa, cb) {
  var u = parseUrl(address), secure = u.protocol === 'https:';
  var payload = opts.body ? util.toBuffer(JSON.stringify(opts.body)) : null;
  var headers = { 'Accept': opts.raw ? '*/*' : 'application/json' };
  for (var name in opts.headers || {}) if (opts.headers[name]) headers[name] = opts.headers[name];
  if (payload) {
    headers['Content-Type'] = 'application/json';
    headers['Content-Length'] = payload.length;
  }
  /** @type {any} */
  var how = { hostname: u.hostname, port: u.port || (secure ? 443 : 80), path: u.path, method: payload ? 'POST' : 'GET', headers: headers };
  if (secure && util.tlsCurves) how.ecdhCurve = util.tlsCurves;
  if (secure && withCa) how.ca = [bundledRoots()];
  var done = false, req = null;
  function finish(err, status, body, head) { if (!done) { done = true; cb(err, status, body, head); } }
  // Node throws for a port or a path it cannot send, which would end the server.
  try {
    req = (secure ? https : http).request(how, answered);
  } catch (e) {
    return finish(e);
  }
  function answered(res) {
    if (opts.raw) return finish(null, res.statusCode, res, res.headers);
    var chunks = [], size = 0;
    res.on('data', function (d) {
      size += d.length;
      if (size > MAX_JSON) { req.abort(); return finish(new Error('reply too large')); }
      chunks.push(d);
    });
    res.on('end', function () {
      var body = null;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) {}
      finish(null, res.statusCode, body, res.headers);
    });
    // From Node 13 a reply cut short ends in this, and no 'end'.
    res.on('aborted', function () { finish(new Error('the reply was cut short')); });
  }
  // A video or a camera is read for as long as it is watched: only the wait for its start is timed.
  req.setTimeout(opts.ms || REQUEST_MS, function () { if (!done) { req.abort(); finish(new Error('timed out')); } });
  req.on('error', function (e) { finish(e); });
  req.end(payload || undefined);
}

/*
 * A server's address as typed or pasted, made a base URL: http:// assumed, no
 * trailing slash, and without the page of its web app that appPages matches.
 * null for what is no address.
 */
function serverAddress(typed, appPages) {
  var s = String(typed || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').replace(appPages, '');
  if (!s || /^https?:$/i.test(s)) return null;
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  var u = null;
  // Newer versions of Node throw for some addresses rather than give no host.
  try { u = parseUrl(s); } catch (e) {}
  return u && u.hostname && !(+(u.port || 0) > 65535) ? s : null;
}

// ------------------------------------------------------------- to the TV's page

function refuse(res, code) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end('{"ok":false}');
}

/*
 * A reply to res, as it comes. Dropped when the page stops reading, as a video
 * left halfway, and cut off when the server is: from Node 13 a reply cut short
 * does not end, and the page would wait for the rest.
 */
function passOn(res, status, headers, upstream) {
  res.writeHead(status, headers);
  upstream.pipe(res);
  upstream.on('aborted', function () { if (res.destroy) res.destroy(); else res.end(); });
  res.on('close', function () { upstream.destroy(); });
}

/*
 * What request answered with raw, to res as a picture. A type that is not a
 * picture's (or one of the types wanted) is never passed on: the reply would
 * be a page of the TV's own address.
 */
function passPicture(res, err, status, upstream, cache, wanted) {
  if (err || status !== 200) {
    if (upstream) upstream.resume();
    return refuse(res, 502);
  }
  var type = String(upstream.headers['content-type'] || '');
  passOn(res, 200, { 'Content-Type': (wanted || /^image\//i).test(type) ? type : 'image/jpeg',
    'Cache-Control': cache || 'private, max-age=86400' }, upstream);
}

module.exports = {
  request: request,
  certRefused: certRefused,
  serverAddress: serverAddress,
  refuse: refuse,
  passOn: passOn,
  passPicture: passPicture
};
