/*
 * What the pages AUROR's QR codes open on a phone share (the -phone.html
 * ones): the one-time code in their address, asking the TV with it, and the
 * form that links a service. Loaded after i18n.js, whose t() it calls.
 *
 * Strict ES5: the phone's browser can be an old one.
 */
var aurorPhone = (function () {
  var code = (location.search.match(/[?&]c=([0-9a-f]+)/) || [])[1] || '';

  /** @returns {any} */
  function $(id) { return document.getElementById(id); }

  // Under the form, or in the element given.
  function say(text, err, id) {
    var el = $(id || 'msg');
    el.textContent = text || '';
    el.className = 'msg' + (err ? ' err' : '');
  }

  function unreachable(id) {
    say(t('phonelink.unreachable', 'Could not reach the TV. Check this device is on the same network.'), true, id);
  }

  // The code no longer opens anything: the page says so in place of what it was.
  function expired(why) {
    document.body.innerHTML = '<main class="done"><div class="kick" translate="no">AUROR</div><h1></h1><p class="sub"></p></main>';
    document.querySelector('h1').textContent = t('phonelink.expired', 'This link has expired');
    document.querySelector('.sub').textContent = why || '';
  }

  /*
   * cb gets the TV's answer, or null when it could not be reached. The code
   * goes in the address, where the photos' routes read it, and in what is
   * sent, where those that link a service do; a photo is sent as it is.
   */
  function request(method, url, body, cb) {
    var xhr = new XMLHttpRequest(), photo = !!body && body instanceof Blob;
    xhr.open(method, url + (url.indexOf('?') === -1 ? '?' : '&') + 'c=' + code, true);
    if (body) xhr.setRequestHeader('Content-Type', photo ? 'image/jpeg' : 'application/json');
    xhr.onload = function () {
      var r = {};
      try { r = JSON.parse(xhr.responseText) || {}; } catch (e) {}
      if (r.expired) return expired(r.error);
      cb(r);
    };
    xhr.onerror = function () { cb(null); };
    if (body && !photo) body.c = code;
    xhr.send(!body ? null : photo ? body : JSON.stringify(body));
  }

  function value(id) { return $(id).value.trim(); }

  /*
   * The form that links a service. url takes the details; needed is each
   * field that cannot be empty with what to say when it is, as [id, text];
   * trying is said while they are tried; details() gives what is sent.
   * linked(r) runs once they are kept, #done taking #form's place without it;
   * refused(r) may answer for a refusal itself, by returning true.
   */
  function linkForm(o) {
    $('save').onclick = function () {
      for (var i = 0; i < o.needed.length; i++) {
        if (value(o.needed[i][0])) continue;
        $(o.needed[i][0]).focus();
        return say(o.needed[i][1], true);
      }
      $('save').disabled = true;
      say(o.trying);
      request('POST', o.url, o.details(), function (r) {
        $('save').disabled = false;
        if (!r) return unreachable();
        if (r.ok) {
          say('');
          if (o.linked) o.linked(r);
          if (!$('done')) return;
          $('form').hidden = true;
          $('done').hidden = false;
          return;
        }
        if (o.refused && o.refused(r)) return;
        say(r.error || t('phonelink.failed', 'That did not work. Try again.'), true);
      });
    };
  }

  // Whether the code is still good, before anything is typed: an expired one replaces the page.
  function check(url, cb) { request('POST', url, { check: true }, cb || function () {}); }

  return { code: code, $: $, say: say, unreachable: unreachable, request: request, value: value, linkForm: linkForm, check: check };
})();
