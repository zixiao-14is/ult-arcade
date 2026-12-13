// POST /api/admin/ban  { id, kind, hours?, reason? }  ->  { ok, ban }   (admin only)
// kind 'temp': banned for `hours` (1 hour to 1 year), then it lifts by itself. 'perm': banned until unbanned.
// 'none': unban. A ban is on the visitor number, which is also the account: it holds on every device that account
// signs in on, and the arcade shows the ban screen within 30 s (its next ping).
const { redis, body, send, isAdmin, adminReady, banOf, isAdminId } = require('../_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!adminReady()) return send(res, 503, { error: 'The admin password is not set up yet (Vercel setting ADMIN_PASSWORD).' });
  if (!isAdmin(req)) return send(res, 401, { error: 'Log in first.' });
  try {
    const b = await body(req, 2000);
    const id = Math.floor(+b.id);
    if (!(id > 0)) return send(res, 400, { error: 'Which visitor?' });
    const [exists] = await redis(['GET', 'ult:v:' + id]);
    if (!exists) return send(res, 404, { error: 'No visitor with that number.' });
    if (await isAdminId(id)) return send(res, 400, { error: "That's the admin." });
    const key = 'ult:ban:' + id, reason = String(b.reason || '').slice(0, 200), at = Date.now();
    if (b.kind === 'none') await redis(['DEL', key]);
    else if (b.kind === 'perm') await redis(['SET', key, JSON.stringify({ kind: 'perm', reason, at })]);
    else if (b.kind === 'temp') {
      const hours = +b.hours;
      if (!(hours >= 1 && hours <= 8760)) return send(res, 400, { error: 'A temporary ban lasts 1 hour to 1 year.' });
      const secs = Math.round(hours * 3600);
      await redis(['SET', key, JSON.stringify({ kind: 'temp', until: at + secs * 1000, reason, at })], ['EXPIRE', key, secs]);
    } else return send(res, 400, { error: "kind is 'temp', 'perm' or 'none'." });
    send(res, 200, { ok: true, ban: await banOf(id) });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
};
