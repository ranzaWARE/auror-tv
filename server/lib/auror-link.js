/*
 * lib/auror-link.js - what each service linked from a phone on AUROR's
 * Glasshouse Home has: the one-time code in the TV's QR code, which stands in
 * for the token on the phone's page (lib/routes-auror), and the details it
 * sends, kept in a file only root reads.
 *
 * Strict ES5: runs on Node 0.10 / 0.12.
 */
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var util = require('./util');
var msg = require('./say').msg;

/**
 * @param {Object} opts
 * @param {string} opts.page the phone's page, as '/immich'
 * @param {number} opts.codeMs how long a code is good for after it was last shown or used
 * @param {string} [opts.file] the details' file, in the server's folder
 * @param {function(any): any} [opts.read] the details from what the file holds, or null when it is not whole
 */
function create(opts) {
  var stateDir = '';
  var nowMs = Date.now;
  // undefined until read, then the details or null.
  var kept;
  var code = null, goodUntil = 0;

  // dir is the server's folder, unless it is where it is on the TV.
  function init(dir, now) {
    stateDir = dir || '/var/lib/tvweb';
    nowMs = now || Date.now;
    kept = undefined;
    code = null;
  }

  function file() { return path.join(stateDir, String(opts.file)); }

  // The details, or null when nothing is linked. The same object until they change.
  function details() {
    if (kept === undefined) {
      var raw = null;
      try { raw = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) {}
      kept = (raw && typeof raw === 'object' && opts.read && opts.read(raw)) || null;
    }
    return kept;
  }

  // False when they could not be saved: those before stay.
  function keep(next) {
    try { util.writeJsonAtomic(file(), next, 384); } catch (e) {
      console.error('auror: could not save ' + opts.file + ': ' + e.message);
      return false;
    }
    kept = undefined;
    return true;
  }

  function forget() {
    util.unlinkQuiet(file());
    kept = undefined;
  }

  function live() { return code !== null && nowMs() <= goodUntil; }

  /*
   * The page's address with its code, for the QR code. origin is where a
   * phone reaches this server. The code shown is kept while it is good, so
   * the QR code stays put as the settings ask again.
   */
  function pair(origin) {
    if (!origin) return { ok: false, error: msg('srv.home.jfNoNetwork', 'the TV has no address a phone can reach') };
    if (!live()) code = crypto.randomBytes(8).toString('hex');
    goodUntil = nowMs() + opts.codeMs;
    return { ok: true, url: origin + opts.page + '?c=' + code };
  }

  // A code in use on the phone stays good for as long again.
  function codeValid(given) {
    if (!live() || given !== code) return false;
    goodUntil = nowMs() + opts.codeMs;
    return true;
  }

  // Linked: the code is spent.
  function codeUsed() { code = null; }

  return { init: init, details: details, keep: keep, forget: forget, pair: pair, codeValid: codeValid, codeUsed: codeUsed };
}

module.exports = { create: create };
