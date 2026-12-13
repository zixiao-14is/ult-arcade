// Updates for the Android app. (The website, and the website installed as an app on a computer or phone, update by
// themselves: see sw.js. This file does nothing there.)
//
// When the app starts, and when it comes back on screen (at most once an hour), it asks GitHub for the newest
// release. If that's newer than this app, a window offers the update: UPDATE downloads the new ULT-Arcade.apk inside
// the app (MainActivity.java does that, with a progress bar here) and opens Android's installer, where the player
// taps Install. Android never lets an app installed from a file update itself without that one tap; the first time,
// it also asks to allow installing apps from ULT Arcade. Progress is kept: the update installs over the app.
// LATER hides it until the app is opened again. It never shows during a game, only on the arcade.
(function (root) {
  const NATIVE = root.AndroidUpdate;   // only in the Android app (MainActivity.java)
  if (!NATIVE) { root.Updater = { start() {} }; return; }
  const RELEASES = 'https://api.github.com/repos/zixiao-14is/ult-arcade/releases/latest';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const parts = v => String(v || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  function newer(a, b) {   // is version a newer than version b?
    const x = parts(a), y = parts(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }
  const mine = () => { try { return NATIVE.version(); } catch { return '0'; } };
  let checkedAt = 0, offer = null, box = null, later = false, busy = false, ready = false;

  async function check(force) {
    if ((!force && Date.now() - checkedAt < 3600e3) || busy) return;
    checkedAt = Date.now();
    try {
      const r = await fetch(RELEASES, { headers: { accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!r.ok) return;
      const rel = await r.json(), apk = (rel.assets || []).find(a => /\.apk$/i.test(a.name));
      if (!apk || rel.draft || rel.prerelease || !newer(rel.tag_name, mine())) return;
      offer = { version: String(rel.tag_name).replace(/^v/i, ''), url: apk.browser_download_url, mb: (apk.size / 1048576).toFixed(1) };
      showWhenFree();
    } catch {}
  }
  // only on the arcade: not over a game, the account window or the ban screen
  function showWhenFree() {
    if (!offer || later || box) return;
    const inGame = root.Visitor && root.Visitor.inGame();
    if (inGame || document.querySelector('.ult-acc, .ult-ban')) { setTimeout(showWhenFree, 3000); return; }
    show();
  }

  function keys(e) {   // while it's open, keys belong to it; Esc is LATER
    if (!box) return;
    e.stopPropagation();
    if (e.key === 'Escape' && !busy) { e.preventDefault(); close(true); }
  }
  function close(asLater) {
    if (asLater) later = true;
    if (box) { box.remove(); box = null; }
    removeEventListener('keydown', keys, true);
  }
  function show() {
    box = document.createElement('div');
    box.className = 'ult-acc ult-upd';   // the account window's look (account.js)
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'update');
    box.innerHTML = `<div class="box">
      <h2>UPDATE AVAILABLE</h2>
      <p class="sub" style="font-size:13px">ULT Arcade ${esc(offer.version)} is out (you have ${esc(mine())}). It downloads here (${esc(offer.mb)} MB), then tap <b>Install</b>. Your progress stays.</p>
      <div class="upd-bar" style="height:10px;border:2px solid #2e2e58;background:#0b0b1a;display:none"><div style="height:100%;width:0;background:#7fd7ff"></div></div>
      <div class="err" role="alert"></div>
      <button class="go" type="button" data-go>UPDATE</button>
      <button class="plain" type="button" data-later>LATER</button>
    </div>`;
    document.body.appendChild(box);
    addEventListener('keydown', keys, true);
    // one button: UPDATE (or TRY AGAIN) downloads; once downloaded it's INSTALL, which opens the installer again
    box.querySelector('[data-go]').addEventListener('click', () => {
      if (ready) { try { NATIVE.openInstaller(); } catch {} } else start();
    });
    box.querySelector('[data-later]').addEventListener('click', () => close(true));
    box.querySelector('[data-go]').focus();
  }
  function start() {
    if (busy) return;
    busy = true;
    const go = box.querySelector('[data-go]');
    go.disabled = true; go.textContent = 'DOWNLOADING… 0%';
    box.querySelector('.upd-bar').style.display = 'block';
    box.querySelector('.err').textContent = '';
    try { NATIVE.install(offer.url); } catch { done({ state: 'error', message: 'Could not start the download.' }); }
  }
  // MainActivity.java reports how the download goes
  function done(d) {
    if (!box) return;
    const go = box.querySelector('[data-go]');
    if (d.state === 'progress') {
      go.textContent = `DOWNLOADING… ${d.pct}%`;
      box.querySelector('.upd-bar > div').style.width = d.pct + '%';
    } else if (d.state === 'ready') {
      busy = false;
      box.querySelector('.upd-bar > div').style.width = '100%';
      ready = true;
      go.disabled = false; go.textContent = 'INSTALL';   // if the installer was closed, this opens it again
      box.querySelector('.err').style.color = '#9fe89f';
      box.querySelector('.err').textContent = 'Downloaded. Tap Install on the next screen.';
    } else if (d.state === 'error') {
      busy = false;
      go.disabled = false; go.textContent = 'TRY AGAIN';
      box.querySelector('.err').textContent = d.message || 'The download failed. Check the connection and try again.';
    }
  }
  addEventListener('ult-update', e => done(e.detail || {}));

  function start0() {
    check();
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  }
  root.Updater = { start: start0, check, newer };
})(window);
