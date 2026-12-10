// Visitor numbers, accounts' names, live pings and stats for ULT Arcade.
// The first time a browser (or the Android app) opens the arcade, the server gives it the next visitor number: its
// ULT ID. It shows faintly in the bottom-right corner of the screen from then on, also inside the games. Once the
// player signs up (account.js), their username shows there instead: the account keeps the same number and stats.
// On the arcade (not in a game) that corner is a button that opens the account window.
// The arcade sends that visitor's game stats (best scores, attempts, time played per game) to the server, where the
// admin page (/admin) shows them, and says "still here" every 30 s so /admin can show who is on the site right now.
// No email or IP address is kept.
(function (root) {
  const API = root.Capacitor ? 'https://ult-arcade.vercel.app' : '';   // the Android app talks to the website
  const ONLINE = !!root.Capacitor || location.protocol.startsWith('http');
  const get = k => { try { const v = localStorage.getItem(k); return v == null ? undefined : JSON.parse(v); } catch { return undefined; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  let me = get('ult:visitor') || null;   // { id, token, name }: token proves to the server which number is ours
  let mark = null, open = null, lastSent = 0, inGame = false;
  const hooks = { ban() {}, ready() {}, clickName() {} };   // set by account.js

  const label = () => me && me.name ? me.name : 'ULT #' + String(me.id).padStart(6, '0');
  function watermark() {
    if (!me || !me.id) return;
    if (!mark) {
      mark = document.createElement('button');
      mark.type = 'button';
      mark.style.cssText = 'position:fixed;z-index:30;right:calc(8px + env(safe-area-inset-right));' +
        'bottom:calc(8px + env(safe-area-inset-bottom));font:bold 13px/1 Consolas,Menlo,monospace;letter-spacing:1px;margin:0;' +
        'padding:4px 7px;border-radius:5px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.18);' +
        'color:rgba(255,255,255,.62);text-shadow:0 1px 0 rgba(0,0,0,.8);touch-action:manipulation';
      mark.addEventListener('click', () => { if (!inGame) hooks.clickName(); });
      document.body.appendChild(mark);
    }
    mark.textContent = label();
    // a button on the arcade; inside a game it's only a label, so it never takes a click meant for the game
    mark.style.pointerEvents = inGame ? 'none' : 'auto';
    mark.style.cursor = inGame ? '' : 'pointer';
    mark.tabIndex = inGame ? -1 : 0;
    mark.title = inGame ? '' : me.name ? 'your account' : 'sign up or log in';
    mark.setAttribute('aria-label', mark.title || label());
  }

  // every game's numbers this device has, read from what the games already save
  function collect() {
    return {
      device: device(),
      play: get('ult:play') || {},   // per game: how often opened and seconds played
      pulse: { best: get('pulse:best') || [], practice: get('pulse:bestP') || [], tries: get('pulse:tries') || [] },
      snake: { best: get('snake:best') || 0, leaderboard: (get('snake:leaderboard') || []).slice(0, 10) },
      onlyup: { bestTime: get('onlyup:bestTime') || 0, best50: get('onlyup:best50') || 0, climbing: !!get('onlyup:save') },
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
  function send(force, beacon) {
    if (!ONLINE || !me || !me.token) return;
    const now = Date.now();
    if (!force && now - lastSent < 20000) return;
    lastSent = now;
    post('/api/stats', { token: me.token, stats: collect() }, beacon);
  }
  // "still here", and what's being played: for the admin page's live list. The answer says if we've been banned.
  async function ping() {
    if (!ONLINE || !me || !me.token || document.visibilityState !== 'visible') return;
    const r = await post('/api/visit', { token: me.token, ping: true, game: open ? open.id : null, device: device() });
    if (r && r.status === 200) hooks.ban(r.data.ban || null);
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
    inGame = true; watermark(); ping();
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
    if (r && r.status === 200 && r.data.id && r.data.token) {
      me = { id: r.data.id, token: r.data.token, name: r.data.name || null };
      set('ult:visitor', me); watermark();
      return r.data;
    }
    return null;
  }

  async function start() {
    watermark();
    if (!ONLINE) return;
    const r = await visit();
    if (r) { hooks.ban(r.ban || null); if (!r.ban) { send(true); hooks.ready(me); } }
    addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { addTime(); send(true, true); } else ping();
    });
    setInterval(() => { if (open) { addTime(); send(false); } }, 60000);
    setInterval(ping, 30000);
    ping();
  }

  // for account.js: who we are, and switching to another identity (an account after logging in, or back to the guest)
  function switchTo(next) {
    me = next;
    if (me) set('ult:visitor', me); else { try { localStorage.removeItem('ult:visitor'); } catch {} }
    watermark();
  }

  root.Visitor = { start, opened, closed, hooks, collect, restore, post, send, visit, switchTo, me: () => me, online: ONLINE };
})(window);
