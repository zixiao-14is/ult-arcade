// Accounts on ULT Arcade: the sign-up / log-in window, the account window, and the ban screen.
//
// Every browser starts as a guest (visitor.js makes its ULT ID when it's first needed). Until it's logged in, this
// window opens once per visit with three choices: SIGN UP (pick a username and password), LOG IN (an account made
// before, maybe on another device, or the admin) or CONTINUE AS GUEST (keep playing as the ULT ID). Signing up turns
// the ULT ID itself into the account, so nothing is lost: the username just shows where the ULT ID did. Logging in on
// a device brings the account's best scores there too (the best of both are kept). Logged in, it never opens by
// itself. The account button in the top-right corner of the arcade opens it any time: LOG IN / SIGN UP for a guest,
// the username (or ADMIN) once logged in, with LOG OUT inside.
//
// Usernames: see ult-shared.js (no spaces, no bad words). The browser is asked to save the username and password
// (its password manager), and this device stays signed in until LOG OUT.
//
// If the server says this player is banned, a screen covers everything that can't be closed: it says whether the ban
// is temporary (and when it ends) or permanent, and the reason.
(function (root) {
  const V = root.Visitor, U = root.UltShared;
  const get = k => { try { const v = localStorage.getItem(k); return v == null ? undefined : JSON.parse(v); } catch { return undefined; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const ss = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };
  const id6 = id => 'ULT #' + String(id).padStart(6, '0');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let opts = {}, box = null, banEl = null, banned = null, banTimer = 0, loadedAt = performance.now();

  const css = document.createElement('style');
  css.textContent = `
    .ult-acc{position:fixed;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;background:rgba(5,5,15,.78);
      padding:16px;box-sizing:border-box;overflow:auto}
    .ult-acc .box{width:min(400px,100%);box-sizing:border-box;padding:18px 20px 16px;background:#16162c;border:2px solid #2e2e58;
      box-shadow:0 0 0 2px #0b0b1a;font:14px/1.45 Consolas,Menlo,monospace;color:#e6e6e6;margin:auto}
    .ult-acc h2{margin:0 0 4px;font-size:18px;letter-spacing:3px;color:#7fd7ff}
    .ult-acc .sub{margin:0 0 14px;color:#8a8aaa;font-size:12px}
    .ult-acc .tabs{display:flex;margin:0 0 12px}
    .ult-acc .tabs button{flex:1;font:bold 13px Consolas,Menlo,monospace;letter-spacing:1px;padding:8px;cursor:pointer;
      background:#0b0b1a;color:#8a8aaa;border:2px solid #2e2e58}
    .ult-acc .tabs button+button{border-left:0}
    .ult-acc .tabs button.on{background:#7fd7ff;color:#0b0b1a;border-color:#7fd7ff}
    .ult-acc label{display:block;color:#8a8aaa;margin:10px 0 4px;font-size:12px}
    .ult-acc input{width:100%;box-sizing:border-box;padding:9px;background:#0b0b1a;color:#e6e6e6;border:2px solid #2e2e58;
      font:16px Consolas,Menlo,monospace;-webkit-user-select:text;user-select:text}
    .ult-acc input:focus{outline:none;border-color:#7fd7ff}
    .ult-acc .hint{min-height:1.3em;font-size:12px;margin-top:4px;color:#8a8aaa}
    .ult-acc .hint.bad{color:#ff7b7b} .ult-acc .hint.ok{color:#9fe89f}
    .ult-acc .err{min-height:1.3em;color:#ff7b7b;margin-top:10px;font-size:13px}
    .ult-acc button.go{display:block;width:100%;margin-top:12px;padding:10px;font:bold 14px Consolas,Menlo,monospace;letter-spacing:2px;
      background:#7fd7ff;color:#0b0b1a;border:2px solid #7fd7ff;cursor:pointer}
    .ult-acc button.go:disabled{opacity:.5;cursor:default}
    .ult-acc button.plain{display:block;width:100%;margin-top:10px;padding:9px;font:bold 13px Consolas,Menlo,monospace;letter-spacing:1px;
      background:#0b0b1a;color:#e6e6e6;border:2px solid #2e2e58;cursor:pointer}
    .ult-acc button:focus-visible{outline:2px solid #ffd76a;outline-offset:1px}
    .ult-acc .who{font-size:20px;color:#ffd76a;margin:6px 0 2px;word-break:break-all}
    .ult-me{position:fixed;z-index:20;right:calc(6px + env(safe-area-inset-right));top:calc(6px + env(safe-area-inset-top));
      height:34px;max-width:min(46vw,220px);padding:0 11px;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
      font:bold 12px/30px Consolas,Menlo,monospace;letter-spacing:1px;color:#e6e6e6;background:rgba(0,0,0,.5);
      border:2px solid rgba(255,255,255,.35);cursor:pointer;touch-action:manipulation}
    .ult-me:hover,.ult-me:focus-visible{border-color:#7fd7ff;outline:none}
    .ult-me.guest{color:#0b0b1a;background:#7fd7ff;border-color:#7fd7ff}
    .ult-me.admin{color:#ffd76a}
    .ult-ban{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:#0b0b1a;padding:16px;
      box-sizing:border-box;font:15px/1.5 Consolas,Menlo,monospace;color:#e6e6e6;text-align:center}
    .ult-ban h1{margin:0 0 10px;font-size:34px;letter-spacing:6px;color:#ff7b7b}
    .ult-ban .kind{font-size:18px;color:#ffd76a;margin:0 0 8px}
    .ult-ban p{margin:6px 0;color:#b0b0c8}
    .ult-ban .small{font-size:12px;color:#7a7a9a;margin-top:18px}`;
  document.head.appendChild(css);

  // ---------- the window ----------
  function close() {
    if (!box) return;
    box.remove(); box = null;
    removeEventListener('keydown', keys, true);
  }
  // while it's open, keys belong to it: the arcade behind doesn't move or open games; Esc closes it (as a guest)
  function keys(e) {
    if (!box) return;
    e.stopPropagation();
    if (e.key === 'Escape' && !banned) { e.preventDefault(); guest(); }
  }
  // playing as a guest is when a new device's ULT ID is made
  function guest() { ss.set('ult:asked', '1'); close(); if (!V.isAdmin()) V.ensure(); }

  // ---------- the account button, top right of the arcade ----------
  let btn = null;
  function button() {
    if (!V.online) return;
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ult-me';
      btn.addEventListener('click', () => { btn.blur(); if (!banned) openWindow(); });
      // Enter or Space on the button is for the button, not for the arcade's card picker behind it
      btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
      document.body.appendChild(btn);
    }
    const me = V.me() || {}, admin = V.isAdmin();
    btn.textContent = admin ? 'ADMIN' : me.name ? me.name : 'LOG IN / SIGN UP';
    btn.className = 'ult-me' + (admin ? ' admin' : me.name ? '' : ' guest');
    btn.title = admin || me.name ? 'your account' : 'log in or make an account';
    btn.setAttribute('aria-label', btn.title);
    btn.style.display = V.inGame() || banned ? 'none' : '';   // only on the arcade, never over a game
  }

  function openWindow(tab) {
    close();
    const me = V.me() || {};
    box = document.createElement('div');
    box.className = 'ult-acc';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'account');
    document.body.appendChild(box);
    addEventListener('keydown', keys, true);
    if (V.isAdmin()) return adminWindow();
    if (me.name) return signedIn(me);
    const who = me.id ? id6(me.id) : 'a guest', yours = me.id ? `Your ${id6(me.id)} scores` : 'Your scores on this device';
    box.innerHTML = `<div class="box">
      <h2>ULT ARCADE</h2>
      <p class="sub">You're playing as <b>${who}</b>. Make an account to keep a name and take your scores to other devices.</p>
      <div class="tabs"><button type="button" data-tab="up">SIGN UP</button><button type="button" data-tab="in">LOG IN</button></div>
      <form data-form="up" autocomplete="on">
        <label for="ult-up-name">Username</label>
        <input id="ult-up-name" name="username" autocomplete="username" maxlength="16" autocapitalize="off" spellcheck="false" required>
        <div class="hint" id="ult-up-hint">3–16 letters, numbers or _ · no spaces</div>
        <label for="ult-up-pass">Password</label>
        <input id="ult-up-pass" name="password" type="password" autocomplete="new-password" minlength="6" maxlength="72" required>
        <label for="ult-up-pass2">Password again</label>
        <input id="ult-up-pass2" type="password" autocomplete="new-password" maxlength="72" required>
        <div class="err" role="alert"></div>
        <button class="go" type="submit">SIGN UP</button>
        <p class="sub" style="margin:8px 0 0">${yours} stay: your username takes the ID's place.</p>
      </form>
      <form data-form="in" autocomplete="on" hidden>
        <label for="ult-in-name">Username</label>
        <input id="ult-in-name" name="username" autocomplete="username" maxlength="40" autocapitalize="off" spellcheck="false" required>
        <label for="ult-in-pass">Password</label>
        <input id="ult-in-pass" name="password" type="password" autocomplete="current-password" maxlength="200" required>
        <div class="err" role="alert"></div>
        <button class="go" type="submit">LOG IN</button>
      </form>
      <button class="plain" type="button" data-guest>CONTINUE AS GUEST${me.id ? ` (${id6(me.id)})` : ''}</button>
    </div>`;
    const q = s => box.querySelector(s);
    function show(t) {
      for (const b of box.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === t);
      q('[data-form="up"]').hidden = t !== 'up'; q('[data-form="in"]').hidden = t !== 'in';
      q(t === 'up' ? '#ult-up-name' : '#ult-in-name').focus();
    }
    for (const b of box.querySelectorAll('[data-tab]')) b.addEventListener('click', () => show(b.dataset.tab));
    q('[data-guest]').addEventListener('click', guest);
    // the username is checked as it's typed, with the same rules the server uses
    const nameIn = q('#ult-up-name'), hint = q('#ult-up-hint');
    nameIn.addEventListener('input', () => {
      if (/\s/.test(nameIn.value)) nameIn.value = nameIn.value.replace(/\s+/g, '');   // spaces never go in
      const why = nameIn.value ? U.checkName(nameIn.value) : null;
      hint.className = 'hint' + (why ? ' bad' : nameIn.value ? ' ok' : '');
      hint.textContent = why || (nameIn.value ? 'Looks good.' : '3–16 letters, numbers or _ · no spaces');
    });
    q('[data-form="up"]').addEventListener('submit', e => { e.preventDefault(); signUp(e.target); });
    q('[data-form="in"]').addEventListener('submit', e => { e.preventDefault(); logIn(e.target); });
    show(tab || 'up');
  }

  function signedIn(me) {
    box.innerHTML = `<div class="box">
      <h2>YOUR ACCOUNT</h2>
      <p class="sub" style="margin:0">Signed in as</p>
      <div class="who">${esc(me.name)}</div>
      <p class="sub">${id6(me.id)} · your scores are saved to this account.</p>
      <button class="plain" type="button" data-out>LOG OUT</button>
      <button class="go" type="button" data-close>CLOSE</button>
    </div>`;
    box.querySelector('[data-close]').addEventListener('click', close);
    box.querySelector('[data-out]').addEventListener('click', logOut);
    box.querySelector('[data-close]').focus();
  }

  const busy = (form, on) => { const b = form.querySelector('button.go'); b.disabled = on; };
  const error = (form, t) => { form.querySelector('.err').textContent = t || ''; };

  // ask the browser's password manager to keep the username and password (Chrome and Edge show their save prompt)
  async function remember(name, pass) {
    try { if (root.PasswordCredential && navigator.credentials) await navigator.credentials.store(new PasswordCredential({ id: name, password: pass, name })); } catch {}
  }

  async function signUp(form) {
    const name = form.querySelector('#ult-up-name').value, pass = form.querySelector('#ult-up-pass').value;
    const why = U.checkName(name) || (pass.length < 6 ? 'The password needs at least 6 characters.' : '')
      || (pass !== form.querySelector('#ult-up-pass2').value ? "The two passwords aren't the same." : '');
    if (why) return error(form, why);
    error(form); busy(form, true);
    const me = await V.ensure();   // the ULT ID that becomes the account (made now on a new device)
    if (!me) { busy(form, false); return error(form, 'No connection to the server. Try again.'); }
    if (banned) return busy(form, false);
    const r = await V.post('/api/account', { do: 'register', token: me.token, name, pass });
    busy(form, false);
    if (r.status === 403 && r.data.ban) return showBan(r.data.ban);
    if (r.status !== 200) return error(form, r.data.error || 'Something went wrong. Try again.');
    await remember(name, pass);
    V.switchTo({ ...me, name: r.data.name });
    V.send(true);
    done(`Welcome, ${r.data.name}!`, 'Your ULT ID is now your account. Your scores came with it.');
  }

  async function logIn(form) {
    const name = form.querySelector('#ult-in-name').value.trim(), pass = form.querySelector('#ult-in-pass').value;
    if (!name || !pass) return error(form, 'Type your username and password.');
    error(form); busy(form, true);
    const r = await V.post('/api/account', { do: 'login', name, pass });
    busy(form, false);
    if (r.status === 403 && r.data.ban) return showBan(r.data.ban, r.data.name);
    if (r.status !== 200) return error(form, r.data.error || 'Something went wrong. Try again.');
    if (r.data.admin) return adminDone(name, pass, r.data);
    await remember(r.data.name, pass);
    const me = V.me();
    if (me && me.id && !me.name) set('ult:guest', me);   // this device's guest ID, to go back to after logging out
    // the account's best scores and this device's, merged, so nothing is lost either way
    V.restore(U.mergeStats(r.data.stats, V.collect()));
    V.switchTo({ id: r.data.id, token: r.data.token, name: r.data.name });
    V.send(true);
    done(`Hi again, ${r.data.name}!`, 'You are logged in. Your best scores from this device and your account are both kept.');
  }

  // the admin logged in: the admin cookie is set (on the website), so the admin page opens already logged in.
  // The Android app runs on its own address, which can't hold the website's cookie: there the page asks again.
  // This device then plays as the admin's own player number (d: id, token, name ADMIN, stats from the server), shows
  // ADMIN, and has its progress saved and synced like an account until LOG OUT. Its guest ID is put away meanwhile.
  async function adminDone(name, pass, d) {
    await remember(name, pass);
    const me = V.me();
    if (me && me.id && !me.name) set('ult:guest', me);
    if (d && d.token && d.id) {
      V.restore(U.mergeStats(d.stats, V.collect()));   // like an account: the best of both is kept
      V.switchTo({ id: d.id, token: d.token, name: d.name || 'ADMIN' });
    }
    V.setAdmin(true);
    V.send(true);
    adminWindow(true);
  }
  function adminWindow(justIn) {
    // in the app the admin page opens inside the app; ?back tells it where its BACK TO THE ARCADE link should go
    const url = root.Capacitor ? 'https://ult-arcade.vercel.app/admin?back=' + encodeURIComponent(location.origin) : '/admin';
    box.innerHTML = `<div class="box"><h2>ADMIN</h2>
      <p class="sub" style="font-size:13px">${justIn ? "You're logged in as the admin." : 'Signed in as the admin on this device.'}${root.Capacitor ? ' The admin page asks you to log in there too.' : ''}</p>
      <button class="go" type="button" data-admin>OPEN ADMIN PANEL</button>
      <button class="plain" type="button" data-out>LOG OUT</button>
      <button class="plain" type="button" data-close>BACK TO THE ARCADE</button></div>`;
    box.querySelector('[data-admin]').addEventListener('click', () => { if (root.Capacitor) root.open(url, '_system'); else location.href = url; });
    box.querySelector('[data-out]').addEventListener('click', logOut);
    box.querySelector('[data-close]').addEventListener('click', close);
    box.querySelector('[data-admin]').focus();
  }

  // Logging out never makes a new ULT ID: the device goes back to the guest ID it had before logging in, if any,
  // and otherwise has none until it needs one (a game, or CONTINUE AS GUEST).
  async function logOut() {
    if (V.isAdmin()) {   // then on as for an account: forget the admin's token, back to this device's guest ID
      V.setAdmin(false);
      if (!root.Capacitor) V.post('/api/admin/logout', {});   // and the admin page's cookie
    }
    const me = V.me();
    if (me && me.token) V.post('/api/account', { do: 'logout', token: me.token });
    const g = get('ult:guest');
    try { localStorage.removeItem('ult:guest'); } catch {}
    V.switchTo(g && g.token && g.id ? g : null);
    close();
    if (g && g.id) { const r = await V.visit(); if (r) showBan(r.ban || null); }   // that guest ID's own ban, if any
    else showBan(null);
  }

  function done(title, text) {
    box.innerHTML = `<div class="box"><h2>${esc(title)}</h2><p class="sub" style="font-size:13px">${esc(text)}</p>
      <button class="go" type="button" data-close>PLAY</button></div>`;
    box.querySelector('[data-close]').addEventListener('click', close);
    box.querySelector('[data-close]').focus();
  }

  // ---------- the ban screen ----------
  function left(ms) {
    const m = Math.max(1, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
    return [d && `${d} day${d > 1 ? 's' : ''}`, h && `${h} hour${h > 1 ? 's' : ''}`, !d && mm && `${mm} minute${mm > 1 ? 's' : ''}`].filter(Boolean).join(' ');
  }
  function showBan(ban, name) {
    clearInterval(banTimer);
    if (!ban) {   // not banned (any more)
      if (banned) { banned = null; if (banEl) { banEl.remove(); banEl = null; } }
      return;
    }
    const first = !banned;
    banned = ban;
    close();
    if (first && opts.onBan) opts.onBan();   // close any game that's open
    if (!banEl) { banEl = document.createElement('div'); banEl.className = 'ult-ban'; banEl.setAttribute('role', 'alert'); document.body.appendChild(banEl); }
    const me = V.me(), who = name || (me && (me.name || (me.id && id6(me.id)))) || '';
    function draw() {
      const temp = ban.kind === 'temp', ms = temp ? ban.until - Date.now() : 0;
      if (temp && ms <= 0) { clearInterval(banTimer); location.reload(); return; }   // it ran out: play again
      banEl.innerHTML = `<div><h1>BANNED</h1>
        <div class="kind">${temp ? 'TEMPORARY BAN' : 'PERMANENT BAN'}</div>
        <p>${temp ? `Ends in ${esc(left(ms))} (${esc(new Date(ban.until).toLocaleString())}).` : 'This ban does not end.'}</p>
        ${ban.reason ? `<p>Reason: ${esc(ban.reason)}</p>` : ''}
        ${who ? `<p class="small">${esc(who)}</p>` : ''}</div>`;
    }
    draw();
    if (ban.kind === 'temp') banTimer = setInterval(draw, 30000);
  }

  // ---------- start ----------
  function start(o) {
    opts = o || {};
    if (!V.online) return;
    V.hooks.ban = b => { showBan(b); button(); };
    V.hooks.changed = button;
    // the admin deleted this ID or account: back to a guest with no ID (the corner and button update by themselves)
    V.hooks.gone = () => { close(); showBan(null); };
    // a guest: ask once per visit, once the loading screen is over. Logged in (an account or the admin): never.
    const loggedIn = () => V.isAdmin() || !!(V.me() || {}).name;
    V.hooks.ready = () => {
      if (loggedIn() || banned || ss.get('ult:asked')) return;
      setTimeout(() => { if (!banned && !box && !loggedIn() && !ss.get('ult:asked') && !(opts.gameOpen && opts.gameOpen())) openWindow('up'); },
        Math.max(0, 2000 - (performance.now() - loadedAt)));
    };
    button();
  }

  root.Account = { start, open: openWindow };
})(window);
