// Lets the games work offline once the site has been opened, so they can be installed as an app (the browser's
// Install button on a computer, Add to Home Screen on a phone) and played like one. Every file is saved on install.
// Updates arrive by themselves: with a connection every file is fetched fresh from the website first (and the saved
// copy refreshed), so the installed app is always the newest version; the saved copy is only used offline, or when
// the network takes more than 4 seconds. When you add a game or a file, list it here and bump VERSION.
const VERSION = 'ult-arcade-22';
const FILES = [
  './', 'index.html', 'launcher.js', 'ult-shared.js', 'visitor.js', 'account.js', 'fps.js', 'updater.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'games/pulse-runner/index.html', 'games/pulse-runner/engine.js', 'games/pulse-runner/bot.js', 'games/pulse-runner/game.js',
  'games/snake/index.html', 'games/snake/snake.js',
  'games/tic-tac-toe/index.html', 'games/tic-tac-toe/style.css', 'games/tic-tac-toe/bot.js', 'games/tic-tac-toe/tictactoe.js', 'games/tic-tac-toe/online.js',
  'games/connect-four/index.html', 'games/connect-four/rules.js', 'games/connect-four/connect4.js',
  'games/only-up/index.html', 'games/only-up/engine.js', 'games/only-up/game.js',
  'games/pebble-solitaire/index.html', 'games/pebble-solitaire/rules.js', 'games/pebble-solitaire/pebble.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // the server's answers and the admin page are never saved: they must always be fresh, and private
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;
  // network first, so a new version shows straight away; the saved copy offline or if the network is very slow
  e.respondWith(caches.open(VERSION).then(async cache => {
    const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    const slow = new Promise(r => setTimeout(r, 4000, 'slow'));
    try {
      const r = await Promise.race([fresh, slow]);
      if (r !== 'slow') return r;
    } catch {}
    fresh.catch(() => {});   // still on its way: it refreshes the saved copy for next time
    const saved = await cache.match(e.request, { ignoreSearch: true });
    return saved || fresh;
  }));
});
