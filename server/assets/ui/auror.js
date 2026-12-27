// The Home tab's AUROR section: what Glasshouse Home's settings on the TV
// change, from a browser. The pages for photos and for linking Immich and Home Assistant are the
// phone's own, opened in a new tab with a code from the server.

// albums is null until Immich has given them; busy has the switches waiting for the TV, by name.
const aurorState = { net: null, sleep: null, ssh: null, gallery: null, albums: null, wake: null, wakeSent: false, busy: {} };
// What LG's own sleep timer takes.
const AUROR_SLEEP_STEPS = [0, 10, 30, 60, 90, 120];

async function aurorGet(path) {
  try { return await homeGet(path); } catch (e) { return null; }
}

async function loadAuror() {
  if (!q('auror-sec') || !homeStatus || !homeStatus.enabled) return;
  const [net, sleep, ssh, gallery, wake] = await Promise.all([
    aurorGet('/api/home/network'), aurorGet('/api/home/sleep'), aurorGet('/api/home/ssh'), aurorGet('/api/home/gallery'),
    aurorGet('/api/home/wake')
  ]);
  Object.assign(aurorState, { net, sleep, ssh, gallery, wake });
  renderAuror();
  // Apart, as Immich can be slow to answer or off.
  const im = homeCat && homeCat.immich;
  if (!im || !im.configured) return;
  const r = await aurorGet('/api/home/immich/albums');
  if (!r) return;
  aurorState.albums = r.albums;
  renderAuror();
}

/*
 * What the TV has, in a field to type in: only while the field still holds
 * what it was last given, so nothing typed is lost as the tab is drawn again.
 * saved: the TV took what was typed.
 */
function aurorField(id, value, saved) {
  const el = q(id);
  if (saved || el.value === (el.dataset.given || '')) el.value = value;
  el.dataset.given = value;
}

// A button that says so for a moment once what it saves is saved.
function aurorSaved(btn) {
  btn.textContent = t('auror.saved', 'Saved');
  setTimeout(() => { btn.textContent = t('auror.save', 'Save'); }, 1600);
}

// Home's Top Shelf shows a service's things unless told not to.
function aurorShelfOn(which) {
  const look = (homeLayout && homeLayout.look) || {};
  return !look.shelf || look.shelf[which] !== false;
}

function aurorOnOff(id, on, busy, disabled) {
  updateToggle(id, { cls: on ? 'good' : 'idle', label: busy ? t('auror.switching', 'Switching…') : on ? t('common.on', 'On') : t('common.off', 'Off'), on: on, disabled: !!busy || !!disabled });
}

