// Visitor numbers, accounts' names, live pings and stats for ULT Arcade.
// A browser (or the Android app) gets the next visitor number from the server, its ULT ID, the first time it needs
// one: when the player picks CONTINUE AS GUEST or SIGN UP, or opens a game. Not before, so a player who logs in to
// an account (or as the admin) on a new device never leaves an unused number behind. The ID, or the username once
// the player has an account, shows small in the bottom-right corner, also inside the games. It's only a label: the
// account button top right (account.js) is where to log in, sign up or log out.
// The arcade sends that visitor's game stats (best scores, attempts, time played per game) to the server, where the
// admin page (/admin) shows them, and says "still here" every 30 s so /admin can show who is on the site right now.
// No email or IP address is kept.
(function (root) {
  const API = root.Capacitor ? 'https://ult-arcade.vercel.app' : '';   // the Android app talks to the website
  const ONLINE = !!root.Capacitor || location.protocol.startsWith('http');
  const get = k => { try { const v = localStorage.getItem(k); return v == null ? undefined : JSON.parse(v); } catch { return undefined; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  let me = get('ult:visitor') || null;   // { id, token, name }: token proves to the server which number is ours
  let admin = !!get('ult:admin');        // logged in as the admin on this device (until LOG OUT); makes no ULT ID
  let mark = null, open = null, lastSent = 0, inGame = false;
  const hooks = { ban() {}, ready() {}, changed() {}, gone() {} };   // set by account.js

  const label = () => admin ? 'ADMIN' : me && me.name ? me.name : me && me.id ? 'ULT #' + String(me.id).padStart(6, '0') : '';
  // small gradient text, no box; a soft shadow keeps it readable on light and dark screens
  function watermark() {
    if (!mark) {
      mark = document.createElement('div');
      mark.setAttribute('aria-hidden', 'true');
      mark.style.cssText = 'position:fixed;z-index:30;pointer-events:none;right:calc(7px + env(safe-area-inset-right));' +
        'bottom:calc(5px + env(safe-area-inset-bottom));font:bold 11px/1 Consolas,Menlo,monospace;letter-spacing:1px;' +
        'background:linear-gradient(90deg,#8fe3ff,#d0a8ff 55%,#ff9ad6);-webkit-background-clip:text;background-clip:text;' +
        'color:transparent;filter:drop-shadow(0 1px 1px rgba(0,0,0,.9));white-space:nowrap';
      document.body.appendChild(mark);
    }
    const t = label();
    mark.textContent = t;
    mark.style.display = t ? '' : 'none';
    hooks.changed();
  }

  // every game's numbers this device has, read from what the games already save
  function collect() {
    return {
      device: device(),
      play: get('ult:play') || {},   // per game: how often opened and seconds played
      pulse: { best: get('pulse:best') || [], practice: get('pulse:bestP') || [], tries: get('pulse:tries') || [] },
      snake: { best: get('snake:best') || 0, leaderboard: (get('snake:leaderboard') || []).slice(0, 10) },
      // save: Only Up's climb (where you are on the tower), so an account carries on from there on its other devices
      onlyup: { bestTime: get('onlyup:bestTime') || 0, best50: get('onlyup:best50') || 0, climbing: !!(get('onlyup:save') || {}).s, save: get('onlyup:save') || null },
      pebble: { best: get('pebble:best') || null },
      cheats: get('ult:cheats') || null,
    };
  }
  // the other way round: an account's saved stats (merged with this device's) written back where the games read them
  function restore(s) {
    if (!s) return;
    if (s.play) set('ult:play', s.play);
    if (s.pulse) { set('pulse:best', s.pulse.best || []); set('pulse:bestP', s.pulse.practice || []); set('pulse:tries', s.pulse.tries || []); }
    if (s.snake) { set('snake:best', s.snake.best || 0); set('snake:leaderboard', s.snake.leaderboard || []); }
    if (s.onlyup && s.onlyup.bestTime) set('onlyup:bestTime', s.onlyup.bestTime);
    if (s.onlyup && s.onlyup.best50) set('onlyup:best50', s.onlyup.best50);
    // a newer climb from another device (never an older one: the merge keeps the newest)
    const sv = s.onlyup && s.onlyup.save, mine = get('onlyup:save');
    if (sv && sv.at && (!mine || !(mine.at >= sv.at))) set('onlyup:save', sv);
    if (s.pebble && s.pebble.best) set('pebble:best', s.pebble.best);
  }
  const device = () => root.Capacitor ? 'android app' : matchMedia('(pointer: coarse)').matches ? 'phone/tablet' : 'computer';

  function post(path, data, beacon) {
    const body = JSON.stringify(data);
    // sent as plain text, so the Android app's request needs no extra permission round trip
    if (beacon && navigator.sendBeacon) return navigator.sendBeacon(API + path, new Blob([body], { type: 'text/plain' }));
    return fetch(API + path, { method: 'POST', headers: { 'content-type': 'text/plain' }, body, keepalive: true })
      .then(async r => ({ status: r.status, data: await r.json().catch(() => ({})) }))
      .catch(() => ({ status: 0, data: { error: 'No connection to the server.' } }));
  }
  // Saving and syncing. For an account the server merges what's sent with what its other devices saved and sends
  // the merged set straight back, so one request both saves this device's progress and brings the others' here.
  let lastSaved = 0;   // the server's time of the last save we know about; a check-in with a newer one means: fetch
  function applyStats(r) {
    if (!r || r.status !== 200) { if (r && r.status === 410) gone(); return; }
    if (r.data.saved) lastSaved = Math.max(lastSaved, r.data.saved);
    if (r.data.stats && me && me.name) restore(U().mergeStats(r.data.stats, collect()));
  }
  const U = () => root.UltShared;
  function send(force, beacon) {
    if (!ONLINE || !me || !me.token || !me.id) return;
    const now = Date.now();
    if (!force && now - lastSent < (me.name ? 10000 : 60000)) return;   // an account saves often, so its devices stay in step
    lastSent = now;
    const p = post('/api/stats', { token: me.token, stats: collect() }, beacon);
    if (!beacon) return p.then(applyStats);
  }
  // fetch an account's progress now (before a game opens), but never wait longer than `wait` ms for it
  function syncNow(wait) {
    if (!ONLINE || !me || !me.name || !me.token) return Promise.resolve();
    return Promise.race([send(true) || Promise.resolve(), new Promise(r => setTimeout(r, wait))]);
  }
  // "still here", and what's being played: for the admin page's live list. The answer says if we've been banned,
  // what cheats the admin gave us, and when the account was last saved (from another device: time to fetch).
  async function ping() {
    if (!ONLINE || !me || !me.token || document.visibilityState !== 'visible') return;
    const r = await post('/api/visit', { token: me.token, ping: true, game: open ? open.id : null, device: device() });
    if (r && r.status === 410) return gone();
    if (!r || r.status !== 200) return;
    hooks.ban(r.data.ban || null);
    giveCheats(r.data.cheats);
    if (me && me.name && r.data.saved > lastSaved) send(true);
  }
  // Cheats the admin switched on for this player (/admin). They're written where the games read them; marked as the
  // admin's, so switching them off there takes them off here, while cheats set on this device itself stay.
  function giveCheats(c) {
    if (c && typeof c === 'object') { set('ult:cheats', c); set('ult:cheatsBy', 'admin'); }
    else if (get('ult:cheatsBy')) { try { localStorage.removeItem('ult:cheats'); localStorage.removeItem('ult:cheatsBy'); } catch {} }
  }
  // the admin deleted this ULT ID (or account): forget it. The device carries on as a new guest, with no ID until it needs one.
  function gone() {
    me = null; lastSaved = 0;
    try { localStorage.removeItem('ult:visitor'); localStorage.removeItem('ult:guest'); } catch {}
    giveCheats(null);
    watermark();
    hooks.gone();
  }

  // time played: counted while a game is open
  function addTime() {
    if (!open) return;
    const play = get('ult:play') || {}, p = play[open.id] || (play[open.id] = { opens: 0, seconds: 0 });
    const now = Date.now();
    p.seconds = Math.round(p.seconds + (now - open.since) / 1000);
    open.since = now;
    set('ult:play', play);
  }
  function opened(id) {
    const play = get('ult:play') || {}, p = play[id] || (play[id] = { opens: 0, seconds: 0 });
    p.opens++;
    set('ult:play', play);
    open = { id, since: Date.now() };
    inGame = true; watermark();
    // a guest's first game is when its ULT ID is made; the admin plays as its ADMIN number (never a new guest ID)
    if (admin) ping(); else ensure().then(ping);
  }
  function closed() { addTime(); open = null; inGame = false; watermark(); send(true); ping(); }

  // The secret token is made here and saved before the server is asked, so reloading the page while it is still
  // answering (a sleeping database can take a few seconds to wake up) sends the same token again: same number.
  function newToken() {
    try {
      const b = crypto.getRandomValues(new Uint8Array(24));
      return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch { return null; }   // very old browser: the server makes one instead
  }
  // ask the server who this token is (a new token gets a new number)
  async function visit() {
    if (!me || !me.token) { const t = newToken(); if (t) { me = { token: t }; set('ult:visitor', me); } }
    const r = await post('/api/visit', { token: me && me.token, device: device() });
    if (r && r.status === 410) { gone(); return { gone: true }; }
    if (r && r.status === 200 && r.data.id && r.data.token) {
      me = { id: r.data.id, token: r.data.token, name: r.data.name || null };
      set('ult:visitor', me); watermark();
      giveCheats(r.data.cheats);
      return r.data;
    }
    return null;
  }

  // This device's ULT ID, made now if it hasn't got one yet. Every caller at once shares the one request.
  let making = null;
  function ensure() {
    if (me && me.id && me.token) return Promise.resolve(me);
    if (!ONLINE) return Promise.resolve(null);
    return making || (making = (async () => {
      let r = await visit();
      if (r && r.gone) r = await visit();   // that ID was deleted: a new one
      making = null;
      if (r) { hooks.ban(r.ban || null); if (!r.ban) send(true); }
      return r ? me : null;
    })());
  }

  async function start() {
    staleAdmin();
    watermark();
    if (!ONLINE) return;
    // a device that already has an ID (or a token still waiting for one) checks in; a new device waits until it needs one
    let r = null;
    if (me && me.token) r = await visit();
    if (r && !r.gone) { hooks.ban(r.ban || null); if (!r.ban) { send(true); hooks.ready(me); } }
    else if (!me) hooks.ready(null);
    // back to this tab or app: fetch what the account's other devices saved meanwhile; leaving it: save
    addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { addTime(); send(true, true); } else { ping(); send(true); }
    });
    setInterval(() => { if (open) { addTime(); send(false); } }, 10000);   // while playing: an account every 10 s, a guest every minute
    setInterval(ping, 30000);
    ping();
  }

  // for account.js: who we are, and switching to another identity (an account after logging in, or back to the guest)
  function switchTo(next) {
    me = next; lastSaved = 0;
    if (me) set('ult:visitor', me); else { try { localStorage.removeItem('ult:visitor'); } catch {} }
    watermark();
  }
  // The admin: shown as ADMIN in the corner. Logging in as the admin (account.js, or /admin in the same browser)
  // switches this device to the admin's own player number, named ADMIN, which checks in and saves like an account,
  // and puts this device's guest ID away in ult:guest until LOG OUT. Should the server not hand out that number,
  // the guest ID is still put away, so the admin is never listed as a guest.
  function setAdmin(on) {
    admin = !!on;
    if (admin) { set('ult:admin', { at: Date.now() }); if (!(me && me.name)) parkId(); }
    else { try { localStorage.removeItem('ult:admin'); } catch {} }
    watermark();
  }
  function parkId() {
    if (!me) return;
    if (me.id && me.token && !get('ult:guest')) set('ult:guest', me);
    me = null; lastSaved = 0;
    try { localStorage.removeItem('ult:visitor'); } catch {}
  }
  // A device made the admin by an older version has no ADMIN number: it couldn't save anything, and checked in as its
  // guest ID. It goes back to being that guest, so logging in as the admin once more gives it the ADMIN number.
  function staleAdmin() {
    if (!admin || (me && me.name)) return;
    admin = false;
    try { localStorage.removeItem('ult:admin'); } catch {}
    const g = get('ult:guest');
    if (!me && g && g.id && g.token) { me = g; set('ult:visitor', me); try { localStorage.removeItem('ult:guest'); } catch {} }
  }

  root.Visitor = { start, opened, closed, hooks, collect, restore, post, send, syncNow, visit, ensure, switchTo, setAdmin,
    me: () => me, isAdmin: () => admin, inGame: () => inGame, online: ONLINE };
})(window);
