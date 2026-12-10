// POST /api/visit  { token?, device? }  ->  { id, token, name, ban }
// A browser with no token (or an unknown one) gets the next visitor number and a new secret token.
// name: the username if this number is an account (null for a guest). ban: null, or { kind, until, reason } if banned.
//
// POST /api/visit  { token, ping: true, game, device }  ->  { id, name, ban }
// "I'm still here": the arcade sends this every 30 s while it's open (and when a game opens or closes), so the admin
// page can show who is on the site right now and what they're playing. It also lets a new ban show within 30 s.
const crypto = require('crypto');
const { redis, sha, body, send, cors, tooMany, validToken, banOf } = require('./_lib');

const DEVICES = ['computer', 'phone/tablet', 'android app'];
const GAMES = ['pulserunner', 'snake', 'tictactoe', 'connect4', 'onlyup', 'pebble'];
const json = raw => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };

async function ping(res, b) {
  if (!validToken(b.token)) return send(res, 400, { error: 'no token' });
  const [id] = await redis(['GET', 'ult:tok:' + sha(b.token)]);
  if (!id) return send(res, 404, { error: 'unknown visitor' });
  const [[raw], ban] = await Promise.all([redis(['GET', 'ult:v:' + id]), banOf(id)]);
  const v = json(raw) || {}, name = v.name || null;
  const seen = { t: Date.now(), game: GAMES.includes(b.game) ? b.game : null, device: DEVICES.includes(b.device) ? b.device : v.device || null, name, banned: !!ban };
  await redis(['SET', 'ult:seen:' + id, JSON.stringify(seen)], ['EXPIRE', 'ult:seen:' + id, 75]);
  send(res, 200, { id: +id, name, ban });
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return send(res, 204);
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    const b = await body(req, 2000), now = Date.now();
    if (b.ping) return await ping(res, b);
    let token = validToken(b.token) ? b.token : null;
    let id = token ? (await redis(['GET', 'ult:tok:' + sha(token)]))[0] : null;
    let v = null;
    if (id) {
      const [raw] = await redis(['GET', 'ult:v:' + id]);
      v = json(raw);
    } else {
      // a new visitor. The arcade makes its own token (so a reload mid-answer keeps the same one); older copies don't.
      if (await tooMany(req, 'new', 30, 3600)) return send(res, 429, { error: 'too many new visitors from here, try later' });
      token = token || crypto.randomBytes(24).toString('base64url');
      [id] = await redis(['INCR', 'ult:count']);
      // NX: only if no other request with this token got there first (two at once); then use that one's number
      const [ok] = await redis(['SET', 'ult:tok:' + sha(token), String(id), 'NX']);
      if (ok !== 'OK') {
        [id] = await redis(['GET', 'ult:tok:' + sha(token)]);
        const [raw] = await redis(['GET', 'ult:v:' + id]);
        v = json(raw);
      }
    }
    v = v || { id: +id, first: now, visits: 0, stats: null };
    if (!v.last || now - v.last > 30 * 60e3) v.visits++;   // back after more than half an hour: a new visit
    v.last = now;
    if (DEVICES.includes(b.device)) v.device = b.device;
    await redis(['SET', 'ult:v:' + id, JSON.stringify(v)]);
    send(res, 200, { id: +id, token, name: v.name || null, ban: await banOf(id) });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
};
