// POST /api/account  { do, ... }: accounts for ULT Arcade players.
//
//   do: 'register' { token, name, pass }  -> { id, name }
//       Turns this browser's visitor number (token from visitor.js) into an account. The number and all its stats stay;
//       from then on the username shows instead of the ULT ID.
//   do: 'login'    { name, pass }         -> { id, name, token, stats }
//       Signs this browser in to an account: a new secret token for the account's number, and its saved stats so the
//       arcade can bring the scores to this device too.
//   do: 'logout'   { token }              -> { ok }    forgets that token on the server
//
// Logging in with the admin username and password (the Vercel settings, see _lib.js) works here too: it answers
// { admin: true, id, name: 'ADMIN', token, stats } and sets the same admin cookie as /admin's own log-in, so the
// arcade can open the admin page already logged in. The device then plays as the admin's own number (adminPlayer).
//
// A banned account gets 403 { error, ban } instead. Usernames are checked by ult-shared.js (no spaces, no bad words)
// and are unique however they're capitalised. Passwords: 6 to 72 characters, stored only as a scrypt hash.
const { redis, sha, body, send, cors, tooMany, newPassword, passwordOk, validToken, newToken, banOf, checkLogin, adminReady, sessionCookie, tokenId, adminPlayer } = require('./_lib');
const { checkName } = require('../ult-shared.js');

const fail = (status, message, extra) => { throw Object.assign(new Error(message), { status, extra }); };
const json = raw => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };
const passProblem = p => typeof p !== 'string' || p.length < 6 ? 'The password needs at least 6 characters.'
  : p.length > 72 ? 'The password can be at most 72 characters.' : null;

async function register(req, b) {
  if (!validToken(b.token)) fail(400, 'Open the arcade first, then sign up.');
  const problem = checkName(b.name) || passProblem(b.pass);
  if (problem) fail(400, problem);
  const t = await tokenId(b.token), id = t && t.id;
  if (!id) fail(404, 'This device has no ULT ID yet. Reload the page and try again.');
  const ban = await banOf(id);
  if (ban) fail(403, 'You are banned.', { ban });
  const [raw] = await redis(['GET', 'ult:v:' + id]);
  const v = json(raw) || { id: +id, first: Date.now(), visits: 1, stats: null };
  if (v.name) fail(409, `This device is already signed in as ${v.name}.`);
  if (await tooMany(req, 'register', 10, 3600)) fail(429, 'Too many new accounts from here. Try again later.');
  const { salt, hash } = await newPassword(b.pass);
  const user = { id: +id, name: b.name, salt, hash, at: Date.now() };
  const [ok] = await redis(['SET', 'ult:user:' + b.name.toLowerCase(), JSON.stringify(user), 'NX']);
  if (ok !== 'OK') fail(409, 'That username is taken.');
  v.name = b.name;
  v.account = user.at;   // when the guest became an account
  await redis(['SET', 'ult:v:' + id, JSON.stringify(v)]);
  return { id: +id, name: b.name };
}

async function login(req, b) {
  if (await tooMany(req, 'signin', 10, 900)) fail(429, 'Too many tries. Wait 15 minutes.');
  if (typeof b.name !== 'string' || typeof b.pass !== 'string' || b.name.length > 40 || b.pass.length > 200) fail(401, 'Wrong username or password.');
  const adminName = process.env.ADMIN_USER || 'admin';
  if (b.name.toLowerCase() === adminName.toLowerCase()) {   // the admin (no player account can have this name)
    if (!adminReady() || !checkLogin(adminName, b.pass)) fail(401, 'Wrong username or password.');
    return { admin: true, ...(await adminPlayer()), headers: { 'set-cookie': sessionCookie() } };
  }
  const [raw] = await redis(['GET', 'ult:user:' + b.name.toLowerCase()]);
  const user = json(raw);
  if (!user || !(await passwordOk(user, b.pass))) fail(401, 'Wrong username or password.');
  const ban = await banOf(user.id);
  if (ban) fail(403, 'This account is banned.', { ban, name: user.name });
  const token = newToken();
  const [, vraw] = await redis(['SET', 'ult:tok:' + sha(token), String(user.id)], ['GET', 'ult:v:' + user.id]);
  const v = json(vraw) || {};
  return { id: user.id, name: user.name, token, stats: v.stats || null };
}

async function logout(b) {
  if (!validToken(b.token)) return { ok: true };
  const key = 'ult:tok:' + sha(b.token), [id] = await redis(['GET', key]);
  if (!id) return { ok: true };
  const [raw] = await redis(['GET', 'ult:v:' + id]);
  if (json(raw) && json(raw).name) await redis(['DEL', key]);   // only an account's token: a guest number stays its device's
  return { ok: true };
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return send(res, 204);
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    const b = await body(req, 2000);
    const out = b.do === 'register' ? await register(req, b) : b.do === 'login' ? await login(req, b)
      : b.do === 'logout' ? await logout(b) : fail(400, 'Unknown request.');
    const { headers, ...data } = out;
    send(res, 200, data, headers);
  } catch (e) {
    send(res, e.status || 500, { error: e.message, ...(e.extra || {}) });
  }
};
