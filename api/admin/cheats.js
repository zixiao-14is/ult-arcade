// POST /api/admin/cheats  { id, cheats }  ->  { ok, cheats }   (admin only)
// Switches cheats on for one player (a guest's ULT ID or an account), on every device they play on. cheats: the same
// object the admin page's own "this device" cheats use ({ god, fly, start, snakeGod, ... }); null or none on turns
// them off. The arcade picks the change up on its next check-in (within 30 s) and uses it from the next game opened.
const { redis, body, send, isAdmin, adminReady } = require('../_lib');

const FLAGS = ['god', 'fly', 'snakeGod', 'snakeSlow', 'tttEasy', 'c4Undo', 'pebbleRemove'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!adminReady()) return send(res, 503, { error: 'The admin password is not set up yet (Vercel setting ADMIN_PASSWORD).' });
  if (!isAdmin(req)) return send(res, 401, { error: 'Log in first.' });
  try {
    const b = await body(req, 2000);
    const id = Math.floor(+b.id);
    if (!(id > 0)) return send(res, 400, { error: 'Which player?' });
    const [[exists, gone]] = await redis(['MGET', 'ult:v:' + id, 'ult:gone:' + id]);
    if (!exists || gone) return send(res, 404, { error: 'No player with that number.' });
    const c = b.cheats && typeof b.cheats === 'object' ? b.cheats : {}, next = {};
    for (const k of FLAGS) if (c[k] === true) next[k] = true;
    const start = Math.max(0, Math.min(99, Math.round(+c.start || 0)));
    if (start) next.start = start;
    const key = 'ult:cheats:' + id;
    if (Object.keys(next).length) await redis(['SET', key, JSON.stringify(next)]);
    else await redis(['DEL', key]);
    send(res, 200, { ok: true, cheats: Object.keys(next).length ? next : null });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
};