function renderAuror() {
  const look = (homeLayout && homeLayout.look) || {};
  aurorField('auror-name', look.name || '');

  const net = aurorState.net;
  q('auror-net').textContent = !net ? '—'
    : net.kind === 'none' ? t('auror.netNone', 'No network')
    : (net.kind === 'wifi' ? 'Wi-Fi' + (net.ssid ? ' “' + net.ssid + '”' : '') : t('auror.netWired', 'Cable')) + ' · ' +
      (net.state === 'online' ? t('auror.netOnline', 'online') : t('auror.netLimited', 'connected, but no internet')) + (net.ip ? ' · ' + net.ip : '');

  const sleep = aurorState.sleep, left = sleep && sleep.minutes ? sleep.minutes : 0, set = sleep && sleep.set ? sleep.set : 0;
  q('auror-sleep-state').textContent = left
    ? t('auror.sleepLeft', 'The TV switches off in {n} min.', { n: left })
    : t('auror.sleepOff', 'Off. LG’s own sleep timer, as on the Control tab: it goes on while an app is in front.');
  const sel = q('auror-sleep');
  sel.innerHTML = AUROR_SLEEP_STEPS.map(m => '<option value="' + m + '">' +
    esc(m ? t('auror.minutes', '{n} min', { n: m }) : t('common.off', 'Off')) + '</option>').join('');
  sel.value = String(AUROR_SLEEP_STEPS.indexOf(set) === -1 ? 0 : set);

  const g = aurorState.gallery;
  const modes = { off: t('auror.photosOff', 'no photo, Glasshouse’s wallpapers'), one: t('auror.photosOne', 'one photo'), rotate: t('auror.photosRotate', 'all, in turn') };
  // While a photo is chosen, Glasshouse's own backgrounds on this tab are not what Home shows; a moving one covers the photo.
  q('auror-photos-state').textContent = g
    ? t('auror.photosState', '{n} of {max} photos on the TV · behind Home: {mode}', { n: g.count, max: g.max, mode: modes[g.mode] || g.mode }) +
      (g.hidden ? ' · ' + t('auror.photosHidden', 'covered by the moving background, which is on')
        : g.shown ? ' · ' + t('auror.photosOverWall', 'in place of the Background set further down this tab') : '')
    : '—';

  // Search's privacy note on the Home tab, for the search chosen in Home's settings (AUROR's or LG's).
  const lgSearch = !!(homeCat && homeCat.layout && homeCat.layout.look && homeCat.layout.look.searchFrom === 'lg');
  q('home-search-privacy').hidden = lgSearch;
  q('home-search-privacy-lg').hidden = !lgSearch;

  const im = (homeCat && homeCat.immich) || { configured: false };
  q('auror-immich-state').textContent = im.configured
    ? t('auror.immichLinked', 'Linked to {server}', { server: im.server }) + (im.user ? ' · ' + im.user : '')
    : t('auror.immichNone', 'Not linked. Link opens the page that takes the server’s address and an API key.');
  updateToggle('auror-immich', { cls: im.configured ? 'good' : 'idle', label: im.configured ? t('auror.unlink', 'Unlink') : t('auror.link', 'Link') });
  q('auror-saver-row').hidden = !im.configured;
  q('auror-memories-row').hidden = !im.configured;
  if (im.configured) {
    const album = q('auror-saver-album'), albums = aurorState.albums || [], chosen = im.saverAlbum || '';
    // The album chosen stays shown while the list is not in, or no longer has it.
    const other = !chosen || albums.some(a => a.id === chosen) ? [] : [{ id: chosen, name: aurorState.albums ? t('auror.albumGone', 'An album no longer in Immich') : '…' }];
    album.innerHTML = '<option value="">' + esc(t('auror.library', 'Whole library, at random')) + '</option>' +
      other.concat(albums).map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('');
    album.value = chosen;
    aurorOnOff('auror-memories', aurorShelfOn('immich'));
  }

  const ha = (homeCat && homeCat.ha) || { configured: false };
  q('auror-ha-state').textContent = ha.configured
    ? t('auror.immichLinked', 'Linked to {server}', { server: ha.server }) + (ha.place ? ' · ' + ha.place : '')
    : t('auror.haNone', 'Not linked. Link opens the page that takes the address and a long-lived access token.');
  updateToggle('auror-ha', { cls: ha.configured ? 'good' : 'idle', label: ha.configured ? t('auror.unlink', 'Unlink') : t('auror.link', 'Link') });
  q('auror-ha-choose-row').hidden = !ha.configured;
  q('auror-ha-shelf-row').hidden = !ha.configured;
  if (ha.configured) {
    q('auror-ha-chosen').textContent = ha.chosen === null || ha.chosen === undefined
      ? t('auror.haFirstPick', 'A first pick: the heating, lights, covers, scenes, cameras and a few sensors. Choose opens the page with all of them.')
      : t('auror.haChosen', '{n} entities chosen. Choose opens the page with all of them.', { n: ha.chosen });
    aurorOnOff('auror-ha-shelf', aurorShelfOn('ha'));
  }

  const ssh = aurorState.ssh;
  q('auror-ssh-state').textContent = !ssh ? '—'
    : (ssh.running ? t('auror.sshListening', 'Listening on port 22') : t('auror.sshStopped', 'Not running')) +
      (ssh.passwordNow ? ' · ' + t('auror.sshPassword', 'the root password lets in: add a key in the Server tab to switch it off')
        // A caller who may not switch is sent no password fields, so keys alone would wrongly read as keys only.
        : ssh.keys && ssh.writable !== false ? ' · ' + t('auror.sshKeys', 'keys only') : '') +
      (aurorState.net && aurorState.net.ip ? ' · root@' + aurorState.net.ip : '') +
      (ssh.needsToken ? ' · ' + t('auror.sshNeedsToken', 'switching it from here needs a token in config.json')
        : ssh.writable === false ? ' · ' + t('common.controlsOff', 'Controls are disabled in config.json.') : '');
  aurorOnOff('auror-ssh', !!(ssh && ssh.enabled), aurorState.busy.ssh, !!(ssh && ssh.writable === false));

  // AUROR's own automatic installs, which the Server tab's daily check does not switch.
  const up = (homeCat && homeCat.update) || null;
  q('auror-update-state').textContent = !up ? '—' : [
    up.auto ? t('auror.autoUpdateOn', 'AUROR’s releases go in on their own, with the TV off or between 03:00 and 05:00. Check for updates daily, in the Server tab, only looks for them.')
      : t('auror.autoUpdateOff', 'Off: a release goes in only with Install in the Server tab, or Update now in Home’s settings on the TV.'),
    up.skipped ? t('auror.autoUpdateSkipped', 'v{version} was rolled back, so it goes in again only by hand; a newer one goes in on its own.', { version: up.skipped }) : '',
    up.error ? t('auror.autoUpdateFailed', 'The last try did not go in: {error}', { error: up.error }) : ''
  ].filter(Boolean).join(' ');
  aurorOnOff('auror-update', !!(up && up.auto), aurorState.busy.update, !up);

  const wake = aurorState.wake;
  q('auror-wake-state').textContent = wake && wake.configured
    ? t('auror.wakeSet', 'Opening Steam Link on Glasshouse Home first wakes {mac}. The computer needs Wake-on-LAN on, and a cable to the network.', { mac: wake.mac })
    : t('auror.wakeNone', 'None set. With the computer on, Find takes its MAC from its address; or type the MAC. Opening Steam Link then wakes it first.');
  aurorField('auror-wake-ip', (wake && wake.ip) || '');
  aurorField('auror-wake-mac', (wake && wake.mac) || '');
  const send = q('auror-wake-send');
  send.textContent = aurorState.wakeSent ? t('auror.wakeSent', 'Sent') : t('auror.wakeSend', 'Wake now');
  send.disabled = !(wake && wake.configured) || !!aurorState.busy.wake;
}

