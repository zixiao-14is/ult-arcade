// Only Up: low-res canvas drawing, input, sound, saving. Physics and the level live in engine.js (OnlyUp).
(function () {
  const { WORLD_W, PW, PH, STEP, LEVEL, newState, step, isGone, platX, platY, zoneAt, physicsZone, windAt } = OnlyUp;
  const plats = LEVEL.plats, zones = LEVEL.zones;
  const inFrame = window.parent !== window;
  const TOUCH = matchMedia('(pointer: coarse)').matches;   // phones: touch signs and buttons, and the launcher's back button pauses
  // Cheats, switched on in /admin for this device. fly: hold jump to fly up (even in mid-air), let go to come down.
  // A climb with a cheat on never saves a best time.
  const cheats = (() => { try { return JSON.parse(localStorage.getItem('ult:cheats')) || {}; } catch { return {}; } })();
  // Flying speeds up the longer jump is held: 170 px/s (21 m/s) at first, doubling every 1.5 s, up to 6,000 px/s
  // (750 m/s), which is about a minute for the whole 50 km. Let go and it starts slow again.
  const FLY = !!cheats.fly, FLY_UP = 170, FLY_MAX = 6000, FLY_DOUBLE = 1.5;
  let flyHold = 0;
  const flySpeed = () => Math.min(FLY_MAX, FLY_UP * 2 ** (flyHold / FLY_DOUBLE));

  // localStorage can throw (private mode, file:// in some browsers), so fall back to memory.
  const mem = {};
  const store = {
    get(k, d) { try { const v = localStorage.getItem('onlyup:' + k); return v == null ? d : JSON.parse(v); } catch { return k in mem ? mem[k] : d; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem('onlyup:' + k, JSON.stringify(v)); } catch {} },
    del(k) { delete mem[k]; try { localStorage.removeItem('onlyup:' + k); } catch {} },
  };

  const cv = document.getElementById('cv'), g = cv.getContext('2d');
  // The game draws to a tiny canvas that the browser scales up with hard pixel edges. ox is where the tower's
  // left wall sits on it, since a wide screen shows scenery on both sides of the tower.
  // ui is the text size: doubled on a phone, where the tower's width leaves the pixels too small to read
  let VIEW_W = WORLD_W, VIEW_H = 240, ox = 0, scale = 1, ui = 1;

  // ---------- colours ----------
  const C = { white: '#fff', black: '#000', dim: '#8890a0', gold: '#f8c838', red: '#ff7b7b', panel: 'rgba(0,0,0,.82)' };
  // one per zone (the sky fades from each to the next), then the very top
  const SKY = ['#5c94fc', '#6ca0f0', '#f4a868', '#a868b8', '#4c3488', '#1c3a70', '#1a1c34', '#05050f',
    '#07070f', '#120707', '#0a0808', '#140c06', '#12100a', '#061212', '#060a18', '#0c0a0a', '#08080c', '#0a0a12',
    '#030305', '#020203', '#010101', '#000000', '#000000', '#000000'];
  // body, top edge, shadow
  const MAT = {
    ground: ['#8c5c30', '#80cc58', '#5c3818'], crate: ['#a8703c', '#d8a860', '#6c4420'], brick: ['#a84030', '#e08060', '#6c2418'],
    girder: ['#5c6878', '#94a4b4', '#2c3440'], cloud: ['#e8ecf8', '#ffffff', '#a8b0d0'], stone: ['#787068', '#a8a090', '#484038'],
    snow: ['#a8bcd4', '#ffffff', '#6878a0'], iron: ['#484c60', '#7c8498', '#20242c'], rock: ['#6c6478', '#a098ac', '#38324a'],
    ice: ['#70c8f0', '#d8f4ff', '#3878b0'], spring: ['#c04040', '#f8c838', '#702020'], goal: ['#2a2440', '#f8c838', '#100c1c'],
    moon: ['#8c8c94', '#c8c8d0', '#4c4c54'], mars: ['#a8482c', '#e08058', '#5c2414'], asteroid: ['#6c5c4c', '#a0907c', '#3c3028'],
    jupiter: ['#c8945c', '#f0d0a0', '#7c5430'], saturn: ['#c8b47c', '#f4e8b8', '#7c6c40'], uranus: ['#6cc8c8', '#c8f4f4', '#307878'],
    neptune: ['#3c5cc8', '#90a8f4', '#1c2c70'], pluto: ['#c8b4a0', '#f4ece0', '#7c6858'], kuiper: ['#5c5c70', '#9c9cb8', '#2c2c3c'],
    oort: ['#a8b8d0', '#e8f0ff', '#5c6c88'], void: ['#2a2440', '#b8a8ff', '#100c1c'],
  };
  const ROCKY = { rock: 1, moon: 1, mars: 1, asteroid: 1, pluto: 1, kuiper: 1 }, BANDED = { jupiter: 1, saturn: 1, uranus: 1, neptune: 1 };

  // ---------- 3x5 pixel font: each digit is one row, read as 3 bits ----------
  const FONT = {
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152',
    K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222',
    U: '55553', V: '55522', W: '55775', X: '55255', Y: '55222', Z: '71247', 0: '75557', 1: '26227', 2: '61247', 3: '61216',
    4: '55711', 5: '74616', 6: '34757', 7: '71222', 8: '75757', 9: '75711', '.': '00002', ',': '00024', ':': '02020',
    '-': '00700', '!': '22202', '?': '61202', "'": '22000', '/': '11244', '+': '02720', '<': '12421', '>': '42124',
  };
  function textW(s, size = 1) { return (s.length * 4 - 1) * size; }
  function text(s, x, y, color, size = 1, align = 'left', shadow = true) {
    s = String(s).toUpperCase();
    if (align === 'center') x -= Math.floor(textW(s, size) / 2);
    else if (align === 'right') x -= textW(s, size);
    x = Math.round(x); y = Math.round(y);
    const passes = shadow ? [[1, 1, C.black], [0, 0, color]] : [[0, 0, color]];
    for (const [ox, oy, col] of passes) {
      g.fillStyle = col;
      for (let i = 0; i < s.length; i++) {
        const glyph = FONT[s[i]];
        if (!glyph) continue;
        for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++)
          if (+glyph[r] & (4 >> c)) g.fillRect(x + ox + (i * 4 + c) * size, y + oy + r * size, size, size);
      }
    }
  }

  // ---------- player sprite, 8x12 ----------
  const PAL = { r: '#d82800', s: '#fcbc94', k: '#201810', b: '#2038b0', w: '#fff' };
  const HEAD = ['..rrrr..', '.rrrrrrr', '..ssss..', '..sskk..', '..ssss..'];
  const SPRITES = {
    idle: [...HEAD, '.rrrrrr.', 's.rrrr.s', '..rrrr..', '..bbbb..', '..b..b..', '..b..b..', '.kk..kk.'],
    run1: [...HEAD, '.rrrrrs.', 's.rrrr..', '..rrrr..', '..bbbb..', '.bb..bb.', 'kb....b.', '......kk'],
    run2: [...HEAD, '.rrrrrr.', '.srrrrs.', '..rrrr..', '..bbbb..', '...bb...', '...bb...', '...kk...'],
    up: ['s.rrrr.s', 'r.rrrrrr', 'r.ssss.r', 'r.sskk.r', 'r.ssss.r', '.rrrrrr.', '..rrrr..', '..rrrr..', '..bbbb..', '.bb..bb.', '.kk..kk.', '........'],
    fall: [...HEAD, 's.rrrr.s', 'r.rrrr.r', '..rrrr..', '..bbbb..', '.b....b.', 'kk....kk', '........'],
    crouch: ['........', '........', '........', '........', '..rrrr..', '.rrrrrrr', '..sskk..', '..ssss..', 'srrrrrrs', '.bbbbbb.', '.bb..bb.', 'kk....kk'],
  };
  // crouching in mid-air tucks in (it's what keeps the wind off), so it shows the crouch too
  const pose = () => s.crouch ? 'crouch' : s.on < 0 ? (s.vy > 0 ? 'up' : 'fall') : Math.abs(s.vx) > 12 ? (Math.floor(s.t * 10) % 2 ? 'run1' : 'run2') : 'idle';
  function drawPlayer(x, y) { drawSprite(x, y, pose(), s.face); }
  // gone: 0..1, how much of it has vanished (pixel by pixel)
  function drawSprite(x, y, v, face, gone = 0) {
    const rows = SPRITES[v];
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < 8; c++) {
      const col = PAL[rows[r][face > 0 ? c : 7 - c]];
      if (col && !(gone > 0 && hash(r * 8 + c + 77) < gone)) { g.fillStyle = col; g.fillRect(x + c, y + r, 1, 1); }
    }
  }

  // ---------- game state ----------
  const SAVE_VERSION = 1;
  let s, cam = 0, camF = 0, focus = 0, look = 0, paused = false, confirmReset = false, banner = 0, bannerZone = null, fellText = 0, fellBy = 0, saveClock = 0;
  let parts = [];
  let cpText = 0, backText = 0;   // "CHECKPOINT" and "BACK TO THE CHECKPOINT"
  let replica = null;             // the other you, a quarter of the way into empty space
  let ending = null;              // Phoenix A, the wormhole, the view from outside, the credits
  const QUARTER = LEVEL.emptyFrom + (LEVEL.emptyTo - LEVEL.emptyFrom) / 4;
  const QUARTER_PLAT = plats.findIndex(p => p.y >= QUARTER && !p.move && p.type === 'normal');   // where you meet the other you
  const BH_Y = LEVEL.top + 150;   // the middle of Phoenix A, just above the last platform
  const keys = {};
  // jumpPending: a touch jump that hasn't jumped yet. While that finger stays down it keeps asking, so pressing
  // early before you land still jumps the moment you land, instead of being lost after 80 ms.
  let jumpLatch = false, jumpPending = false, touchUI = TOUCH;
  const touches = new Map();
  // the 50 km tower has its own best time; onlyup:bestTime was the old 1.7 km tower's
  let bestTime = store.get('best50', 0), muted = store.get('muted', false);

  // A climb started again (or finished) leaves a save with no climb in it (s: null), stamped with the time, so an
  // account's other devices drop their older climb too instead of bringing it back (visitor.js syncs the save).
  function fresh(loading) {
    s = newState();
    parts = []; crouchOn = false; bannerZone = null; banner = 0; fellText = 0; cpText = 0; backText = 0; replica = null; ending = null;
    snapCamera();
    if (!loading) store.set('save', { v: SAVE_VERSION, at: Date.now(), s: null });
  }
  function load() {
    const sv = store.get('save', null);
    if (sv && sv.v === SAVE_VERSION && sv.s) {
      s = sv.s; s.cr = {}; if (!(s.cp >= 0)) s.cp = -1;   // a climb saved before checkpoints existed
      snapCamera(); bannerZone = zoneAt(LEVEL, s.y);
    }
    else fresh(true);   // nothing saved yet: a new climb, but nothing to tell the other devices
  }
  // with touch buttons on screen, lift the whole view above them so they never cover the player
  function padBottom() { return touchUI ? Math.ceil((innerHeight - buttons().left.y + 4) / scale) : 0; }
  function snapCamera() {
    focus = s.y; look = 0;
    camF = Math.max(-16, focus - VIEW_H * 0.35) - padBottom();
    cam = Math.round(camF);
  }
  // The camera follows the platform you're standing on, not the jump, so the world holds still while you're in the
  // air and eases up once you land. It only chases you if you leave the normal jump range: down when you've missed,
  // up when a spring launches you. cam is a whole number so everything on screen moves together.
  function updateCamera(dt) {
    if (s.on >= 0) focus = plats[s.on].y;   // its resting height, so a bobbing platform doesn't bob the view
    else if (s.y < focus - 30) focus = s.y + 30;
    else if (s.y > focus + 90) focus = s.y - 90;
    const falling = s.on < 0 && s.lastGroundY - s.y > 40;
    look += ((falling ? VIEW_H * 0.25 : 0) - look) * Math.min(1, dt * 3);   // look ahead so you can see where you'll land
    const target = Math.max(-16, focus - VIEW_H * 0.35 - look) - padBottom();
    camF += (target - camF) * (1 - Math.exp(-dt * 6));
    camF = Math.min(camF, Math.max(-16, s.y - 20) - padBottom());   // a long fall must never outrun the screen
    camF = Math.max(camF, s.y + PH + 40 - VIEW_H);   // nor fast flying (the fly cheat): keep the player on screen
    cam = Math.round(camF);
  }
  // This saves exactly where you are, even mid-fall, so reloading can't undo a fall (a checkpoint still catches it).
  // at: when, so the newest climb wins between an account's devices
  function save() { if (s && !s.won) store.set('save', { v: SAVE_VERSION, at: Date.now(), s }); }

  // ---------- sound ----------
  let ac = null;
  function beep(freq, dur, slide = 0, vol = 0.04, wave = 'square') {
    if (muted) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
      o.type = wave;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      a.gain.setValueAtTime(vol, t);
      a.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(a); a.connect(ac.destination);
      o.start(t); o.stop(t + dur);
    } catch {}
  }

  // ---------- input ----------
  // Left Ctrl crouches. While it's held, the game keys mustn't also work as browser shortcuts (Ctrl+D bookmarks,
  // Ctrl+A selects everything). Ctrl+W still closes the tab in most browsers, which no page can stop: jump with
  // Space or the up arrow while crouching.
  const JUMP = { Space: 1, ArrowUp: 1, KeyW: 1 }, CROUCH = 'ControlLeft';
  // C switches crouch on and off instead of holding it (crouchOn), for long crouches through the wind.
  const GAME_KEY = { ...JUMP, ArrowLeft: 1, ArrowRight: 1, ArrowDown: 1, KeyA: 1, KeyD: 1, KeyC: 1, [CROUCH]: 1 };
  let crouchOn = false;
  addEventListener('keydown', e => {
    const k = e.code;
    if (JUMP[k] || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowDown' || k === CROUCH || (e.ctrlKey && GAME_KEY[k])) e.preventDefault();
    if (e.repeat) return;
    if (e.ctrlKey && (k === 'KeyM' || k === 'KeyF')) return;   // Ctrl+F is the browser's find, not fullscreen
    if (k === 'KeyM') { muted = !muted; store.set('muted', muted); return; }
    if (k === 'KeyF') {
      const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      if (p) p.catch(() => {});
      return;
    }
    if (s.won) {
      if (k === 'Escape' && inFrame) window.parent.postMessage('exit-game', '*');
      else if (k === 'Enter' || k === 'KeyR' || k === 'Space') endingKey();
      return;
    }
    if (paused) {
      if (k === 'KeyR') {
        if (confirmReset) { fresh(); paused = false; confirmReset = false; } else confirmReset = true;
        return;
      }
      confirmReset = false;
      if (k === 'Enter' || k === 'KeyP' || JUMP[k]) paused = false;
      else if (k === 'Escape') {
        if (inFrame) { save(); window.parent.postMessage('exit-game', '*'); } else paused = false;
      }
      return;
    }
    keys[k] = true;
    if (k === 'KeyC') crouchOn = !crouchOn;
    if (JUMP[k]) jumpLatch = true;
    if (k === 'Escape' || k === 'KeyP') { paused = true; confirmReset = false; save(); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    touches.clear(); jumpPending = false;
    if (s && !s.won) { paused = true; save(); }
  });
  addEventListener('pagehide', save);

  // Touch: the bottom-left corner moves (the arrow buttons show where), and a touch anywhere else jumps (a JUMP button
  // bottom-right shows where). Button rects are in CSS pixels. They sit clear of the screen edges, where Android's
  // back and home swipes start: a thumb there gets taken by the phone, and the button seems to stop working.
  // CROUCH sits just left of JUMP, held down like the arrows.
  function buttons() {
    const b = Math.round(Math.max(56, Math.min(88, Math.min(innerWidth, innerHeight) * 0.18)));
    const m = 22, y = innerHeight - 30 - b, jx = innerWidth - m - b * 1.3;
    return {
      left: { x: m, y, w: b, h: b },
      right: { x: m + b + 10, y, w: b, h: b },
      jump: { x: jx, y, w: b * 1.3, h: b },
      crouch: { x: jx - 10 - b, y, w: b, h: b },
    };
  }
  // What a finger landing at (x, y) does. CROUCH is checked first: on a narrow phone it sits close to the arrows.
  function touchZone(x, y) {
    const c = buttons().crouch;
    if (x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h) return 'crouch';
    return moveDir(x, y) || 'jump';
  }
  // Which way a finger at (x, y) walks, or null if it's outside the move corner. The whole corner counts, gaps and
  // edges included, split halfway between the two arrows, so a thumb that lands a little off an arrow still walks
  // (it used to jump instead) and can slide from one arrow to the other without lifting.
  function moveDir(x, y) {
    const bt = buttons(), slop = 24;
    if (x > bt.right.x + bt.right.w + slop || y < bt.left.y - slop) return null;
    return x < (bt.left.x + bt.left.w + bt.right.x) / 2 ? 'left' : 'right';
  }
  // no R or M keys on a phone: tap those lines of the pause screen instead
  function pauseTap(clientY) {
    const line = pauseLineAt(clientY / scale);
    if (line === 'reset') { if (confirmReset) { fresh(); paused = false; confirmReset = false; } else confirmReset = true; }
    else if (line === 'sound') { muted = !muted; store.set('muted', muted); }
    else { paused = false; confirmReset = false; }
  }
  // Fingers are read with touch events, not pointer events. On Android's WebView (the app) they arrive at once, a
  // second finger is never mistaken for the start of a gesture, and every event lists all the fingers still down,
  // so a finger whose lift went missing can't leave a button stuck or block the next press.
  const TOUCH_EVENTS = 'ontouchstart' in window;
  function forgetLifted(e) {
    const down = new Set();
    for (const t of e.touches) down.add(t.identifier);
    for (const id of [...touches.keys()]) if (!down.has(id)) touches.delete(id);
    if (!touching('jump')) jumpPending = false;
  }
  cv.addEventListener('touchstart', e => {
    e.preventDefault();   // no long-press menu, zoom, or mouse events made up from the touch
    touchUI = true;
    forgetLifted(e);
    if (s.won) return endingKey();
    if (paused) return pauseTap(e.changedTouches[0].clientY);
    for (const t of e.changedTouches) {
      const z = touchZone(t.clientX, t.clientY);
      touches.set(t.identifier, z);
      if (z === 'jump') { jumpLatch = true; jumpPending = true; }
    }
  }, { passive: false });
  cv.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const z = touches.get(t.identifier);
      if (z === 'left' || z === 'right') touches.set(t.identifier, moveDir(t.clientX, t.clientY) || z);   // a jump stays a jump
    }
  }, { passive: false });
  cv.addEventListener('touchend', forgetLifted);
  cv.addEventListener('touchcancel', forgetLifted);

  // Pointer events: the mouse, and a pen or touch screen in a browser without touch events. Fingers that touch
  // events already handle are skipped, or their ids would mix with the touch ids.
  const ownPointer = e => e.pointerType !== 'mouse' && !(e.pointerType === 'touch' && TOUCH_EVENTS);
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') {
      if (s.won) endingKey(); else if (paused) { paused = false; confirmReset = false; }
      return;
    }
    if (!ownPointer(e)) return;
    touchUI = true;
    if (s.won) return endingKey();
    if (paused) return pauseTap(e.clientY);
    const z = touchZone(e.clientX, e.clientY);
    touches.set('p' + e.pointerId, z);
    if (z === 'jump') { jumpLatch = true; jumpPending = true; }
  });
  cv.addEventListener('pointermove', e => {
    if (!ownPointer(e)) return;
    const z = touches.get('p' + e.pointerId);
    if (z === 'left' || z === 'right') touches.set('p' + e.pointerId, moveDir(e.clientX, e.clientY) || z);
  });
  const pointerUp = e => { if (ownPointer(e)) { touches.delete('p' + e.pointerId); if (!touching('jump')) jumpPending = false; } };
  addEventListener('pointerup', pointerUp);
  addEventListener('pointercancel', pointerUp);
  function touching(z) { for (const v of touches.values()) if (v === z) return true; return false; }

  // Android app only: with the phone sideways, the phone's own volume buttons walk left and right.
  // app/android/.../MainActivity.java catches them, but only while we say so, and sends 'volumekey' events here.
  // A web page (or an iPhone) never gets the volume buttons, so there this does nothing.
  const volumeBridge = (() => { try { return window.AndroidVolumeKeys || window.parent.AndroidVolumeKeys || null; } catch { return null; } })();
  const vol = { up: false, down: false };
  let volumeOn = false;
  function setVolumeKeys(on) {
    if (on === volumeOn) return;
    volumeOn = on;
    if (!on) vol.up = vol.down = false;
    try { if (volumeBridge) volumeBridge.setActive(on); } catch {}
  }
  addEventListener('volumekey', e => { if (volumeOn) vol[e.detail.key] = e.detail.down; });
  // Also Android app only: while climbing, the bottom of the left and right screen edges stop starting Android's
  // back swipe, so a thumb on the arrows or JUMP sliding sideways isn't taken by the phone.
  let edgeOn = false;
  function setEdgeLock(on) {
    if (on === edgeOn) return;
    edgeOn = on;
    try { if (volumeBridge && volumeBridge.setEdgeLock) volumeBridge.setEdgeLock(on); } catch {}
  }
  addEventListener('pagehide', () => { setVolumeKeys(false); setEdgeLock(false); });
  // The button nearer the player's left hand moves left. Phones have them on the right edge, volume up nearer the
  // top, so with the top turned to the left (angle 90) volume up is on the left; turned the other way (270) it flips.
  function volumeLeftRight() {
    const o = screen.orientation;
    const angle = o && typeof o.angle === 'number' ? o.angle : ((window.orientation || 0) + 360) % 360;
    return angle === 270 ? [vol.down, vol.up] : [vol.up, vol.down];
  }

  // ---------- simulation ----------
  function tick() {
    const [volLeft, volRight] = volumeLeftRight();
    const left = keys.ArrowLeft || keys.KeyA || touching('left') || volLeft;
    const right = keys.ArrowRight || keys.KeyD || touching('right') || volRight;
    const held = keys.Space || keys.ArrowUp || keys.KeyW || touching('jump');
    const crouch = keys[CROUCH] || crouchOn || touching('crouch');
    // flying: off whatever you stand on and rising, as long as jump is held; gravity takes over again when you let go
    if (!touching('jump')) jumpPending = false;
    if (FLY && held) { flyHold += STEP; s.on = -1; s.vy = flySpeed(); s.cuttable = false; s.coyote = 0; s.buffer = 0; jumpLatch = false; jumpPending = false; }
    else flyHold = 0;
    const wasOn = s.on, vyBefore = s.vy;
    step(s, LEVEL, STEP, left, right, held, jumpLatch || jumpPending, crouch);
    jumpLatch = false;
    if (s.jumped) jumpPending = false;
    if (s.jumped) { beep(330, 0.1, 280); dust(s.x + PW / 2, s.y, 4); }
    if (s.touch >= 0) {
      const p = plats[s.touch];
      if (p.type === 'spring') { beep(220, 0.22, 620, 0.05); dust(s.x + PW / 2, s.y, 8); }
      else if (vyBefore < -120) { beep(110, 0.08, -40); dust(s.x + PW / 2, s.y, 6); }
      if (p.type === 'crumble') beep(90, 0.14, -30);
      if (s.drop > 0) { fellBy = s.drop; fellText = 2.4; beep(160, 0.4, -120, 0.05); }
      if (s.won) win();
    }
    if (s.touch >= 0 && plats[s.touch].cp && s.cp === s.touch && cpLast !== s.cp) { cpText = 2.4; [660, 880, 1320].forEach((f, i) => setTimeout(() => beep(f, 0.09, 0, 0.04), i * 70)); }
    cpLast = s.cp;
    if (s.respawned) { backText = 2.4; fellText = 0; beep(520, 0.25, -300, 0.05); dust(s.x + PW / 2, s.y, 10); }
    // a quarter of the way into empty space, once per climb: someone who looks just like you, outside the wall
    if (!s.met && s.on >= 0 && s.y >= QUARTER) { s.met = true; replica = { y: plats[s.on].y, t: 0 }; beep(200, 0.6, 400, 0.03); }
    if (wasOn >= 0 && s.on < 0 && !s.jumped && plats[wasOn].type === 'crumble') dust(s.x + PW / 2, s.y, 8);
    const z = zoneAt(LEVEL, s.y);
    if (z !== bannerZone) {
      // only announce a zone the first time you reach it, not when you fall back into it, and a name only once
      // (empty space is several zones, one per checkpoint)
      if ((s.y >= s.best - 1 || bannerZone === null) && !(bannerZone && bannerZone.name === z.name)) banner = 3;
      bannerZone = z;
    }
    if ((saveClock += STEP) > 1) { saveClock = 0; save(); }
  }
  let cpLast = -1;
  function win() {
    if (!FLY && (!bestTime || s.t < bestTime)) { bestTime = s.t; store.set('best50', bestTime); }
    store.set('save', { v: SAVE_VERSION, at: Date.now(), s: null });
    ending = { t: 0, x: s.x, y: s.y, credits: false };
    beep(55, 4.5, 40, 0.06);
  }
  function dust(x, y, n) {
    for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: Math.random() * 40, life: 0.3 + Math.random() * 0.3, c: '#d8d8d8', g: 120 });
  }

  // ---------- drawing ----------
  const sy = wy => Math.round(VIEW_H - (wy - cam));
  function hash(n) { n = Math.imul(n ^ 0x5bd1e995, 0x2c1b3c6d); n ^= n >>> 13; n = Math.imul(n, 0x297a2d39); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function rgb(h) { return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }
  const SKY_RGB = SKY.map(rgb), skyCache = new Map();
  function skyAt(wy) {
    // banded every 48 px, like an old game with a short palette
    const band = Math.floor(Math.max(0, wy) / 48);
    if (skyCache.has(band)) return skyCache.get(band);
    const y = band * 48;
    let i = zones.length - 1;
    while (i > 0 && y < zones[i].y0) i--;
    const end = i + 1 < zones.length ? zones[i + 1].y0 : LEVEL.top;
    const f = Math.min(1, (y - zones[i].y0) / Math.max(1, end - zones[i].y0)), a = SKY_RGB[i], b = SKY_RGB[i + 1];
    const col = `rgb(${a.map((v, n) => Math.round(v + (b[n] - v) * f)).join(',')})`;
    skyCache.set(band, col);
    return col;
  }
  function drawSky() {
    for (let py = 0; py < VIEW_H; py += 4) {
      g.fillStyle = skyAt(cam + VIEW_H - py);
      g.fillRect(0, py, VIEW_W, 4);
    }
  }
  // empty space really is empty: the stars thin out to a few by the middle of it
  function starDensity(wy) { return wy < LEVEL.emptyFrom ? 1 : Math.max(0.06, 1 - (wy - LEVEL.emptyFrom) / ((LEVEL.emptyTo - LEVEL.emptyFrom) * 0.5)); }
  function drawScenery() {
    const frostY = zones[4].y0, topY = zones[7].y0;
    // stars fade in high up
    if (cam + VIEW_H > frostY) {
      const par = cam * 0.3, first = Math.floor(par / 30);
      g.fillStyle = cam > zones[5].y0 ? '#ffffff' : '#c8c8e0';
      for (let c = first; c < first + Math.ceil(VIEW_H / 30) + 2; c++) {
        for (let n = 0; n < 3; n++) {
          const wy = c * 30 + hash(c * 7 + n) * 30;
          if (wy / 0.3 < frostY) continue;
          if (hash(c * 31 + n) > starDensity(wy / 0.3)) continue;
          g.fillRect(Math.floor(hash(c * 13 + n * 3) * VIEW_W), Math.round(VIEW_H - (wy - par)), 1, 1);
        }
      }
    }
    // the planet you left behind, once you're in orbit
    if (cam + VIEW_H > topY) {
      const r = 34, cx = Math.round(VIEW_W * 0.78), cy =Math.round(VIEW_H * 0.5 + (cam - topY) * 0.02);
      for (let dy = -r; dy <= r; dy++) {
        const half = Math.floor(Math.sqrt(r * r - dy * dy));
        g.fillStyle = dy < -18 ? '#3868c8' : dy < 4 ? '#2c8c58' : dy < 16 ? '#3868c8' : '#284890';
        g.fillRect(cx - half, cy + dy, half * 2, 1);
      }
    }
    drawSpace();
    // clouds drift by in the lower half of the climb
    if (cam < frostY) {
      const par = cam * 0.6, first = Math.floor(par / 70);
      for (let c = first - 1; c < first + Math.ceil(VIEW_H / 70) + 2; c++) {
        if (c < 1) continue;
        const wy = c * 70, px = Math.floor((hash(c) * (VIEW_W + 60) + s.t * (2 + hash(c + 9) * 3)) % (VIEW_W + 60)) - 30;
        const py = Math.round(VIEW_H - (wy - par)), w = 14 + Math.floor(hash(c + 3) * 20);
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.fillRect(px, py, w, 4);
        g.fillRect(px + 4, py - 3, w - 8, 3);
      }
    }
    // a city skyline at the bottom
    if (cam < 280) {
      const base = Math.round(VIEW_H + cam * 0.5);
      for (let i = 0; i * 18 - 6 < VIEW_W; i++) {
        const w = 12 +Math.floor(hash(i) * 12), x = i * 18 - 6, h = 30 + Math.floor(hash(i + 40) * 90);
        g.fillStyle = i % 2 ? '#4a78c8' : '#4068b4';
        g.fillRect(x, base - h, w, h);
        g.fillStyle = '#d8d890';
        for (let wy = 4; wy < h - 4; wy += 6) for (let wx = 2; wx < w - 2; wx += 4)
          if (hash(i * 97 + wy * 13 + wx) < 0.25) g.fillRect(x + wx, base - h + wy, 2, 2);
      }
    }
  }
  // pixel disc, row by row; col(dy, dx) gives each row's colour (dx is the row's half width)
  function disc(cx, cy, r, col) {
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      if (cy + dy < -1 || cy + dy > VIEW_H) continue;
      g.fillStyle = col(dy, half); g.fillRect(cx - half, cy + dy, half * 2, 1);
    }
  }
  const band = (cols, r) => dy => cols[Math.min(cols.length - 1, Math.floor((dy + r) / (2 * r + 1) * cols.length))];
  // each planet passes by during its own zone: above the screen as you arrive, below as you leave
  const PLANETS = {
    'THE MOON': { r: 26, side: 0.2, draw: (x, y, r) => { disc(x, y, r, () => '#a8a8b0'); for (let n = 0; n < 7; n++) disc(x + Math.round((hash(n) - 0.5) * r * 1.2), y + Math.round((hash(n + 9) - 0.5) * r * 1.2), 2 + Math.floor(hash(n + 3) * 4), () => '#7c7c84'); } },
    MARS: { r: 22, side: 0.8, draw: (x, y, r) => disc(x, y, r, band(['#f0f0f0', '#c0502c', '#a8401c', '#c0502c', '#90381c', '#c0502c'], r)) },
    JUPITER: { r: 60, side: 0.22, draw: (x, y, r) => { disc(x, y, r, band(['#e8d0b0', '#b07848', '#d8a878', '#a86838', '#e8d0b0', '#c08858', '#d8a878', '#b07848'], r)); disc(x + 18, y + 14, 6, () => '#c04828'); } },
    SATURN: { r: 38, side: 0.78, ring: true, draw: (x, y, r) => {
      const ring = front => { for (let dx = -r * 2; dx <= r * 2; dx++) { const dy = Math.round(Math.sqrt(Math.max(0, 1 - (dx / (r * 2)) ** 2)) * r * 0.32) * (front ? 1 : -1); if (!front || Math.abs(dx) > 0) { g.fillStyle = Math.abs(dx) % 5 ? '#d8c890' : '#a89858'; g.fillRect(x + dx, y + dy, 1, 2); } } };
      ring(false); disc(x, y, r, band(['#e8d8a8', '#c8b47c', '#d8c48c', '#b8a46c', '#e8d8a8'], r)); ring(true); } },
    URANUS: { r: 30, side: 0.25, draw: (x, y, r) => { disc(x, y, r, band(['#a8f0f0', '#8ce0e0', '#7cd0d4'], r)); g.fillStyle = '#c8f4f4'; g.fillRect(x - 2, y - r - 8, 1, r * 2 + 16); } },
    NEPTUNE: { r: 30, side: 0.76, draw: (x, y, r) => { disc(x, y, r, band(['#5878e0', '#3c5cc8', '#4c6cd8', '#2c4cb0'], r)); disc(x - 8, y - 6, 4, () => '#1c2c70'); } },
    PLUTO: { r: 13, side: 0.3, draw: (x, y, r) => { disc(x, y, r, () => '#b8a490'); disc(x + 3, y + 2, 5, () => '#f4ece0'); } },
  };
  function zoneSpan(i) { return [zones[i].y0, i + 1 < zones.length ? zones[i + 1].y0 : LEVEL.top]; }
  function drawSpace() {
    const mid = cam + VIEW_H / 2;
    zones.forEach((z, i) => {
      const pl = PLANETS[z.name];
      if (!pl) return;
      const [a, b] = zoneSpan(i), f = (mid - a) / (b - a);
      const cy = Math.round(-pl.r * 1.4 + f * (VIEW_H + pl.r * 2.8)), cx = Math.round(VIEW_W * pl.side);
      if (cy < -pl.r * 2 || cy > VIEW_H + pl.r * 2) return;
      pl.draw(cx, cy, pl.r);
    });
    // rocks and ice drift past in the belts
    const zn = zoneAt(LEVEL, mid).name, belt = zn === 'ASTEROID BELT' ? ['#6c5c4c', '#8c7c64'] : zn === 'KUIPER BELT' ? ['#5c5c70', '#8c8ca8'] : zn === 'OORT CLOUD' ? ['#a8b8d0', '#7888a8'] : null;
    if (belt) {
      const par = cam * 0.4, first = Math.floor(par / 26);
      for (let c = first - 1; c < first + Math.ceil(VIEW_H / 26) + 2; c++) {
        const px = Math.floor((hash(c * 3) * (VIEW_W + 40) + s.t * (3 + hash(c + 5) * 6)) % (VIEW_W + 40)) - 20;
        const py = Math.round(VIEW_H - (c * 26 - par)), w = 2 + Math.floor(hash(c + 11) * 4);
        g.fillStyle = belt[c & 1]; g.fillRect(px, py, w, w - 1); g.fillRect(px + 1, py - 1, w - 2, 1);
      }
    }
    drawPhoenix(ending ? 1 + (ending.t / SUCK) ** 2 * 3 : 1);   // in the ending it swallows the screen
  }
  // Phoenix A: you see it from 600 m away, growing until it fills the top of the screen. grow scales it in the ending.
  function drawPhoenix(grow) {
    const near = 1 - (BH_Y - (cam + VIEW_H)) / (600 * 8);
    if (near <= 0) return;
    const r = Math.round((6 + Math.min(1, near) * 44) * grow), cx = Math.round(VIEW_W / 2);
    const cy = Math.max(Math.round(r * 0.6) + 8, sy(BH_Y));
    const t = ending ? ending.t + s.t : s.t, a = Math.round(r * 2.3), h = Math.max(2, Math.round(r * 0.42));
    const disk = front => {
      for (let dy = front ? 0 : -h; dy <= (front ? h : -1); dy++) {
        const half = Math.round(a * Math.sqrt(1 - (dy / (h + 1)) ** 2)), q = Math.abs(dy) / h;
        g.fillStyle = q < 0.25 ? '#fff0c0' : q < 0.5 ? '#f8c838' : q < 0.8 ? '#e07020' : '#802810';
        g.fillRect(cx - half, cy + dy, half * 2, 1);
      }
      g.fillStyle = '#fff';
      for (let n = 0; n < 10; n++) {   // bright clumps going round
        const th = t * (1.2 + n * 0.07) + n * 0.63, sx = Math.cos(th), sy2 = Math.sin(th);
        if ((sy2 >= 0) === front) g.fillRect(cx + Math.round(sx * a * 0.85), cy + Math.round(sy2 * h * 0.7), 2, 1);
      }
    };
    disk(false);
    disc(cx, cy, Math.round(r * 0.62), () => '#f8a838');   // light bent around the hole
    disc(cx, cy, Math.round(r * 0.55), () => '#000');
    disk(true);
    if (near > 0.3 && !ending) text('PHOENIX A', cx, Math.max(2, cy - Math.round(r * 0.62) - 9), '#f8a838', 1, 'center');
  }
  // the other you: appears outside the wall, stands there looking at you, then jumps up out of sight
  // The other you: floats in empty space just outside the right wall, a little above you, and watches you.
  // Then it drifts away to the right and comes apart, the same way you will at the very end.
  // On a screen with no room beside the tower it floats just inside the right edge instead.
  function drawReplica() {
    if (!replica) return;
    const t = replica.t, outside = VIEW_W - (ox + WORLD_W + 8) >= 22;
    const x0 = outside ? ox + WORLD_W + 8 + 10 : ox + WORLD_W - 12;
    const drift = t > 4.5 ? (t - 4.5) * 14 : 0, wx = Math.round(x0 + drift);
    const py = sy(replica.y + 26) - PH + Math.round(Math.sin(t * 1.6) * 2);
    const gone = t > 7.5 ? (t - 7.5) / 2.5 : 0;
    if (gone >= 1 || (t < 0.8 && Math.floor(t * 20) % 2)) return;   // it shimmers in
    drawSprite(wx, py, t > 4.5 ? 'fall' : 'idle', s.x + PW / 2 + ox < wx ? -1 : 1, gone);
  }
  function stepReplica(dt) {
    if (!replica) return;
    replica.t += dt;
    if (replica.t > 7.5 && !replica.faded) { replica.faded = true; beep(523, 2.2, -260, 0.025, 'sine'); }   // the ending's note, quietly
    if (replica.t > 10.5) replica = null;
  }
  function drawWind(z) {
    if (!z.wind) return;
    const v = windAt(z, s.t);
    g.fillStyle = 'rgba(255,255,255,.45)';
    for (let i = 0; i < 26; i++) {
      const y = Math.floor(hash(i + 300) * VIEW_H), speed = 40 + hash(i + 400) * 60;
      const x = (hash(i + 500) * VIEW_W + s.t * speed * Math.sign(v || 1) * Math.min(1, Math.abs(v) / 10 + 0.1) * 4) % VIEW_W;
      g.fillRect(Math.floor((x + VIEW_W) % VIEW_W), y, 3 + Math.floor(Math.abs(v) / 5), 1);
    }
  }
  // On a screen wider than the tower, show the walls you can't go past, in the current zone's material
  function drawWalls() {
    if (ox <= 0) return;
    for (const wx of [ox - 8, ox + WORLD_W]) {
      for (let band = Math.max(0, Math.floor(cam / 8) - 1); band * 8 < cam + VIEW_H; band++) {
        const [body, top, dark] = MAT[zoneAt(LEVEL, band * 8).mat], py = sy((band + 1) * 8);
        g.fillStyle = body; g.fillRect(wx, py, 8, 8);
        g.fillStyle = dark; g.fillRect(wx, py + 7, 8, 1);
        g.fillStyle = top; g.fillRect(wx + (band % 2 ? 1 : 5), py + 2, 2, 1);
      }
    }
  }
  function drawPlatform(p, i) {
    const wx = platX(p, rt), wy = platY(p, rt);   // rt: see frame()
    const py = sy(wy);
    if (py < -8 || py > VIEW_H + 8) return;
    let x = Math.round(wx) + ox;
    const w = Math.round(p.w), kind = p.type === 'normal' ? p.mat : p.type === 'crumble' ? p.mat : p.type;
    const [body, top, dark] = MAT[kind] || MAT[p.mat];
    if (p.type === 'crumble' && isGone(s, i)) {
      // show where it'll come back, so nothing is a surprise
      g.fillStyle = 'rgba(255,255,255,.18)';
      for (let n = 0; n < w; n += 4) g.fillRect(x + n, py, 2, 1);
      return;
    }
    if (p.type === 'crumble' && s.cr[i] !== undefined) x += Math.floor(s.t * 40) % 2 ? 1 : -1;
    if (p.type === 'ground') {
      g.fillStyle = body; g.fillRect(0, py, VIEW_W, VIEW_H - py);
      g.fillStyle = dark;
      for (let n = 0; n < VIEW_W; n += 8) g.fillRect(n + (n % 16 ? 4 : 0), py + 8, 2, 2);
      g.fillStyle = top; g.fillRect(0, py, VIEW_W, 3);
      return;
    }
    const h = p.type === 'spring' ? 4 : 6;
    if (kind === 'cloud') {
      g.fillStyle = dark; g.fillRect(x + 1, py + 4, w - 2, 2);
      g.fillStyle = body; g.fillRect(x, py + 1, w, 3);
      g.fillStyle = top;
      g.fillRect(x + 1, py, w - 2, 1);
      for (let n = 3; n < w - 4; n += 7) g.fillRect(x + n, py - 1, 4, 1);
    } else {
      g.fillStyle = body; g.fillRect(x, py, w, h);
      g.fillStyle = dark; g.fillRect(x, py + h - 1, w, 1);
      if (kind === 'crate' || kind === 'brick' || kind === 'stone') for (let n = 7; n < w; n += 8) g.fillRect(x + n, py + 1, 1, h - 2);
      if (kind === 'brick') for (let n = 3; n < w; n += 8) g.fillRect(x + n, py + 3, 1, 1);
      if (kind === 'girder' || kind === 'iron') for (let n = 2; n < w - 1; n += 5) g.fillRect(x + n, py + 2, 1, 1);
      if (ROCKY[kind]) for (let n = 3; n < w - 1; n += 6) g.fillRect(x + n, py + 2 + (n % 2), 2, 1);
      if (BANDED[kind]) g.fillRect(x + 1, py + 3, w - 2, 1);
      if (kind === 'void' || kind === 'goal') for (let n = 2; n < w - 1; n += 4) g.fillRect(x + n, py + 2 + (n % 3), 1, 1);
      g.fillStyle = top; g.fillRect(x, py, w, 1);
    }
    if (p.type === 'crumble') {
      g.fillStyle = C.black;
      for (let n = 3; n < w - 1; n += 6) g.fillRect(x + n, py + 1 + (n % 3), 1, 3);
    }
    if (p.type === 'ice') {
      g.fillStyle = C.white;
      for (let n = 2; n < w - 2; n += 7) g.fillRect(x + n, py + 2, 2, 1);
    }
    if (p.type === 'spring') {
      g.fillStyle = dark;
      for (let n = 3; n < w - 2; n += 4) g.fillRect(x + n, py - 3, 2, 3);
      g.fillStyle = top; g.fillRect(x + 1, py - 4, w - 2, 1);
    }
    if (p.cp) {
      // a beacon: lit green once it's yours, blinking red until then
      const bx = x + (p.x < WORLD_W / 2 ? 4 : w - 6), on = s.cp >= 0 && plats[s.cp].y >= p.y;
      g.fillStyle = '#9098a8'; g.fillRect(bx + 1, py - 10, 1, 10);
      g.fillStyle = on ? '#58f878' : Math.floor(s.t * 2) % 2 ? '#ff5050' : '#702020';
      g.fillRect(bx, py - 13, 3, 3);
    }
  }
  function drawSigns() {
    // the ground tells you everything: no menu, you just start climbing
    const y = sy(0);
    if (y > VIEW_H + 120) return;
    text('ONLY UP', VIEW_W / 2, y - 92 - 40 * (ui - 1), C.white, 4, 'center');
    text('NO CHECKPOINTS UNTIL ORBIT.', VIEW_W / 2, y - 58 - 30 * (ui - 1), C.white, ui, 'center');
    if (TOUCH) {
      text('HOLD THE ARROWS TO MOVE.', ox + 8, y - 16 - 32 * ui, C.white, ui);
      text('HOLD CROUCH TO DUCK.', ox + 8, y - 16 - 24 * ui, C.white, ui);
      text('TAP JUMP OR ANYWHERE', ox + 8, y - 16 - 16 * ui, C.white, ui);
      text('ELSE TO JUMP. BACK PAUSES.', ox + 8, y - 16 - 8 * ui, C.white, ui);
    } else {
      text('ARROWS OR A D TO MOVE', ox + 8, y - 38, C.white);
      text('HOLD LEFT CTRL OR TAP C TO CROUCH', ox + 8, y - 30, C.white);
      text('SPACE OR W TO JUMP', ox + 8, y - 22, C.white);
      text('ESC PAUSE  M SOUND  F FULLSCREEN', ox + 8, y - 14, C.white);
    }
  }
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function drawHud(z) {
    const m = y => Math.floor(y / 8);
    const hx = TOUCH ? Math.ceil(46 / scale) : 4;   // clear of the launcher's back button
    const row = 4 + 7 * ui;
    text(`HEIGHT ${m(s.y)}M`, hx, 4, C.white, ui);
    text(`BEST ${m(s.best)}M`, hx, row, C.gold, ui);
    text(mmss(s.t), VIEW_W - 12, 4, C.white, ui, 'right');
    text(`FALLS ${s.falls}`, VIEW_W - 12, row, s.falls ? C.red : C.dim, ui, 'right');
    if (FLY) text(flyHold > 0 ? `CHEATS ON: FLY ${Math.round(flySpeed() / 8)} M/S` : 'CHEATS ON: FLY', hx, row + 7 * ui, '#ff5ad1', ui);
    // how far up the tower you are, and your best
    const bx = VIEW_W - 6, by = 4, bh = VIEW_H - 8;
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(bx, by, 3, bh);
    const mark = (y, col) => { g.fillStyle = col; g.fillRect(bx - 1, by + bh - 2 - Math.round(Math.min(1, y / LEVEL.top) * (bh - 2)), 5, 2); };
    mark(s.best, C.gold); mark(s.y, C.white);
    if (banner > 0) text(z.name, VIEW_W / 2, 40, C.white, 2, 'center');
    if (fellText > 0 && Math.floor(fellText * 5) % 5) text(`FELL ${m(fellBy)}M`, VIEW_W / 2, 58, C.red, 2, 'center');
    if (backText > 0 && Math.floor(backText * 5) % 5) text('BACK TO THE CHECKPOINT', VIEW_W / 2, 58, C.red, ui, 'center');
    else if (cpText > 0) text('CHECKPOINT', VIEW_W / 2, banner > 0 ? 58 : 40, '#58f878', 2, 'center');
    if (touchUI) drawButtons();
  }
  function drawButtons() {
    // the rects are in CSS pixels; the canvas is low-res, so divide by scale
    const bt = buttons();
    const box = (r, held, label) => {
      const x = Math.round(r.x / scale), y = Math.round(r.y / scale), w = Math.round(r.w / scale), h = Math.round(r.h / scale);
      g.fillStyle = held ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.35)'; g.fillRect(x, y, w, h);
      g.fillStyle = held ? C.white : 'rgba(255,255,255,.6)';
      g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
      let size = label.length > 1 ? ui : 2 * ui;
      if (size > 1 && textW(label, size) > w - 4) size = 1;   // CROUCH at double size is too wide on a sideways phone
      text(label, x + w / 2, y + h / 2 - 2.5 * size, C.white, size, 'center');
    };
    box(bt.left, touching('left'), '<');
    box(bt.right, touching('right'), '>');
    box(bt.crouch, touching('crouch'), 'CROUCH');
    box(bt.jump, touching('jump'), 'JUMP');
  }
  function panel(h) {
    g.fillStyle = C.panel; g.fillRect(0, 0, VIEW_W, VIEW_H);
    return Math.floor((VIEW_H - h) / 2);
  }
  // which tappable line of the pause screen a tap at low-res height ly hits
  // the panel's lines: the first starts 28 below the title, then one every 10 (or 20 with doubled text)
  const lineY = (top, n) => top + 28 + n * 10 * ui;
  function pauseLineAt(ly) {
    const top = Math.floor((VIEW_H - 70 * ui) / 2), mid = n => lineY(top, n) + 2.5 * ui;
    if (Math.abs(ly - mid(2)) <= 5 * ui) return 'reset';
    if (Math.abs(ly - mid(3)) <= 5 * ui) return 'sound';
    return null;
  }
  function drawPause() {
    const y = panel(70 * ui), cx = VIEW_W / 2;
    text('PAUSED', cx, y, C.white, 3, 'center');
    if (TOUCH) {
      text('TAP TO KEEP CLIMBING', cx, lineY(y, 0), C.white, ui, 'center');
      text('BACK AGAIN TO LEAVE', cx, lineY(y, 1), C.dim, ui, 'center');
      text(confirmReset ? 'TAP AGAIN TO CONFIRM' : 'TAP HERE TO RESTART', cx, lineY(y, 2), confirmReset ? C.red : C.white, ui, 'center');
      text(muted ? 'SOUND OFF  TAP HERE' : 'SOUND ON  TAP HERE', cx, lineY(y, 3), C.white, ui, 'center');
      return;
    }
    text('ENTER KEEP CLIMBING', cx, y + 28, C.white, 1, 'center');
    if (inFrame) text('ESC BACK TO THE ARCADE  YOUR CLIMB IS SAVED', cx, y + 38, C.dim, 1, 'center');
    text(confirmReset ? 'PRESS R AGAIN TO START AGAIN FROM THE GROUND' : 'R START AGAIN', cx, y + 48, confirmReset ? C.red : C.dim, 1, 'center');
    text(muted ? 'M SOUND IS OFF' : 'M SOUND IS ON', cx, y + 58, C.dim, 1, 'center');
  }
  const drawnAt = new Uint32Array(plats.length); let drawStamp = 0;
  function draw() {
    if (ending && ending.t >= SUCK) return drawEnding();
    const z = zoneAt(LEVEL, s.y);
    drawSky();
    drawScenery();
    drawSigns();
    drawWalls();
    const k0 = Math.floor((cam - 32) / 64), k1 = Math.floor((cam + VIEW_H + 32) / 64);
    drawStamp++;
    for (let k = k0; k <= k1; k++) for (const i of LEVEL.buckets[k] || []) if (drawnAt[i] !== drawStamp) { drawnAt[i] = drawStamp; drawPlatform(plats[i], i); }
    drawNotes();
    drawReplica();
    drawWind(physicsZone(LEVEL, s));   // the wind that's actually pushing you
    for (const p of parts) { g.fillStyle = p.c; g.fillRect(Math.round(p.x) + ox, sy(p.y), 1, 1); }
    // round relative to a moving platform, so the player doesn't jitter against it
    const under = s.on >= 0 && plats[s.on].move ? platX(plats[s.on], rt) : 0;
    if (ending) { drawPhoenix(1 + (ending.t / SUCK) ** 2 * 3); drawSucked(); }   // in front of the tower now
    else drawPlayer(Math.round(under) + Math.round(rx - under) + ox, sy(ry) - PH);
    if (!ending) drawHud(z);
    if (paused) drawPause();
  }

  // ---------- signs left by the one who climbed before you ----------
  // Each hangs over the first still platform at its height. They get lonelier on the way up. The one in the storm
  // flickers. The replica you meet in empty space wrote them all, and the last one waits on the top platform.
  const NOTES = [
    [1190, "HEY. YOU CAN STOP. YOU DON'T HAVE TO END LIKE ME.", 'storm'],
    [2000, 'I MADE IT TO THE MOON!'],
    [5000, 'MARS. STILL GOING.'],
    [8500, 'DAY 40? I STOPPED COUNTING.'],
    [11500, 'MY LEGS ARE SO HEAVY HERE.'],
    [14500, 'THE RINGS ARE BEAUTIFUL. I WISH SOMEONE ELSE COULD SEE THEM.'],
    [17500, 'I KEEP HEARING FOOTSTEPS BEHIND ME.'],
    [20500, 'IS ANYONE ELSE UP HERE?'],
    [23500, 'EARTH IS JUST A DOT NOW.'],
    [26500, 'I THINK SOMEONE IS FOLLOWING ME. I HOPE SO.'],
    [30000, 'LAST LIGHT FROM THE SUN. AFTER THIS, NOTHING.'],
    [34000, "IT'S SO QUIET OUT HERE."],
    [38500, "YOU SAW ME, DIDN'T YOU?"],
    [42500, "I'LL GO AHEAD. I'LL WAIT FOR YOU AT THE TOP."],
    [47000, "ALMOST THERE. DON'T LOOK BACK."],
    [Infinity, 'I WAITED FOR YOU.', 'top'],
  ].map(([m, msg, kind]) => {
    const i = m === Infinity ? plats.length - 1 : plats.findIndex(p => p.y >= m * 8 && !p.move && (p.type === 'normal'));
    const lines = [];   // wrap at about 30 letters
    for (const word of msg.split(' ')) {
      if (lines.length && (lines[lines.length - 1] + ' ' + word).length <= 30) lines[lines.length - 1] += ' ' + word;
      else lines.push(word);
    }
    return { i, lines, kind };
  });
  function drawNotes() {
    for (const n of NOTES) {
      const p = plats[n.i], py = sy(p.y);
      if (py < -20 || py > VIEW_H + 60) continue;
      if (n.kind === 'storm' && hash(Math.floor(s.t * 9)) < 0.18) continue;   // it flickers, like a bad signal
      const wide = Math.max(...n.lines.map(l => textW(l))), cx = Math.max(2 + wide / 2, Math.min(WORLD_W - 2 - wide / 2, p.x + p.w / 2));
      const col = n.kind === 'storm' ? '#ff7b7b' : n.kind === 'top' ? C.gold : '#c8c8d8';
      n.lines.forEach((l, k) => text(l, ox + cx, py - 10 - (n.lines.length - k) * 7, col, 1, 'center'));
    }
  }

  // ---------- the ending ----------
  // 0-5 s pulled into Phoenix A, 5-9 s the wormhole, 9-39 s you, from outside the wall, floating in empty space
  // (the last 2 s you vanish), then the credits roll and the end card stays.
  const SUCK = 5, HOLE = 9, WATCH = HOLE + 30, CREDITS = [
    ['ONLY UP', 3, C.white], null, null, ['MADE BY', 1, C.dim], null, ['ZIXIAO XU', 2, C.gold],
  ];
  const CREDIT_GAP = 14, CREDIT_SPEED = 14;
  function creditsEnd() { return WATCH + (VIEW_H + CREDITS.length * CREDIT_GAP) / CREDIT_SPEED / 2 + 4; }
  function endingKey() {
    if (!ending || ending.t > creditsEnd()) return fresh();
    if (ending.t > WATCH) ending.t = creditsEnd() + 0.01;   // skip the rest of the credits
  }
  function drawSucked() {
    const e = ending, k = Math.min(1, e.t / SUCK), spin = k * k * 14;
    const cx = VIEW_W / 2, cy = Math.max(30, sy(BH_Y));
    const px = ox + e.x + PW / 2, py = sy(e.y) - PH / 2;
    const d = 1 - k * k, x = cx + (px - cx) * d * Math.cos(spin) - (py - cy) * d * Math.sin(spin) * 0.4;
    const y = cy + (py - cy) * d * Math.cos(spin) + (px - cx) * d * Math.sin(spin) * 0.4;
    if (k < 0.97) drawSprite(Math.round(x - PW / 2), Math.round(y - PH / 2), 'fall', Math.floor(e.t * 6) % 2 ? 1 : -1, Math.max(0, (k - 0.75) * 4));
    // the light from everything else falling in
    g.fillStyle = '#f8c838';
    for (let n = 0; n < 40; n++) {
      const th = n * 2.4 + e.t * 2, rr = ((hash(n) * 200 - e.t * 60 * (1 + hash(n + 1))) % 200 + 200) % 200;
      g.fillRect(Math.round(cx + Math.cos(th) * rr), Math.round(cy + Math.sin(th) * rr * 0.6), 1, 1);
    }
    if (e.t > SUCK - 1.2) { g.fillStyle = `rgba(0,0,0,${Math.min(1, (e.t - (SUCK - 1.2)) / 1.2)})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
  }
  const WORM = ['#7f5af0', '#2cb67d', '#7fd7ff', '#ffffff', '#ff5ad1', '#f8c838'];
  function ringAt(cx, cy, r, col) {   // a square-ish pixel ring
    g.fillStyle = col;
    for (let a = 0; a < 64; a++) { const th = a / 64 * Math.PI * 2; g.fillRect(Math.round(cx + Math.cos(th) * r * 1.3), Math.round(cy + Math.sin(th) * r), 2, 2); }
  }
  function drawEnding() {
    const e = ending, t = e.t, cx = VIEW_W / 2, cy = VIEW_H / 2;
    g.fillStyle = '#000'; g.fillRect(0, 0, VIEW_W, VIEW_H);
    if (t < HOLE) {   // the wormhole: rings rushing past, you tumbling in the middle
      const u = t - SUCK;
      for (let n = 0; n < 12; n++) {
        const r = ((u * 70 + n * 16) % 192) * (0.4 + u / 8);
        ringAt(cx, cy, r, WORM[(n + Math.floor(u * 4)) % WORM.length]);
      }
      drawSprite(Math.round(cx - PW / 2), Math.round(cy - PH / 2), Math.floor(u * 4) % 2 ? 'up' : 'fall', Math.floor(u * 3) % 2 ? 1 : -1);
      if (t > HOLE - 0.5) { g.fillStyle = `rgba(255,255,255,${1 - (HOLE - t) / 0.5})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
      return;
    }
    if (t < WATCH + 1) {
      // The same scene as a quarter of the way into empty space, from the other side: a climber stands on that
      // platform looking out, and you are the one floating outside the right wall. You watch them, then you drift
      // away to the right and come apart, the way the other you did.
      const w = t - HOLE, P = plats[QUARTER_PLAT], camWas = cam, rtWas = rt;
      cam = Math.round(Math.max(-16, P.y - VIEW_H * 0.35) - padBottom());
      rt = s.t + w;   // the moving platforms keep moving
      drawSky(); drawScenery(); drawWalls();
      const k0 = Math.floor((cam - 32) / 64), k1 = Math.floor((cam + VIEW_H + 32) / 64);
      drawStamp++;
      for (let k = k0; k <= k1; k++) for (const i of LEVEL.buckets[k] || []) if (drawnAt[i] !== drawStamp) { drawnAt[i] = drawStamp; drawPlatform(plats[i], i); }
      drawNotes();
      // the climber, looking out at you
      const climberX = ox + Math.round(P.x + P.w / 2 - PW / 2);
      drawSprite(climberX, sy(P.y) - PH, 'idle', 1);
      // you, where the other you floated
      const outside = VIEW_W - (ox + WORLD_W + 8) >= 22, x0 = outside ? ox + WORLD_W + 8 + 10 : ox + WORLD_W - 12;
      const x = Math.round(x0 + (w > 22 ? (w - 22) * 14 : 0)), y = sy(P.y + 26) - PH + Math.round(Math.sin(w * 1.6) * 2);
      const gone = w > 27 ? (w - 27) / 2.5 : 0;
      if (gone < 1) drawSprite(x, y, w > 22 ? 'fall' : 'idle', w > 22 ? 1 : -1, gone);
      if (gone > 0 && !e.faded) { e.faded = true; beep(523, 2.2, -260, 0.05, 'sine'); setTimeout(() => beep(392, 2.4, -200, 0.035, 'sine'), 700); }
      // one line, typed out slowly, gone again before you drift away
      const LINE = 'YOU WENT AS HIGH AS ANYONE CAN GO.', shown = Math.floor(Math.max(0, w - 5) * 3);
      if (w > 5 && w < 21) {
        const fade = w > 19 ? (21 - w) / 2 : 1, lx = ox + Math.round(WORLD_W / 2) - Math.floor(textW(LINE) / 2);
        text(LINE.slice(0, shown), lx, Math.min(VIEW_H - 12, sy(P.y) + 30), `rgba(200,200,216,${fade})`, 1, 'left', false);
      }
      cam = camWas; rt = rtWas;
      if (w < 0.6) { g.fillStyle = `rgba(255,255,255,${1 - w / 0.6})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
      return;
    }
    // the credits roll up, then the end card stays
    const c = t - WATCH - 1;
    if (t <= creditsEnd()) {
      CREDITS.forEach((l, i) => { if (l) text(l[0], cx, Math.round(VIEW_H + i * CREDIT_GAP - c * CREDIT_SPEED), l[2], l[1], 'center'); });
      if (Math.round(VIEW_H + (CREDITS.length - 1) * CREDIT_GAP - c * CREDIT_SPEED) > cy - 10) return;
    }
    const top = cy - 40;
    text('ONLY UP', cx, top, C.white, 3, 'center');
    text('MADE BY ZIXIAO XU', cx, top + 22, C.gold, ui, 'center');
    text(`TIME ${mmss(s.t)}   FALLS ${s.falls}`, cx, top + 40, C.white, ui, 'center');
    if (bestTime) text(`BEST TIME ${mmss(bestTime)}`, cx, top + 50, C.gold, ui, 'center');
    if (FLY) text('CHEATS ON: NOT SAVED', cx, top + 60, '#ff5ad1', ui, 'center');
    text(TOUCH ? 'TAP TO CLIMB AGAIN' : 'ENTER CLIMB AGAIN' + (inFrame ? '  ESC BACK TO THE ARCADE' : ''), cx, top + 76, C.dim, ui, 'center');
  }

  // ---------- main loop ----------
  function resize() {
    // Fill the whole window. At least the tower's full width and 240 rows always fit, and any screen shape just
    // shows more around them, so the jumps are the same everywhere. Whole-number scaling keeps every pixel the same size.
    const raw = Math.min(innerWidth / WORLD_W, innerHeight / 240);
    scale = raw >= 2 ? Math.floor(raw) : raw;
    ui = TOUCH && scale < 2 ? 2 : 1;
    VIEW_W = Math.ceil(innerWidth / scale); VIEW_H = Math.ceil(innerHeight / scale);
    ox = Math.floor((VIEW_W - WORLD_W) / 2);
    cv.width = VIEW_W; cv.height = VIEW_H;
    cv.style.width = VIEW_W * scale + 'px'; cv.style.height = VIEW_H * scale + 'px';
  }
  let last = 0, acc = 0;
  // Smooth motion on any screen: physics moves in 1/120 s ticks, but a screen frame rarely ends exactly on a tick
  // (60 Hz gets 1, 2 or 3 ticks a frame, 144 Hz 0, 1 or 2). The player and moving platforms are drawn part of the way
  // between the last two ticks, by how far into the next tick this frame is, so they move evenly. Only the picture
  // changes, never the physics.
  const before = { s: null, x: 0, y: 0 };   // the player one tick ago (s: which state it belongs to)
  let rx = 0, ry = 0, rt = 0;               // where the player is drawn, and the time platforms are drawn at
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    // volume buttons are controls only while actually climbing with the phone sideways
    const climbing = !paused && !s.won && document.visibilityState === 'visible';
    setVolumeKeys(climbing && innerWidth > innerHeight);
    setEdgeLock(climbing);
    if (!paused && !s.won) {
      acc += dt;
      while (acc >= STEP && !s.won) { acc -= STEP; before.s = s; before.x = s.x; before.y = s.y; tick(); }
    }
    // a new or loaded climb has no tick before it yet, and paused or won holds still: draw it exactly where it is
    const k = before.s === s && !paused && !s.won ? Math.min(1, acc / STEP) : 1;
    rx = before.s === s ? before.x + (s.x - before.x) * k : s.x;
    ry = before.s === s ? before.y + (s.y - before.y) * k : s.y;
    rt = s.t - (1 - k) * STEP;
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy -= p.g * dt; p.life -= dt; }
    parts = parts.filter(p => p.life > 0);
    if (!paused) { banner = Math.max(0, banner - dt); fellText = Math.max(0, fellText - dt); cpText = Math.max(0, cpText - dt); backText = Math.max(0, backText - dt); stepReplica(dt); }
    if (ending) ending.t += dt;
    updateCamera(dt);
    draw();
    requestAnimationFrame(frame);
  }

  addEventListener('resize', resize);
  resize();
  load();
  last = performance.now();
  requestAnimationFrame(frame);
})();
