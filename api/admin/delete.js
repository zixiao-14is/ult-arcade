// POST /api/admin/delete  { id }  ->  { ok }   (admin only)
// Deletes a player for good: a guest's ULT ID, or an account (its username, password and the ULT ID it is). Not the
// same as a ban: nothing is shown to them and nothing stops them playing; their record, scores, Tic-Tac-Toe rating,
// ban and cheats are gone, the username is free again, and the number is never handed out again (ult:gone). A device
// that still holds the old token is told so on its next check-in (within 30 s): it forgets that ID and account and
// carries on as a new guest, which gets a new number the next time it needs one.
const { redis, body, send, isAdmin, adminReady, isAdminId } = require('../_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!adminReady()) return send(res, 503, { error: 'The admin password is not set up yet (Vercel setting ADMIN_PASSWORD).' });
  if (!isAdmin(req)) return send(res, 401, { error: 'Log in first.' });
  try {
    const b = await body(req, 2000);
    const id = Math.floor(+b.id);
    if (!(id > 0)) return send(res, 400, { error: 'Which player?' });
    const [raw] = await redis(['GET', 'ult:v:' + id]);
    if (!raw) return send(res, 404, { error: 'No player with that number.' });
    if (await isAdminId(id)) return send(res, 400, { error: "That's the admin." });
    let v = {}; try { v = JSON.parse(raw); } catch {}
    const cmds = [['SET', 'ult:gone:' + id, String(Date.now())]];
    if (v.name) {
      // only the account that really is this number (a username can't point anywhere else, but check anyway)
      const [u] = await redis(['GET', 'ult:user:' + String(v.name).toLowerCase()]);
      try { if (u && JSON.parse(u).id === id) cmds.push(['DEL', 'ult:user:' + String(v.name).toLowerCase()]); } catch {}
    }
    for (const k of ['ult:v:', 'ult:ban:', 'ult:seen:', 'ult:cheats:', 'ttt:elo:', 'ttt:active:']) cmds.push(['DEL', k + id]);
    await redis(...cmds);
    send(res, 200, { ok: true });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
};
