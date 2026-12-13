// Rules shared by the arcade page and the server (api/), so both say the same thing: UltShared.
//   checkName(name)        -> null if the username is allowed, else why not (in plain words)
//   mergeStats(a, b)       -> one set of game stats with the best of both (used when an account plays on two devices)
//
// Usernames: 3 to 16 letters, numbers or _ (no spaces), not taken (the server checks that), not a reserved name,
// and no bad words. The bad-word check is made hard to dodge: it also reads the name with numbers and symbols turned
// back into the letters they look like (5h1t, @ss), with _ . - and digits taken out (f_u_c_k), and with letters held
// down (fuuuuck). Some short words hide inside normal ones (class, Scunthorpe, therapist), so those only count when
// they are a whole word of the name: BigAss and big_ass are caught, Classic and Bassist are not.
(function (root) {
  const RESERVED = ['admin', 'administrator', 'mod', 'moderator', 'owner', 'staff', 'support', 'system', 'ult', 'ultgames',
    'ultarcade', 'guest', 'anonymous', 'null', 'undefined', 'root', 'server', 'official', 'bot', 'claude'];
  // bad anywhere in a name
  const ANYWHERE = ['fuck', 'fuk', 'fuq', 'fck', 'phuck', 'motherf', 'shit', 'shyt', 'cunt', 'bitch', 'biatch', 'nigg', 'nigga',
    'niga', 'negro', 'faggot', 'fagot', 'whore', 'slut', 'porn', 'penis', 'vagina', 'pussy', 'asshole', 'arsehole', 'dumbass',
    'jackass', 'bastard', 'retard', 'nazi', 'hitler', 'heil', 'kkk', 'twat', 'wank', 'jizz', 'dildo', 'milf', 'horny', 'orgasm',
    'blowjob', 'handjob', 'boob', 'testicle', 'scrotum', 'tranny', 'wetback', 'beaner', 'kike', 'chink', 'pedophile', 'paedo',
    'molest', 'incest', 'rapist', 'raping', 'killyourself', 'cumshot', 'semen', 'anal', 'bollock', 'bugger', 'prick',
    'fellat', 'cuck', 'skank', 'hooker', 'stripper', 'erection', 'genital', 'sexy', 'dick', 'cock', 'piss', 'terrorist',
    'bigass', 'fatass', 'smartass', 'kissass', 'lardass', 'asswipe', 'asshat', 'assclown', 'asslick', 'assface', 'asshead',
    'sexgod', 'sexslave', 'cumdump', 'titty', 'titties'];
  // bad only as a whole word (they're also inside harmless words)
  const WHOLE = ['ass', 'arse', 'tit', 'tits', 'cum', 'sex', 'fag', 'rape', 'anus', 'coon', 'spic', 'dyke', 'gook', 'pedo', 'clit',
    'hoe', 'hoes', 'nig', 'nonce', 'smegma', 'turd', 'kys', 'suicide'];
  // harmless words that contain a bad one: taken out before checking
  const FINE = ['dickens', 'dickson', 'dickinson', 'benedick', 'peacock', 'hancock', 'cockpit', 'cockatoo', 'cockatiel',
    'cocktail', 'cockroach', 'cuckoo', 'woodcock', 'shuttlecock', 'babcock', 'hitchcock', 'scunthorpe', 'pissarro', 'analog',
    'analys', 'banal', 'canal', 'sexton', 'therapist'];
  const LEET = { 0: 'o', 1: 'i', 2: 'z', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't', '€': 'e', '£': 'l' };
  // a bad word as a pattern that also matches it with letters held down: fuck -> f+u+c+k+ (fuuuck, fucckk)
  const stretch = w => w.split('').map(c => c + '+').join('');
  const ANY_RE = ANYWHERE.map(w => new RegExp(stretch(w)));
  const WHOLE_RE = WHOLE.map(w => new RegExp('^' + stretch(w) + '$'));

  // the ways a name can be read, letters only: as typed, and with look-alikes turned into letters (1 as i and as l, v as u)
  function readings(name) {
    const lower = name.toLowerCase();
    const leet = [...lower].map(c => LEET[c] || c).join('');
    const out = new Set();
    for (const s of [lower, leet, leet.replace(/i/g, 'l'), lower.replace(/1/g, 'l'), leet.replace(/v/g, 'u'), leet.replace(/ph/g, 'f')])
      out.add(s.replace(/[^a-z]/g, ''));
    return [...out];
  }
  // the separate words of a name: split at _ . - digits and lowerUpper (BigAss -> big, ass)
  function words(name) {
    return name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  }
  // the same, but digits that stand for letters stay inside their word (b1g_4ss -> b1g, 4ss)
  function leetWords(name) {
    return name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9@$!|+]+/).filter(Boolean);
  }

  function hasBadWord(name) {
    let clean = name.toLowerCase();
    for (const f of FINE) clean = clean.split(f).join('_');   // take the harmless words out first
    if (readings(clean).some(r => ANY_RE.some(re => re.test(r)))) return true;
    const parts = [...words(name), ...leetWords(name), name.replace(/[_.-]/g, '')];
    const read = new Set(parts.flatMap(p => readings(p)));
    for (const p of words(name)) read.add(p);
    return [...read].some(x => WHOLE_RE.some(re => re.test(x)));
  }

  function checkName(name) {
    if (typeof name !== 'string' || !name.length) return 'Pick a username.';
    if (/\s/.test(name)) return 'No spaces in usernames.';
    if (name.length < 3) return 'At least 3 characters.';
    if (name.length > 16) return 'At most 16 characters.';
    if (!/^[A-Za-z0-9_]+$/.test(name)) return 'Only letters, numbers and _ are allowed.';
    if (/^[0-9_]+$/.test(name)) return 'Use at least one letter.';
    const plain = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (RESERVED.some(r => plain === r || (plain.startsWith(r) && /^\d+$/.test(plain.slice(r.length))))) return 'That name is reserved.';
    if (/^ult\d/.test(plain)) return 'That looks like a ULT ID. Pick a name.';
    if (hasBadWord(name)) return "That name isn't allowed. Pick another one.";
    return null;
  }

  // ---- game stats: the best of two copies ----
  const num = x => (typeof x === 'number' && isFinite(x) ? x : 0);
  const maxList = (a, b) => {
    a = Array.isArray(a) ? a : []; b = Array.isArray(b) ? b : [];
    const out = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) out.push(Math.max(num(a[i]), num(b[i])));
    return out;
  };
  function mergeStats(a, b) {
    a = a && typeof a === 'object' ? a : {}; b = b && typeof b === 'object' ? b : {};
    const play = {};
    for (const k of new Set([...Object.keys(a.play || {}), ...Object.keys(b.play || {})])) {
      const x = (a.play || {})[k] || {}, y = (b.play || {})[k] || {};
      play[k] = { opens: Math.max(num(x.opens), num(y.opens)), seconds: Math.max(num(x.seconds), num(y.seconds)) };
    }
    const pa = a.pulse || {}, pb = b.pulse || {}, sa = a.snake || {}, sb = b.snake || {}, oa = a.onlyup || {}, ob = b.onlyup || {};
    const seen = new Set();
    const board = [...(sa.leaderboard || []), ...(sb.leaderboard || [])]
      .filter(e => { if (!e || typeof e !== 'object') return false; const k = e.time + '|' + e.score; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((x, y) => num(y.score) - num(x.score)).slice(0, 10);
    const times = [num(oa.bestTime), num(ob.bestTime)].filter(t => t > 0);
    // the 50 km tower (December 2026) has its own best time; bestTime is the old 1.7 km tower's
    const t50 = [num(oa.best50), num(ob.best50)].filter(x => x > 0);
    const rank = r => (r && typeof r === 'object' ? num(r.left) * 2 - (r.perfect ? 1 : 0) : Infinity);
    const pebA = (a.pebble || {}).best || null, pebB = (b.pebble || {}).best || null;
    // Only Up's climb: where you are on the tower. The newest save wins, from whichever device; a save with no climb
    // in it (s: null) means it was started again or finished there, so an older climb elsewhere doesn't come back.
    const okSave = x => x && typeof x === 'object' && num(x.at) > 0 ? x : null;
    const svA = okSave(oa.save), svB = okSave(ob.save);
    const save = svA && svB ? (num(svB.at) >= num(svA.at) ? svB : svA) : svA || svB;
    return {
      device: b.device || a.device,
      play,
      pulse: { best: maxList(pa.best, pb.best), practice: maxList(pa.practice, pb.practice), tries: maxList(pa.tries, pb.tries) },
      snake: { best: Math.max(num(sa.best), num(sb.best)), leaderboard: board },
      onlyup: { bestTime: times.length ? Math.min(...times) : 0, best50: t50.length ? Math.min(...t50) : 0,
        climbing: save ? !!save.s : !!(ob.climbing || oa.climbing), save },
      pebble: { best: rank(pebB) < rank(pebA) ? pebB : pebA },
      cheats: b.cheats !== undefined ? b.cheats : a.cheats || null,
    };
  }

  const api = { checkName, mergeStats, hasBadWord };
  root.UltShared = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
