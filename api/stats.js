// POST /api/stats  { token, stats }  ->  { ok, saved, stats? }
// Saves the latest game stats of the visitor that token belongs to (see visitor.js for what is in them).
// An account can play on several devices, so for an account the best of what's saved and what's sent is kept
// (ult-shared.js mergeStats), and the answer carries that merged set back (stats), so this device gets what the
// account's other devices saved in the same round trip. A guest has one device, so its stats are simply replaced.
// saved: when they were saved; /api/visit hands it out too, so the other devices can tell there's something new.
//
// POST /api/stats  { token, pull: true }  ->  { ok, saved, stats }   only fetches an account's stats.
const { redis, body, send, cors, banOf, tokenId } = require('./_lib');
const { mergeStats } = require('../ult-shared.js');

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return send(res, 204);
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    const b = await body(req, 24000);
    if (typeof b.token !== 'string' || !/^[\w-]{20,80}$/.test(b.token)) return send(res, 400, { error: 'no token' });
    if (!b.pull && (!b.stats || typeof b.stats !== 'object' || Array.isArray(b.stats))) return send(res, 400, { error: 'no stats' });
    const t = await tokenId(b.token);
    if (!t) return send(res, 404, { error: 'unknown visitor' });
    if (t.gone) return send(res, 410, { gone: true });
    const { id } = t;
    if (await banOf(id)) return send(res, 403, { error: 'banned' });
    const [raw] = await redis(['GET', 'ult:v:' + id]);
    const v = raw ? JSON.parse(raw) : { id: +id, first: Date.now(), visits: 1 };
    if (b.pull) return send(res, 200, { ok: true, saved: v.saved || 0, stats: v.name ? v.stats || null : undefined });
    v.stats = v.name ? mergeStats(v.stats, b.stats) : b.stats;
    v.last = v.saved = Date.now();
    await redis(['SET', 'ult:v:' + id, JSON.stringify(v)]);
    send(res, 200, { ok: true, saved: v.saved, stats: v.name ? v.stats : undefined });
  } catch (e) {
    send(res, e.status || 500, { error: e.message });
  }
};
