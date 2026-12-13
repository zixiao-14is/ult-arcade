// POST /api/visit  { token?, device? }  ->  { id, token, name, ban, cheats, saved }
// A browser with no token (or an unknown one) gets the next visitor number and a new secret token.
// name: the username if this number is an account (null for a guest). ban: null, or { kind, until, reason } if banned.
// cheats: what the admin switched on for this player (null: none). saved: when this number's stats were last saved,
// so an account's other devices can tell there is something new to fetch (/api/stats).
//
// POST /api/visit  { token, ping: true, game, device }  ->  { id, name, ban, cheats, saved }
// "I'm still here": the arcade sends this every 30 s while it's open (and when a game opens or closes), so the admin
// page can show who is on the site right now and what they're playing. It also lets a new ban show within 30 s.
//
// A token whose number the admin deleted gets 410 { gone: true }: the arcade forgets that ID (and account).
const crypto = require('crypto');
const { redis, sha, body, send, cors, tooMany, banFrom, tokenId } = require('./_lib');

const DEVICES = ['computer', 'phone/tablet', 'android app'];
const GAMES = ['pulserunner', 'snake', 'tictactoe', 'connect4', 'onlyup', 'pebble'];
const json = raw => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };
// a visitor's record, ban and admin cheats in one round trip
async function lookup(id) {
  const [[raw, ban, cheats]] = await redis(['MGET', 'ult:v:' + id, 'ult:ban:' + id, 'ult:cheats:' + id]);
  return { v: json(raw), ban: banFrom(ban), cheats: json(cheats) };
}

async function ping(res, b) {
  const t = await tokenId(b.token);
  if (!t) return send(res, 404, { error: 'unknown visitor' });
  if (t.gone) return send(res, 410, { gone: true });
  const { id } = t, { v: rec, ban, cheats } = await lookup(id);
  const v = rec || {}, name = v.name || null;
  const seen = { t: Date.now(), game: GAMES.includes(b.game) ? b.game : null, device: DEVICES.includes(b.device) ? b.device : v.device || null, name, banned: !!ban };
  await redis(['SET', 'ult:seen:' + id, JSON.stringify(seen)], ['EXPIRE', 'ult:seen:' + id, 75]);
  send(res, 200, { id: +id, name, ban, cheats, saved: v.saved || 0 });
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return send(res, 204);
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    const b = await body(req, 2000), now = Date.now();
    if (b.ping) return await ping(res, b);
    const t = await tokenId(b.token);
    if (t && t.gone) return send(res, 410, { gone: true });
    let token = t ? b.token : null, id = t ? t.id : null, v = null;
    if (id) v = (await lookup(id)).v;
    else {
      // a new visitor. The arcade makes its own token (so a reload mid-answer keeps the same one); older copies don't.
      if (await tooMany(req, 'new', 30, 3600)) return send(res, 429, { error: 'too many new visitors from here, try later' });
      token = (typeof b.token === 'string' && /^[\w-]{20,80}$/.test(b.token) && b.token) || crypto.randomBytes(24).toString('base64url');
      [id] = await redis(['INCR', 'ult:count']);
      // NX: only if no other request with this token got there first (two at once); then use that one's number
      const [ok] = await redis(['SET', 'ult:tok:' + sha(token), String(id), 'NX']);
      if (ok !== 'OK') {
        [id] = await redis(['GET', 'ult:tok:' + sha(token)]);
        v = (await lookup(id)).v;
      }
    }
    v = v || { id: +id, first: now, visits: 0, stats: null };
    if (!v.last || now - v.last > 30 * 60e3) v.visits++;   // back after more than half an hour: a new visit
    v.last = now;
    if (DEVICES.includes(b.device)) v.device = b.device;
    await redis(['SET', 'ult:v:' + id, JSON.stringify(v)]);
    const { ban, cheats } = await lookup(id);
    send(res, 200, { id: +id, token, name: v.name || null, ban, cheats, saved: v.saved || 0 });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
};