// What a switch sends, shown as under way until the TV has answered, and once at a time.
async function aurorBusy(which, send) {
  if (aurorState.busy[which]) return;
  aurorState.busy[which] = true;
  renderAuror();
  try { await send(); } catch (e) { showErr(e.message); }
  aurorState.busy[which] = false;
  renderAuror();
}

async function aurorAutoUpdate() {
  const up = homeCat && homeCat.update;
  if (!up) return;
  await aurorBusy('update', async () => {
    const r = await homePost('/api/home/autoupdate', { auto: !up.auto });
    if (r.update) homeCat.update = r.update;
  });
}

// The computer's MAC and address, kept by the TV: both fields then show them as it wrote them.
async function aurorKeepWake(mac, ip) {
  const wake = aurorState.wake = await homePost('/api/home/wake', { mac, ip });
  aurorField('auror-wake-mac', wake.mac || '', true);
  aurorField('auror-wake-ip', wake.ip || '', true);
  renderAuror();
}

async function aurorSaveWake() {
  try {
    await aurorKeepWake(q('auror-wake-mac').value.trim(), q('auror-wake-ip').value.trim());
    aurorSaved(q('auror-wake-save'));
  } catch (e) { showErr(e.message); }
}

// The MAC from the TV's ARP table, while the computer is on; kept with the address.
async function aurorFindWake() {
  const btn = q('auror-wake-find');
  btn.disabled = true;
  try {
    const found = await homePost('/api/home/wake/find', { ip: q('auror-wake-ip').value.trim() });
    await aurorKeepWake(found.mac, found.ip);
  } catch (e) { showErr(e.message); }
  btn.disabled = false;
}

async function aurorSendWake() {
  await aurorBusy('wake', async () => {
    await homePost('/api/home/wake/send', {});
    aurorState.wakeSent = true;
    setTimeout(() => { aurorState.wakeSent = false; renderAuror(); }, 1600);
  });
}

async function aurorSaveName() {
  try {
    homeLayout = (await homePost('/api/home/look', { name: q('auror-name').value })).layout;
    aurorField('auror-name', homeLayout.look.name || '', true);
    aurorSaved(q('auror-name-save'));
  } catch (e) { showErr(e.message); }
}

async function aurorSetSleep(value) {
  try { aurorState.sleep = await homePost('/api/home/sleep', { minutes: +value }); } catch (e) { showErr(e.message); }
  renderAuror();
}

// The window opens at the click, so a popup blocker lets it through; its page comes once the code is in.
async function aurorOpenPage(path) {
  const w = window.open('', '_blank');
  try {
    const r = await homePost(path, {});
    if (w) w.location = r.url; else location.href = r.url;
  } catch (e) {
    if (w) w.close();
    showErr(e.message);
  }
}

function aurorOpenPhotos() { aurorOpenPage('/api/home/gallery/pair'); }

async function aurorImmich() {
  const im = homeCat && homeCat.immich;
  if (!im || !im.configured) return aurorOpenPage('/api/home/immich/pair');
  if (!confirm(t('auror.unlinkConfirm', 'Unlink Immich? The key is removed from the TV, and the Immich tile from the row.'))) return;
  try {
    await homePost('/api/home/immich/forget', {});
    aurorState.albums = null;
    loadHome();
  } catch (e) { showErr(e.message); }
}

async function aurorSaverAlbum(id) {
  try { homeCat.immich = await homePost('/api/home/immich/saver', { album: id || null }); } catch (e) { showErr(e.message); }
  renderAuror();
}

// The Top Shelf's switches: immich for its memories, ha for Home Assistant's readings.
async function aurorShelf(which) {
  try { homeLayout = (await homePost('/api/home/look', { shelf: { [which]: !aurorShelfOn(which) } })).layout; } catch (e) { showErr(e.message); }
  renderAuror();
}

async function aurorHa() {
  const ha = homeCat && homeCat.ha;
  if (!ha || !ha.configured) return aurorOpenPage('/api/home/ha/pair');
  if (!confirm(t('auror.haUnlinkConfirm', 'Unlink Home Assistant? The token is removed from the TV, and the Home Assistant tile from the row.'))) return;
  try {
    await homePost('/api/home/ha/forget', {});
    loadHome();
  } catch (e) { showErr(e.message); }
}

async function aurorSsh() {
  const ssh = aurorState.ssh;
  if (!ssh || ssh.writable === false) return;
  await aurorBusy('ssh', async () => { aurorState.ssh = await homePost('/api/home/ssh', { on: !ssh.enabled }); });
}
