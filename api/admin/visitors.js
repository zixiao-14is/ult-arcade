// GET /api/admin/visitors  ->  { visitors: [...] }   (admin only)
// Every visitor record, newest visitor number first. Each also has, when there is one: ttt (online Tic-Tac-Toe
// rating), ban ({ kind, until, reason }) and live (on the site right now: { t, game, device }).
const { redis, send, isAdmin, adminReady, banFrom } = require('../_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  if (!adminReady()) return send(res, 503, { error: 'The admin password is not set up yet (Vercel setting ADMIN_PASSWORD).' });
  if (!isAdmin(req)) return send(res, 401, { error: 'Log in first.' });
  try {
    const [count] = await redis(['GET', 'ult:count']);
    const n = +count || 0, visitors = [];
    for (let from = n; from >= 1; from -= 500) {
      const keys = [];
      for (let id = from; id > Math.max(0, from - 500); id--) keys.push('ult:v:' + id);
      const other = what => ['MGET', ...keys.map(k => k.replace('ult:v:', what))];
      const [rows, elos, bans, seen] = await redis(['MGET', ...keys], other('ttt:elo:'), other('ult:ban:'), other('ult:seen:'));
      rows.forEach((r, i) => {
        if (!r) return;
        const v = JSON.parse(r);
        if (elos[i]) v.ttt = JSON.parse(elos[i]);
        const ban = banFrom(bans[i]);
        if (ban) v.ban = ban;
        if (seen[i]) v.live = JSON.parse(seen[i]);
        visitors.push(v);
      });
    }
    send(res, 200, { visitors, now: Date.now() });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
};
