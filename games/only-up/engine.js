// Only Up: physics + level data (OnlyUp). No DOM, so it also runs headless in Node (see pace.js).
//
// Units are low-res pixels, y is height above the ground (up is positive), and x/y are the player's left edge
// and feet. Every platform is one-way: you jump up through it and land on top. The level is generated from a
// fixed seed, so everyone climbs the same tower, and the platform order is the intended route.
(function (root) {
  const WORLD_W = 320, PW = 8, PH = 12, STEP = 1 / 120;
  const PHYS = {
    gravity: 760, jumpV: 262, jumpCut: 0.45, maxFall: 320, springV: 420,
    run: 92, crouchRun: 0.4, crouchWind: 0.25, groundAccel: 900, friction: 1100, airAccel: 620, airDrag: 120, iceAccel: 300, iceFriction: 140,
    coyote: 0.07, buffer: 0.08,        // seconds of forgiveness on leaving a ledge / pressing jump early
    crumbleHold: 1, crumbleBack: 4,    // seconds until a crumbling platform goes, and until it comes back
    fallMin: 64,                       // a drop bigger than this counts as a fall
  };

  // Scales the whole climb. This is the knob pace.js measures: 1 step is roughly 1 jump.
  const LENGTH = 1.2;
  const SEED = 8675309;

  // d is how far each gap is as a fraction of the longest possible jump, rise is how high in pixels.
  // move, spring, crumble and ice are the chance of a platform being that kind.
  // Every 10th step is a wide ledge against a wall, left and right in turn, about as wide as ledge. They aren't
  // checkpoints, but they catch most falls and get narrower on the way up. Without them one slip can cost hundreds
  // of steps, and climbing stops adding up.
  const LEDGE_EVERY = 10;
  const ZONES = [
    { name: 'THE YARD', mat: 'crate', steps: 30, ledge: 130, w: [40, 64], d: [0.2, 0.45], rise: [14, 26] },
    { name: 'ROOFTOPS', mat: 'brick', steps: 45, ledge: 120, w: [28, 44], d: [0.35, 0.6], rise: [18, 30] },
    { name: 'SCAFFOLD', mat: 'girder', steps: 50, ledge: 110, w: [20, 32], d: [0.45, 0.65], rise: [20, 32], move: 0.25 },
    { name: 'THE CLOUDS', mat: 'cloud', steps: 55, ledge: 100, w: [20, 30], d: [0.45, 0.65], rise: [18, 32], move: 0.35, spring: 0.08 },
    { name: 'THE RUINS', mat: 'stone', steps: 50, ledge: 90, w: [16, 26], d: [0.5, 0.68], rise: [20, 32], crumble: 0.4 },
    { name: 'FROSTLINE', mat: 'snow', steps: 55, ledge: 90, w: [22, 32], d: [0.5, 0.66], rise: [18, 30], ice: 0.55 },
    { name: 'THE STORM', mat: 'iron', steps: 60, ledge: 80, w: [14, 22], d: [0.48, 0.66], rise: [20, 34], move: 0.2, wind: { amp: 34, period: 5.5 } },
    { name: 'ORBIT', mat: 'rock', steps: 60, ledge: 70, w: [12, 16], d: [0.64, 0.8], rise: [30, 56], g: 0.6, move: 0.3, crumble: 0.2, cp: true },
    // Past Earth: out through the solar system, then 17.5 km of empty space up to Phoenix A, at 50 km.
    // These go up to a height (to, in metres) instead of a number of steps. cp: the zone's first ledge is a
    // checkpoint. ice, crumble and spring are picked in that order from one roll, so ice includes crumble's share.
    { name: 'THE MOON', mat: 'moon', to: 4700, ledge: 70, w: [14, 22], d: [0.55, 0.72], rise: [24, 50], g: 0.5, crumble: 0.25, cp: true },
    { name: 'MARS', mat: 'mars', to: 7700, ledge: 70, w: [14, 22], d: [0.52, 0.7], rise: [20, 40], g: 0.7, crumble: 0.15, wind: { amp: 28, period: 6 }, cp: true },
    { name: 'ASTEROID BELT', mat: 'asteroid', to: 10700, ledge: 70, w: [12, 20], d: [0.5, 0.7], rise: [22, 44], g: 0.6, move: 0.45, cp: true },
    { name: 'JUPITER', mat: 'jupiter', to: 13700, ledge: 80, w: [16, 24], d: [0.5, 0.66], rise: [14, 28], g: 1.25, wind: { amp: 36, period: 4.5 }, cp: true },
    { name: 'SATURN', mat: 'saturn', to: 16700, ledge: 70, w: [14, 24], d: [0.52, 0.7], rise: [18, 36], g: 0.9, ice: 0.5, cp: true },
    { name: 'URANUS', mat: 'uranus', to: 19700, ledge: 70, w: [14, 22], d: [0.52, 0.7], rise: [20, 38], g: 0.85, ice: 0.4, move: 0.3, cp: true },
    { name: 'NEPTUNE', mat: 'neptune', to: 22700, ledge: 70, w: [14, 22], d: [0.52, 0.7], rise: [20, 36], g: 0.9, ice: 0.3, wind: { amp: 42, period: 4 }, cp: true },
    { name: 'PLUTO', mat: 'pluto', to: 25700, ledge: 60, w: [12, 20], d: [0.56, 0.74], rise: [24, 48], g: 0.45, crumble: 0.3, ice: 0.5, cp: true },
    { name: 'KUIPER BELT', mat: 'kuiper', to: 28700, ledge: 60, w: [12, 18], d: [0.56, 0.74], rise: [24, 48], g: 0.5, move: 0.4, crumble: 0.25, cp: true },
    { name: 'OORT CLOUD', mat: 'oort', to: 32500, ledge: 60, w: [12, 18], d: [0.58, 0.75], rise: [24, 50], g: 0.45, move: 0.35, ice: 0.3, spring: 0.05, cp: true },
    // empty space is one place with a checkpoint every 3.5 km (the name only shows once)
    ...[36000, 39500, 43000, 46500, 50000].map(to => (
      { name: 'EMPTY SPACE', mat: 'void', to, ledge: 60, w: [12, 16], d: [0.58, 0.76], rise: [28, 56], g: 0.4, move: 0.3, crumble: 0.2, cp: true })),
  ];
  const EMPTY_FROM = 32500 * 8, EMPTY_TO = 50000 * 8;   // px

  function rng(seed) {   // mulberry32
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // the longest gap (edge to edge) a jump of this rise can clear, with no margin to spare
  function reach(rise, gScale, v) {
    const g = PHYS.gravity * gScale, disc = v * v - 2 * g * rise;
    if (disc < 0) return 0;
    return PHYS.run * (v + Math.sqrt(disc)) / g + PW - 6;
  }

  function buildLevel() {
    const rnd = rng(SEED), range = ([a, b]) => a + rnd() * (b - a);
    const plats = [{ x: 0, y: 0, w: WORLD_W, type: 'ground', mat: 'ground', zone: 0 }];
    let cur = { x: 150, y: 0, w: 20, type: 'ground' }, dir = 1, side = -1;

    // reaches from where the route arrives over to the wall, so a fall on that side always meets one eventually
    function ledge(z, zi) {
      const rise = range(z.rise), gap = range(z.d) * reach(rise, z.g || 1, PHYS.jumpV) * 0.6, most = z.ledge * 1.6;
      let x, w;
      if (side > 0) {
        x = Math.min(cur.x + cur.w + gap, WORLD_W - 2 - z.ledge);
        w = Math.min(most, WORLD_W - 2 - x);
      } else {
        const right = Math.max(cur.x - gap, 2 + z.ledge);
        w = Math.min(most, right - 2);
        x = right - w;
      }
      cur = { x, y: cur.y + rise, w, type: 'normal', mat: z.mat, zone: zi };
      if (z.cp && !z.cpAt) { cur.cp = true; z.cpAt = plats.length; }
      plats.push(cur);
      side = -side;
    }

    function place(z, zi, type, w, rise, v, wantMove) {
      // a long jump onto a tiny platform at the top of your reach is a wall, not a challenge, so those come in closer
      const gap = range(z.d) * reach(rise, z.g || 1, v) * (w < 16 && rise > 44 ? 0.8 : 1);
      let ax = 0, ay = 0;
      if (wantMove) { if (rnd() < 0.7) ax = Math.round(range([16, 36])); else ay = Math.round(range([10, 18])); }
      // gaps are measured to the closest point a moving platform gets to, and from the middle of a moving start
      const at = (d, a) => (d > 0 ? cur.x + cur.w + gap + a : cur.x - gap - w - a);
      const fits = (x, a) => x - a >= 2 && x + w + a <= WORLD_W - 2;
      if (!fits(at(dir, ax), ax)) {
        if (fits(at(-dir, ax), ax)) dir = -dir;
        else { ax = 0; if (!fits(at(dir, 0), 0)) dir = -dir; }
      }
      // a wide ledge may not fit beside the last platform; sliding it over only makes the jump shorter
      const x = Math.max(2 + ax, Math.min(WORLD_W - 2 - w - ax, at(dir, ax)));
      const p = { x, y: cur.y + rise + ay, w, type, mat: z.mat, zone: zi };
      if (ax || ay) p.move = { ax, ay, period: range([3, 5]), phase: rnd() * Math.PI * 2 };
      plats.push(p);
      cur = p;
    }

    ZONES.forEach((z, zi) => {
      z.y0 = cur.y;
      const steps = z.to ? Infinity : Math.round(z.steps * LENGTH);
      for (let i = 0; i < steps && !(z.to && cur.y >= z.to * 8 && !cur.move && cur.type !== 'spring'); i++) {
        const afterSpring = cur.type === 'spring', r = rnd();
        if (i % LEDGE_EVERY === 0 && (i > 0 || zi > 0) && !afterSpring && !cur.move) { ledge(z, zi); continue; }
        // head across for the next ledge; before that, wander
        if (i % LEDGE_EVERY >= LEDGE_EVERY - 6) dir = side;
        else if (rnd() < 0.12) dir = -dir;
        const v = afterSpring ? PHYS.springV : PHYS.jumpV;
        const rise = afterSpring ? range([70, 100]) : range(z.rise);
        let type = 'normal';
        if (!afterSpring) {
          if (r < (z.spring || 0) && !cur.move) type = 'spring';
          else if (r < (z.crumble || 0)) type = 'crumble';
          else if (r < (z.ice || 0)) type = 'ice';
        }
        // nothing that makes you wait for the right moment next to a crumbling platform: it would drop you first
        const wantMove = !cur.move && !afterSpring && type === 'normal' && cur.type !== 'crumble' && rnd() < (z.move || 0);
        place(z, zi, type, type === 'spring' ? 16 : Math.round(range(z.w)), rise, v, wantMove);
      }
    });
    const last = ZONES[ZONES.length - 1];
    place(last, ZONES.length - 1, 'goal', 64, 30, PHYS.jumpV, false);
    // a checkpoint is a ledge, which always comes first in a zone; make sure every zone that wants one got one
    ZONES.forEach(z => { if (z.cp && !z.cpAt) throw new Error('no checkpoint in ' + z.name); });

    // Buckets by height, so collisions only look at the platforms nearby
    const buckets = {};
    plats.forEach((p, i) => {
      const ay = p.move ? p.move.ay : 0;
      for (let k = bucket(p.y - ay); k <= bucket(p.y + ay); k++) (buckets[k] = buckets[k] || []).push(i);
    });
    return { plats, zones: ZONES, buckets, top: cur.y, emptyFrom: EMPTY_FROM, emptyTo: EMPTY_TO };
  }
  function bucket(y) { return Math.floor(y / 64); }

  function platX(p, t) { return p.move ? p.x + p.move.ax * Math.sin(2 * Math.PI * t / p.move.period + p.move.phase) : p.x; }
  function platY(p, t) { return p.move ? p.y + p.move.ay * Math.sin(2 * Math.PI * t / p.move.period + p.move.phase) : p.y; }
  function zoneAt(lv, y) {
    for (let i = lv.zones.length - 1; i > 0; i--) if (y >= lv.zones[i].y0) return lv.zones[i];
    return lv.zones[0];
  }
  // Gravity and wind come from the zone of the platform after the last one you stood on: the jump the tower was
  // built for. Going by your height instead, a jump whose arc pokes into the next zone (say into Jupiter's heavy
  // gravity and storms) would get physics it wasn't planned with. Scenery and zone names still go by height.
  function physicsZone(lv, s) {
    const next = s.from >= 0 ? lv.plats[Math.min(lv.plats.length - 1, s.from + 1)] : null;
    return next ? lv.zones[next.zone] : zoneAt(lv, s.y);
  }
  function windAt(z, t) { return z.wind ? z.wind.amp * Math.sin(2 * Math.PI * t / z.wind.period) : 0; }

  // crumbling platforms: s.cr[i] is when the player first stood on it
  function isGone(s, i) {
    const t0 = s.cr[i];
    if (t0 === undefined) return false;
    const age = s.t - t0;
    if (age > PHYS.crumbleHold + PHYS.crumbleBack) { delete s.cr[i]; return false; }
    return age > PHYS.crumbleHold;
  }

  function newState() {
    return { x: 100, y: 0, vx: 0, vy: 0, on: 0, face: 1, t: 0, coyote: 0, buffer: 0, cuttable: false, cr: {},
      lastGroundY: 0, best: 0, falls: 0, won: false, touch: -1, drop: 0, jumped: false, crouch: false, cp: -1, respawned: false, from: 0 };
  }
  function cloneState(s) { return { ...s, cr: { ...s.cr } }; }

  function approach(v, to, by) { return v < to ? Math.min(to, v + by) : Math.max(to, v - by); }

  // Advance one tick. Afterwards s.touch is the platform landed on this tick (or -1), s.drop how far you just fell
  // (0 if it wasn't a fall) and s.jumped whether you jumped.
  // crouch: held down while standing, you duck and walk at crouchRun of full speed, for careful steps on small
  // platforms, and you can still jump from a crouch. Held in the air, you tuck in and the wind (the Storm, Mars,
  // Jupiter, Neptune) pushes you with only crouchWind of its strength. s.crouch is whether it's held.
  function step(s, lv, dt, left, right, held, pressed, crouch = false) {
    const P = PHYS, plats = lv.plats;
    s.t += dt; s.touch = -1; s.drop = 0; s.jumped = false; s.respawned = false;
    if (s.on >= 0) s.from = s.on;   // the platform you're on is the one you'll jump from
    const z = physicsZone(lv, s), g = P.gravity * (z.g || 1);

    if (s.on >= 0) {   // ride whatever you're standing on, unless it just crumbled away
      const p = plats[s.on];
      if (isGone(s, s.on)) { s.on = -1; s.vy = 0; }
      else { s.x += platX(p, s.t) - platX(p, s.t - dt); s.y = platY(p, s.t); }
    }
    const ground = s.on >= 0 ? plats[s.on] : null, ice = ground && ground.type === 'ice';
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    s.crouch = !!crouch;
    if (dir) {
      s.face = dir;
      s.vx = approach(s.vx, dir * P.run * (s.crouch && ground ? P.crouchRun : 1), (ground ? (ice ? P.iceAccel : P.groundAccel) : P.airAccel) * dt);
    } else {
      s.vx = approach(s.vx, 0, (ground ? (ice ? P.iceFriction : P.friction) : P.airDrag) * dt);
    }

    s.buffer = pressed ? P.buffer : Math.max(0, s.buffer - dt);
    s.coyote = ground ? P.coyote : Math.max(0, s.coyote - dt);
    if (s.buffer > 0 && s.coyote > 0) {
      s.vy = P.jumpV; s.on = -1; s.coyote = 0; s.buffer = 0; s.cuttable = true; s.jumped = true;
    }
    if (!held && s.cuttable && s.vy > 0) { s.vy *= P.jumpCut; s.cuttable = false; }   // let go early for a short hop

    if (s.on < 0) s.vy = Math.max(-P.maxFall, s.vy - g * dt);
    const prev = s.y;
    // wind only pushes you while you're in the air, and much less while crouching
    s.x += (s.vx + (s.on < 0 ? windAt(z, s.t) * (s.crouch ? P.crouchWind : 1) : 0)) * dt;
    if (s.x < 0) { s.x = 0; s.vx = 0; } else if (s.x > WORLD_W - PW) { s.x = WORLD_W - PW; s.vx = 0; }

    if (s.on >= 0) {
      const p = plats[s.on], px = platX(p, s.t);
      if (s.x + PW <= px || s.x >= px + p.w) { s.on = -1; s.vy = 0; }
    } else {
      s.y += s.vy * dt;
      if (s.vy <= 0) land(s, lv, prev, dt);
    }
    // Checkpoints: fall well below the last one you reached and you're put back on it (it still counts as a fall)
    if (s.cp >= 0 && s.on < 0 && s.y < plats[s.cp].y - 48) {
      const c = plats[s.cp];
      s.x = c.x + c.w / 2 - PW / 2; s.y = c.y; s.vx = 0; s.vy = 0; s.on = s.cp;
      s.falls++; s.lastGroundY = c.y; s.respawned = true; s.from = s.cp;
    }
  }

  function land(s, lv, prev, dt) {
    const P = PHYS, plats = lv.plats;
    let hit = -1, top = -Infinity;
    for (let k = bucket(s.y); k <= bucket(prev); k++) {
      const list = lv.buckets[k];
      if (!list) continue;
      for (const i of list) {
        const p = plats[i], ty = platY(p, s.t);
        if (ty <= top || s.y > ty || prev < platY(p, s.t - dt) - 0.01) continue;
        const px = platX(p, s.t);
        if (s.x + PW <= px || s.x >= px + p.w || isGone(s, i)) continue;
        hit = i; top = ty;
      }
    }
    if (hit < 0) return;
    const p = plats[hit];
    s.y = top; s.touch = hit; s.cuttable = false; s.from = hit;
    const fell = s.lastGroundY - s.y;
    if (fell > P.fallMin) { s.falls++; s.drop = fell; }
    s.lastGroundY = s.y;
    if (s.y > s.best) s.best = s.y;
    if (p.cp && !(s.cp >= 0 && plats[s.cp].y >= p.y)) s.cp = hit;
    if (p.type === 'spring') { s.vy = P.springV; return; }
    s.on = hit; s.vy = 0;
    if (p.type === 'crumble' && s.cr[hit] === undefined) s.cr[hit] = s.t;
    if (p.type === 'goal') s.won = true;
  }

  const LEVEL = buildLevel();
  root.OnlyUp = { WORLD_W, PW, PH, STEP, PHYS, LEVEL, rng, newState, cloneState, step, isGone, platX, platY, zoneAt, physicsZone, windAt };
  if (typeof module !== 'undefined') module.exports = root.OnlyUp;
})(typeof window !== 'undefined' ? window : globalThis);
