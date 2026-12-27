/* =====================================================================
 * 에테리아 연대기: 잔불의 성배 — engine.js
 * 게임 루프 · 입력 · 플레이어 · 전투 · 적 AI · 보스 패턴 · 상호작용 · 세이브 · 렌더
 * ===================================================================== */
(function () {
  const RPG = window.RPG, S = RPG.Sprites, A = RPG.Audio, W = RPG.World;
  const TILE = 32;
  const TAU = Math.PI * 2;
  const E = {};
  const G = {
    state: 'boot', areaId: null, area: null, spawnKey: null,
    player: null, enemies: [], projectiles: [], particles: [], floaters: [], effects: [], zones: [], pickups: [], traps: [],
    timers: [], ambient: [], cam: { x: 0, y: 0, shake: 0, sx: 0, sy: 0 },
    view: { w: 576, h: 360, zoom: 2.5, cssW: 1440, cssH: 900 },
    time: 0, realTime: 0, hitstop: 0, slowmo: 0, fade: 0,
    flags: null, quests: null, stats: { kills: 0, deaths: 0, savedAt: 0 }, settings: { muted: false },
    boss: null, bossSpawning: 0, nearInteract: null, dialog: null, shop: null, lastShopMsg: null,
    input: { keys: {}, mv: { x: 0, y: 0 }, joystick: { x: 0, y: 0, active: false }, mouse: { sx: 0, sy: 0, wx: 0, wy: 0, active: false, t: 0 }, attackQueued: false, kQueued: false, lQueued: false, dodgeQueued: false, interactQueued: false, aimAngle: 0, potCds: { hp: 0, mp: 0 } },
    title: { t: 0, embers: [], stars: [], shooting: [] },
    uid: 1, autosaveT: 0, lastGoldSfx: 0, timersPaused: false
  };
  RPG.Game = G;
  RPG.Engine = E;

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const now = () => performance.now() / 1000;
  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  /* =====================================================================
   * 뷰 / 캔버스
   * ===================================================================== */
  let canvas = null, ctx = null;
  E.setupCanvas = function () {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    E.resize();
    window.addEventListener('resize', E.resize);
  };
  E.resize = function () {
    if (!canvas) return;
    const cw = window.innerWidth, ch = window.innerHeight;
    // internal zoom
    let zoom;
    if (cw <= 720) zoom = 1.5;             // mobile portrait
    else if (cw <= 1100) zoom = 2;
    else zoom = Math.round(Math.min(cw / 600, ch / 380) * 2) / 2;
    zoom = clamp(zoom, 1.5, 3);
    const w = Math.ceil(cw / zoom), h = Math.ceil(ch / zoom);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    G.view.w = w; G.view.h = h; G.view.zoom = zoom; G.view.cssW = cw; G.view.cssH = ch;
    if (ctx) ctx.imageSmoothingEnabled = false;
  };

  /* =====================================================================
   * 입력
   * ===================================================================== */
  E.bindInput = function () {
    window.addEventListener('keydown', (ev) => {
      const k = ev.code;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) ev.preventDefault();
      if (ev.repeat) { G.input.keys[k] = true; return; }
      G.input.keys[k] = true;
      E.onKeyPress(k, ev);
    });
    window.addEventListener('keyup', (ev) => { G.input.keys[ev.code] = false; });
    window.addEventListener('blur', () => { G.input.keys = {}; G.input.joystick.x = 0; G.input.joystick.y = 0; });
    if (canvas) {
      canvas.addEventListener('mousemove', (ev) => {
        const r = canvas.getBoundingClientRect();
        G.input.mouse.sx = ev.clientX - r.left; G.input.mouse.sy = ev.clientY - r.top;
        G.input.mouse.active = true; G.input.mouse.t = G.realTime;
      });
      canvas.addEventListener('mousedown', (ev) => {
        if (ev.button !== 0) return;
        if (G.state !== 'playing') return;
        const r = canvas.getBoundingClientRect();
        G.input.mouse.sx = ev.clientX - r.left; G.input.mouse.sy = ev.clientY - r.top;
        G.input.mouse.active = true; G.input.mouse.t = G.realTime;
        E.updateMouseWorld();
        G.input.attackQueued = true;
        ev.preventDefault();
      });
      canvas.addEventListener('touchstart', (ev) => { if (G.state === 'title') E.onFirstGesture(); }, { passive: true });
      canvas.addEventListener('pointerdown', () => E.onFirstGesture(), { once: false, passive: true });
    }
  };
  E.updateMouseWorld = function () {
    const m = G.input.mouse;
    m.wx = G.cam.x + m.sx / G.view.zoom; m.wy = G.cam.y + m.sy / G.view.zoom;
  };
  E.onFirstGesture = function () {
    if (E._gestured) return; E._gestured = true;
    A.resume();
    if (G.state === 'title') A.setBgm('title');
  };
  E.onKeyPress = function (k, ev) {
    const st = G.state;
    E.onFirstGesture();
    if (st === 'playing') {
      if (k === 'KeyJ' || k === 'Space') G.input.attackQueued = true;
      else if (k === 'KeyK') G.input.kQueued = true;
      else if (k === 'KeyL') G.input.lQueued = true;
      else if (k === 'ShiftLeft' || k === 'ShiftRight') G.input.dodgeQueued = true;
      else if (k === 'KeyE') G.input.interactQueued = true;
      else if (k === 'KeyI') E.openInventory();
      else if (k === 'KeyM') E.toggleMute();
      else if (k === 'Digit1') E.usePotion('hp');
      else if (k === 'Digit2') E.usePotion('mp');
      else if (k === 'Tab') E.openMap();
      else if (k === 'Escape') E.openPause();
    } else if (st === 'dialog') {
      if (k === 'Escape') E.closeDialog();
      else if (/^Digit[1-9]$/.test(k)) E.chooseDialog(parseInt(k.slice(5), 10) - 1);
      else if (k === 'KeyE' || k === 'Space' || k === 'Enter') E.chooseDialog(0);
    } else if (st === 'shop' || st === 'inventory' || st === 'map' || st === 'pause') {
      if (k === 'Escape' || k === 'Tab' && st === 'map' || k === 'KeyI' && st === 'inventory') E.closeOverlay();
    } else if (st === 'classSelect') {
      if (k === 'Digit1') E.chooseClass('paladin');
      else if (k === 'Digit2') E.chooseClass('ranger');
      else if (k === 'Digit3') E.chooseClass('mage');
      else if (k === 'Escape') E.showTitle();
    } else if (st === 'intro') {
      if (k === 'Enter' || k === 'Space' || k === 'KeyE') E.beginAdventure();
    } else if (st === 'dead') {
      if (k === 'Enter' || k === 'Space') E.respawnPlayer();
    } else if (st === 'victory') {
      if (k === 'Enter') E.continueExploring();
    } else if (st === 'title') {
      if (k === 'Enter') E.newGame();
      else if (k === 'KeyC' && E.hasSave()) E.continueGame();
    }
  };

  function readMove() {
    const K = G.input.keys;
    let x = 0, y = 0;
    if (K.KeyA || K.ArrowLeft) x -= 1;
    if (K.KeyD || K.ArrowRight) x += 1;
    if (K.KeyW || K.ArrowUp) y -= 1;
    if (K.KeyS || K.ArrowDown) y += 1;
    const j = G.input.joystick;
    if (j.active) { x += j.x; y += j.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    G.input.mv.x = x; G.input.mv.y = y;
    return len > 0.01;
  }

  /* =====================================================================
   * 플레이어 · 스탯 · 레벨 · 세이브
   * ===================================================================== */
  E.xpNeeded = (lvl) => 50 + (lvl - 1) * 45;

  E.newPlayer = function (clsId) {
    const C = RPG.CLASSES[clsId];
    return {
      cls: clsId, x: 0, y: 0, r: 9, dir: 'down', aimX: 0, aimY: 1, moving: false, animT: 0,
      level: 1, xp: 0, hp: C.hp, mp: C.mp, stam: 100,
      gold: 30, potions: { hp: 3, mp: 1 },
      equipment: { weapon: C.weapon, armor: 'a_1', relic: null },
      owned: { [C.weapon]: true, a_1: true },
      attackCd: 0, attackAnim: 0, attackKind: '', combo: 0, comboT: 0,
      rollT: 0, rollCd: 0, rollX: 0, rollY: 0, iframeT: 0, hurtFlash: 0, hitFlash: 0,
      skillCd: { k: 0, l: 0 }, buffs: { oath: 0, rangerBuff: 0 }, potCd: { hp: 0, mp: 0 },
      dead: false, playTime: 0, kx: 0, ky: 0, stepT: 0
    };
  };

  E.getStats = function (p) {
    const C = RPG.CLASSES[p.cls];
    const s = {
      maxHp: C.hp + (p.level - 1) * 12, maxMp: C.mp + (p.level - 1) * 7,
      atk: C.atk + (p.level - 1) * 2, def: C.def + (p.level - 1) * 1,
      spd: C.spd, crit: C.crit, critMult: C.critMult, mpRegen: C.mpRegen * (1 + (p.level - 1) * 0.04),
      cdr: 0, aspd: 0, staRegenPct: 0, lifeOnKill: 0, skillPower: 0, spdPct: 0
    };
    for (const slot of ['weapon', 'armor', 'relic']) {
      const id = p.equipment[slot];
      if (!id) continue;
      const st = RPG.ITEMS[id].stats || {};
      s.atk += st.atk || 0; s.def += st.def || 0; s.maxHp += st.hp || 0; s.maxMp += st.mp || 0;
      s.crit += st.crit || 0; s.aspd += st.aspd || 0; s.cdr += st.cdr || 0;
      s.staRegenPct += st.staRegenPct || 0; s.lifeOnKill += st.lifeOnKill || 0; s.skillPower += st.skillPower || 0; s.spdPct += st.spdPct || 0;
    }
    s.spd = Math.round(C.spd * (1 + s.spdPct));
    s.crit = Math.min(0.6, s.crit);
    s.cdr = Math.min(0.4, s.cdr);
    return s;
  };
  E.clampVitals = function () {
    const p = G.player, s = E.getStats(p);
    p.hp = Math.min(p.hp, s.maxHp); p.mp = Math.min(p.mp, s.maxMp);
  };

  E.newFlags = () => ({ shards: { forest: false, catacombs: false, citadel: false }, defeated: {}, chests: {}, jars: {}, sealOpen: false, talked: {}, endingSeen: false });
  E.newQuests = () => ({ main: { active: false }, goblin: { state: 'none', progress: 0 }, herb: { state: 'none', progress: 0 } });
  E.shardCount = () => { const s = G.flags.shards; return (s.forest ? 1 : 0) + (s.catacombs ? 1 : 0) + (s.citadel ? 1 : 0); };

  E.serialize = function () {
    const p = G.player;
    return {
      v: 1, cls: p.cls, level: p.level, xp: p.xp, hp: Math.round(p.hp), mp: Math.round(p.mp), gold: p.gold,
      potions: { hp: p.potions.hp, mp: p.potions.mp }, equipment: Object.assign({}, p.equipment), owned: Object.keys(p.owned),
      area: G.areaId, spawnKey: G.spawnKey, x: Math.round(p.x), y: Math.round(p.y),
      quests: JSON.parse(JSON.stringify(G.quests)), flags: JSON.parse(JSON.stringify(G.flags)),
      stats: { kills: G.stats.kills, deaths: G.stats.deaths, playTime: Math.round(p.playTime) },
      settings: { muted: G.settings.muted }, savedAt: Date.now()
    };
  };
  E.saveGame = function (silent) {
    if (!G.player) return false;
    try {
      localStorage.setItem(RPG.SAVE_KEY, JSON.stringify(E.serialize()));
      G.stats.savedAt = Date.now();
      if (!silent) { RPG.UI && RPG.UI.toast('게임을 저장했습니다.', 'info'); A.sfx('uiBuy'); }
      return true;
    } catch (e) { if (!silent) RPG.UI && RPG.UI.toast('저장에 실패했습니다.', 'bad'); return false; }
  };
  E.hasSave = function () {
    try { const raw = localStorage.getItem(RPG.SAVE_KEY); if (!raw) return false; const d = JSON.parse(raw); return d && d.v === 1 && RPG.CLASSES[d.cls]; } catch (e) { return false; }
  };
  E.readSave = function () { try { return JSON.parse(localStorage.getItem(RPG.SAVE_KEY)); } catch (e) { return null; } };

  E.applySave = function (d) {
    const p = E.newPlayer(d.cls);
    p.level = clamp(d.level || 1, 1, 12); p.xp = d.xp || 0; p.gold = d.gold || 0;
    p.potions = { hp: (d.potions && d.potions.hp) || 0, mp: (d.potions && d.potions.mp) || 0 };
    p.equipment = Object.assign({ weapon: RPG.CLASSES[d.cls].weapon, armor: 'a_1', relic: null }, d.equipment || {});
    p.owned = {}; (d.owned || []).forEach(id => { if (RPG.ITEMS[id]) p.owned[id] = true; });
    p.playTime = (d.stats && d.stats.playTime) || 0;
    const st = E.getStats(p);
    p.hp = clamp(d.hp || st.maxHp, 1, st.maxHp); p.mp = clamp(d.mp || st.maxMp, 0, st.maxMp);
    G.player = p;
    G.flags = Object.assign(E.newFlags(), d.flags || {});
    G.flags.shards = Object.assign({ forest: false, catacombs: false, citadel: false }, (d.flags && d.flags.shards) || {});
    G.quests = Object.assign(E.newQuests(), d.quests || {});
    G.stats.kills = (d.stats && d.stats.kills) || 0;
    G.stats.deaths = (d.stats && d.stats.deaths) || 0;
    G.settings.muted = !!(d.settings && d.settings.muted);
    A.setMuted(G.settings.muted);
    const areaId = RPG.MAPS[d.area] ? d.area : 'village';
    return { areaId: areaId, spawnKey: d.spawnKey || 'default', x: d.x, y: d.y };
  };

  /* =====================================================================
   * 상태 전환 / 시작 흐름
   * ===================================================================== */
  E.setState = function (s) {
    G.state = s;
    if (RPG.UI && RPG.UI.onStateChange) RPG.UI.onStateChange(s);
  };
  E.boot = function () {
    S.init();
    E.setupCanvas();
    E.bindInput();
    G.flags = E.newFlags(); G.quests = E.newQuests();
    initTitle();
    if (RPG.UI && RPG.UI.init) RPG.UI.init();
    E.showTitle();
    requestAnimationFrame(frame);
  };
  E.showTitle = function () {
    G.boss = null; if (RPG.UI && RPG.UI.hideBoss) RPG.UI.hideBoss();
    E.setState('title');
    A.setBgm(G.state === 'title' && E._gestured ? 'title' : null);
    if (RPG.UI && RPG.UI.showTitle) RPG.UI.showTitle(E.hasSave());
  };
  E.newGame = function () {
    E.onFirstGesture();
    A.sfx('ui');
    E.setState('classSelect');
    if (RPG.UI && RPG.UI.showClassSelect) RPG.UI.showClassSelect();
  };
  E.chooseClass = function (cls) {
    if (!RPG.CLASSES[cls]) return;
    E.onFirstGesture();
    A.sfx('uiBuy');
    G.player = E.newPlayer(cls);
    G.flags = E.newFlags(); G.quests = E.newQuests(); G.stats = { kills: 0, deaths: 0, savedAt: 0 };
    E.setState('intro');
    if (RPG.UI && RPG.UI.showIntro) RPG.UI.showIntro(cls);
  };
  E.beginAdventure = function () {
    if (!G.player) return;
    E.onFirstGesture();
    A.sfx('portal');
    if (RPG.UI && RPG.UI.hideStartScreens) RPG.UI.hideStartScreens();
    E.enterArea('village', 'default');
    E.setState('playing');
    E.saveGame(true);
    if (RPG.UI && RPG.UI.toast) RPG.UI.toast('촌장 엘드린을 찾아가 이야기를 들어보자. (E)', 'info');
  };
  E.continueGame = function () {
    E.onFirstGesture();
    const d = E.readSave();
    if (!d) { A.sfx('deny'); return; }
    A.sfx('uiBuy');
    if (RPG.UI && RPG.UI.hideStartScreens) RPG.UI.hideStartScreens();
    const pos = E.applySave(d);
    E.enterArea(pos.areaId, pos.spawnKey, { x: pos.x, y: pos.y, silent: true });
    E.setState('playing');
    if (RPG.UI && RPG.UI.toast) RPG.UI.toast('모험을 이어갑니다.', 'info');
  };
  E.toTitle = function () {
    if (RPG.UI && RPG.UI.hideOverlays) RPG.UI.hideOverlays();
    if (RPG.UI && RPG.UI.hideStartScreens) RPG.UI.hideStartScreens();
    E.showTitle();
  };
  E.toggleMute = function () {
    G.settings.muted = A.toggleMute();
    if (RPG.UI && RPG.UI.setMuted) RPG.UI.setMuted(G.settings.muted);
    if (RPG.UI && RPG.UI.toast) RPG.UI.toast(G.settings.muted ? '소리 꺼짐' : '소리 켜짐', 'info');
    if (G.player) E.saveGame(true);
  };

  /* =====================================================================
   * 지역 진입 / 스폰
   * ===================================================================== */
  E.clearTransient = function () {
    G.enemies.length = 0; G.projectiles.length = 0; G.particles.length = 0; G.floaters.length = 0;
    G.effects.length = 0; G.zones.length = 0; G.pickups.length = 0; G.traps.length = 0; G.timers.length = 0;
    G.ambient.length = 0; G.boss = null; G.nearInteract = null; G.input.attackQueued = G.input.kQueued = G.input.lQueued = G.input.dodgeQueued = G.input.interactQueued = false;
    if (RPG.UI && RPG.UI.hideBoss) RPG.UI.hideBoss();
  };

  E.enterArea = function (areaId, spawnKey, opts) {
    opts = opts || {};
    const def = RPG.MAPS[areaId];
    if (!def) return;
    G.areaId = areaId; G.spawnKey = spawnKey || Object.keys(def.spawns)[0];
    G.area = W.build(areaId, G.flags);
    E.clearTransient();
    G.bossSpawning = 0;
    // enemies
    for (const e of def.enemies) spawnEnemy(e.type, e.x * TILE, e.y * TILE, { home: true });
    // player position
    const p = G.player;
    const sp = W.spawnPos(areaId, G.spawnKey);
    p.x = opts.x !== undefined ? opts.x : sp.x; p.y = opts.y !== undefined ? opts.y : sp.y;
    if (W.blocked(G.area, p.x, p.y, p.r)) { if (W.blocked(G.area, sp.x, sp.y, p.r)) { p.x = G.area.w * 16; p.y = G.area.h * 16; } else { p.x = sp.x; p.y = sp.y; } }
    p.rollT = 0; p.kx = 0; p.ky = 0;
    // camera snap
    G.cam.x = 0; G.cam.y = 0; updateCamera(0, true);
    // audio
    A.setBgm(def.music);
    if (RPG.UI) {
      if (RPG.UI.setArea) RPG.UI.setArea(areaId);
      if (RPG.UI.showBanner && !opts.silent) RPG.UI.showBanner(def.name, def.en + ' — ' + (RPG.AREA_SUBTITLE[areaId] || ''));
    }
    if (!opts.silent) E.saveGame(true);
  };

  function makeEnemy(def, x, y, opts) {
    opts = opts || {};
    const e = {
      uid: G.uid++, def: def, isBoss: !!opts.boss, x: x, y: y, homeX: opts.home ? x : (opts.hx !== undefined ? opts.hx : x), homeY: opts.home ? y : (opts.hy !== undefined ? opts.hy : y),
      r: def.r || 10, hp: def.hp, maxHp: def.hp, atk: def.atk, defV: def.def, spd: def.spd,
      xp: def.xp, gold: def.gold, sprite: def.sprite, name: def.name,
      face: 1, animT: Math.random() * 4, state: 'idle', stateT: 0, cd: rand(0.4, 1.2), aggro: false,
      burnT: 0, burnTick: 0, burnBy: 0, slowT: 0, rootT: 0, stunT: 0, poisonT: 0, poisonTick: 0, poisonDmg: 0,
      kx: 0, ky: 0, hitFlash: 0, dead: false, invuln: 0, z: 0,
      faceDx: 1, faceDy: 0, ownerId: opts.ownerId || 0, isMinion: !!opts.minion, phase: 1,
      ai: { state: 'idle', t: 0, next: 1.2, seq: 0, step: 0, dirx: 0, diry: 0 }, hitCd: 0, hop: null
    };
    G.enemies.push(e);
    return e;
  }
  function spawnEnemy(type, x, y, opts) {
    const def = RPG.ENEMIES[type];
    if (!def) return null;
    const e = makeEnemy(def, x, y, opts || { home: true });
    e.spawnT = 0.35; e.invuln = 0.1;
    return e;
  }
  E.spawnMinion = function (type, x, y, ownerId) {
    const e = spawnEnemy(type, x, y, { minion: true, ownerId: ownerId || 0 });
    if (e) { e.aggro = true; e.spawnT = 0.5; e.xp = Math.round(e.xp * 0.4); addEffect({ type: 'spawn', x: x, y: y - 8, t: 0, dur: 0.5, color: '#b06cff' }); }
    return e;
  };

  /* =====================================================================
   * 파티클 / 이펙트 / 플로터 / 타이머 헬퍼
   * ===================================================================== */
  function addParticle(o) { if (G.particles.length > 520) return; G.particles.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 0.5, max: 0.5, size: 2, color: '#fff', shape: 'sq', drag: 0, glow: false }, o, { max: o.life || 0.5 })); }
  function burst(x, y, n, o) {
    for (let i = 0; i < n; i++) {
      const a = o.ang !== undefined ? o.ang + rand(-(o.spread || Math.PI), o.spread || Math.PI) : rand(0, TAU);
      const sp = rand(o.spMin || 30, o.spMax || 110);
      addParticle({ x: x + rand(-3, 3), y: y + rand(-3, 3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + (o.up || 0), g: o.g || 0, life: rand(o.lifeMin || 0.25, o.lifeMax || 0.6), size: rand(o.sizeMin || 1.5, o.sizeMax || 3.2), color: Array.isArray(o.color) ? pick(o.color) : o.color, shape: o.shape || 'sq', drag: o.drag || 1.5, glow: !!o.glow });
    }
  }
  function addEffect(o) { o.t = 0; G.effects.push(o); return o; }
  function addFloater(x, y, text, color, size, crit) { G.floaters.push({ x: x + rand(-4, 4), y: y, text: String(text), color: color || '#ffffff', size: size || 9, crit: !!crit, t: 0, dur: crit ? 0.95 : 0.75, vy: crit ? -42 : -34 }); }
  E.after = function (delay, fn) { G.timers.push({ t: delay, fn: fn }); };
  function addShake(v) { G.cam.shake = Math.min(18, Math.max(G.cam.shake, v)); }
  function lightFlash(x, y, r, color, dur) { addEffect({ type: 'flash', x: x, y: y, r: r, color: color || [255, 220, 140], t: 0, dur: dur || 0.25 }); }

  /* =====================================================================
   * 전투: 적 피해 / 플레이어 피해 / 킬
   * ===================================================================== */
  function rollCrit(st) { return Math.random() < st.crit; }

  function damageEnemy(e, raw, opts) {
    opts = opts || {};
    if (e.dead || e.invuln > 0) return 0;
    let dmg = raw;
    if (!opts.trueDmg) dmg = Math.max(1, Math.round(raw - e.defV * 0.45));
    if (opts.crit) dmg = Math.round(dmg * opts.critMult);
    e.hp -= dmg; e.hitFlash = 0.12; e.aggro = true;
    const cx = e.x, cy = e.y - e.r * 0.7;
    addFloater(cx, cy - e.r, (opts.crit ? '★ ' : '') + dmg + (opts.crit ? '!' : ''), opts.color || (opts.crit ? '#ffd24a' : '#ffffff'), opts.crit ? 13 : (dmg >= 40 ? 11 : 9), opts.crit);
    if (opts.kx || opts.ky) { const kr = 1 - (e.def.kbRes || 0); if (e.isBoss) { /* bosses resist knockback heavily */ e.kx += (opts.kx || 0) * 0.12; e.ky += (opts.ky || 0) * 0.12; } else { e.kx += (opts.kx || 0) * kr; e.ky += (opts.ky || 0) * kr; } }
    if (opts.stun && !e.isBoss) e.stunT = Math.max(e.stunT, opts.stun);
    if (opts.slow) e.slowT = Math.max(e.slowT, opts.slow);
    if (opts.burn) { e.burnT = Math.max(e.burnT, opts.burn); e.burnBy = Math.max(e.burnBy, opts.burnDps || 0); }
    if (opts.root && !e.isBoss) e.rootT = Math.max(e.rootT, opts.root);
    if (opts.poison) { e.poisonT = Math.max(e.poisonT, opts.poison); e.poisonDmg = Math.max(e.poisonDmg, opts.poisonDps || 0); }
    if (!opts.dot) {
      A.sfx(opts.crit ? 'crit' : 'enemyHit');
      if (opts.hitstop) G.hitstop = Math.max(G.hitstop, opts.hitstop);
      burst(cx, cy, opts.crit ? 8 : 4, { ang: opts.ang !== undefined ? opts.ang : undefined, spread: 0.9, spMin: 60, spMax: 180, lifeMin: 0.12, lifeMax: 0.3, sizeMin: 1.4, sizeMax: 2.6, color: opts.spark || ['#fff3c4', '#ffd24a', '#ffffff'] });
    }
    if (e.hp <= 0) killEnemy(e, opts);
    else if (e.isBoss && e.def.pattern === 'malachai' && e.phase === 1 && e.hp <= e.maxHp * 0.5) startPhase2(e);
    return dmg;
  }
  E.damageEnemy = damageEnemy;

  function damagePlayer(raw, opts) {
    opts = opts || {};
    const p = G.player;
    if (!p || p.dead) return 0;
    if (p.iframeT > 0 || p.rollT > 0.08) return 0;
    let dmg = raw;
    if (!opts.trueDmg) dmg = Math.max(1, Math.round(raw - E.getStats(p).def * 0.45));
    if (p.buffs.oath > 0) dmg = Math.max(1, Math.round(dmg * 0.5));
    p.hp -= dmg; p.iframeT = 0.55; p.hurtFlash = 0.25;
    addFloater(p.x, p.y - 38, '-' + dmg, '#ff6a6a', 10, false);
    A.sfx('hurt'); addShake(6); G.hitstop = Math.max(G.hitstop, 0.045);
    burst(p.x, p.y - 16, 8, { color: ['#ff5a5a', '#ffb0a0', '#ffffff'], spMin: 50, spMax: 160, lifeMin: 0.2, lifeMax: 0.45 });
    if (opts.kx || opts.ky) { if (p.buffs.oath <= 0) { p.kx += opts.kx || 0; p.ky += opts.ky || 0; } }
    if (opts.burn) { p.burnT = Math.max(p.burnT || 0, opts.burn); }
    if (opts.slow) { p.slowT = Math.max(p.slowT || 0, opts.slow); }
    if (p.hp <= 0) { p.hp = 0; playerDie(); }
    return dmg;
  }
  E.damagePlayer = damagePlayer;

  function killEnemy(e, opts) {
    if (e.dead) return;
    e.dead = true; G.stats.kills++;
    e.deadT = e.isBoss ? 0.02 : 0.25;
    const p = G.player;
    burst(e.x, e.y - e.r, e.isBoss ? 40 : 14, { color: e.isBoss ? ['#ffd24a', '#ff9a3d', '#ffffff', '#b06cff'] : ['#ffffff', '#ffd24a', '#c9c9e0'], spMin: 40, spMax: e.isBoss ? 260 : 150, lifeMin: 0.3, lifeMax: 0.8, glow: true });
    A.sfx('enemyDie');
    if (e.isBoss) { onBossDefeated(e); return; }
    // rewards
    const xp = Math.round(e.xp);
    addFloater(e.x, e.y - 34, '+' + xp + ' XP', '#7de0ff', 8);
    addXP(xp);
    const gmin = e.gold ? e.gold[0] : 1, gmax = e.gold ? e.gold[1] : 2;
    dropGold(e.x, e.y, Math.round(rand(gmin, gmax)), e.isMinion ? 0 : 1);
    if (Math.random() < 0.07) dropPotion(e.x, e.y, Math.random() < 0.65 ? 'hp' : 'mp');
    const st = E.getStats(p);
    if (st.lifeOnKill > 0) { p.hp = Math.min(st.maxHp, p.hp + st.lifeOnKill); }
    // quests
    for (const qid of ['goblin', 'herb']) {
      const q = G.quests[qid], qd = RPG.QUESTS[qid];
      if (q.state === 'active' && qd.goal.enemy === e.def.id) {
        q.progress++;
        if (q.progress >= qd.goal.count) { q.state = 'ready'; A.sfx('quest'); RPG.UI && RPG.UI.toast('목표 달성: ' + qd.title + ' — ' + (qd.giver === 'boren' ? '보른' : '리아나') + '에게 보고하자', 'quest'); }
        else { RPG.UI && RPG.UI.toast(qd.title + ' (' + q.progress + '/' + qd.goal.count + ')', 'info'); }
        E.saveGame(true);
      }
    }
    // remove dead after short delay
    e.deadT = 0.25;
  }
  E.killEnemy = killEnemy;

  function dropGold(x, y, total, coins) {
    coins = coins || Math.max(1, Math.min(4, Math.ceil(total / 8)));
    for (let i = 0; i < coins; i++) {
      const a = rand(0, TAU), sp = rand(30, 90);
      G.pickups.push({ type: 'gold', x: x, y: y - 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, val: Math.max(1, Math.round(total / coins)), t: 0, mag: false });
    }
  }
  function dropPotion(x, y, kind) {
    G.pickups.push({ type: 'potion', kind: kind, x: x, y: y - 8, vx: rand(-40, 40), vy: rand(-60, -20), val: 1, t: 0, mag: false });
  }

  function addXP(n) {
    const p = G.player;
    p.xp += n;
    let leveled = false;
    while (p.level < 12 && p.xp >= E.xpNeeded(p.level)) {
      p.xp -= E.xpNeeded(p.level); p.level++; leveled = true;
      const st = E.getStats(p); p.hp = st.maxHp; p.mp = st.maxMp; p.stam = 100;
    }
    if (p.level >= 12) p.xp = Math.min(p.xp, E.xpNeeded(12));
    if (leveled) {
      A.sfx('levelup');
      addEffect({ type: 'levelup', x: p.x, y: p.y - 10, t: 0, dur: 1.1 });
      addFloater(p.x, p.y - 52, 'LEVEL UP! Lv.' + p.level, '#ffe45a', 12, true);
      burst(p.x, p.y - 14, 26, { color: ['#ffe45a', '#fff3c4', '#7de0ff', '#ffffff'], spMin: 30, spMax: 130, up: -60, g: -30, lifeMin: 0.5, lifeMax: 1.1, glow: true });
      RPG.UI && RPG.UI.toast('레벨 업! Lv.' + p.level + ' — 최대 HP·MP·공격력·방어력 상승', 'level');
      E.saveGame(true);
    }
  }
  E.addXP = addXP;

  function playerDie() {
    const p = G.player;
    if (p.dead) return;
    p.dead = true; G.stats.deaths++;
    A.sfx('bossDie');
    addShake(12);
    E.setState('dead');
    if (RPG.UI && RPG.UI.showDeath) RPG.UI.showDeath();
  }
  E.respawnPlayer = function () {
    const p = G.player;
    const st = E.getStats(p);
    p.dead = false; p.gold = Math.floor(p.gold * 0.9);
    p.hp = Math.round(st.maxHp * 0.6); p.mp = Math.round(st.maxMp * 0.6); p.stam = 100; p.burnT = 0; p.slowT = 0;
    p.iframeT = 1.0;
    if (RPG.UI && RPG.UI.hideOverlays) RPG.UI.hideOverlays();
    E.enterArea('village', 'default', { silent: true });
    E.setState('playing');
    RPG.UI && RPG.UI.toast('여명의 마을 회복 샘에서 다시 일어섰다. (골드 10% 손실)', 'info');
    E.saveGame(true);
  };

  /* =====================================================================
   * 보스
   * ===================================================================== */
  function bossBarrier(arena, enable) {
    if (enable) {
      // arena: tile coords {x,y,w,h}
      const x0 = arena.x * TILE, y0 = arena.y * TILE, x1 = (arena.x + arena.w) * TILE, y1 = (arena.y + arena.h) * TILE;
      G.arenaRect = { x0: x0, y0: y0, x1: x1, y1: y1, active: true };
      const T = 8, area = G.area;
      G.barrierSolids = [
        W.addSolid(area, x0 - T, y0 - T, x1 + T, y0), W.addSolid(area, x0 - T, y1, x1 + T, y1 + T),
        W.addSolid(area, x0 - T, y0, x0, y1), W.addSolid(area, x1, y0, x1 + T, y1)
      ];
    } else {
      if (G.barrierSolids) G.barrierSolids.forEach(s => { s.disabled = true; });
      G.barrierSolids = null; G.arenaRect = null;
    }
  }
  E.spawnBoss = function (bossId) {
    const def = RPG.BOSSES[bossId];
    const bd = G.area.def.boss;
    const x = bd.x * TILE, y = bd.y * TILE;
    const e = makeEnemy(def, x, y, { boss: true });
    e.isBoss = true; e.aggro = true; e.invuln = 1.0; e.state = 'intro'; e.stateT = 1.0; e.ai.next = 1.4;
    e.phase = 1; e.arena = { x0: bd.arena.x * TILE, y0: bd.arena.y * TILE, x1: (bd.arena.x + bd.arena.w) * TILE, y1: (bd.arena.y + bd.arena.h) * TILE };
    e.minionTimer = 8;
    G.boss = e;
    bossBarrier(bd.arena, true);
    A.setBgm('boss'); A.sfx('bossroar');
    addShake(10);
    burst(x, y - 20, 30, { color: ['#b06cff', '#ff5a5a', '#ffffff'], spMin: 60, spMax: 220, lifeMin: 0.4, lifeMax: 0.9, glow: true });
    addEffect({ type: 'spawn', x: x, y: y - 10, t: 0, dur: 0.9, color: '#ff5a5a', big: true });
    if (RPG.UI) { RPG.UI.showBoss(e); RPG.UI.showBanner(def.name, def.title); }
    if (def.intro) RPG.UI && RPG.UI.toast(def.intro, 'boss');
    return e;
  };

  function startPhase2(e) {
    e.phase = 2; e.invuln = 1.5; e.stunT = 1.5; e.ai = { state: 'transform', t: 1.5, next: 0.2, seq: 0, step: 0 };
    A.sfx('phase2'); addShake(16); G.slowmo = 0.9;
    addEffect({ type: 'nova', x: e.x, y: e.y - 10, t: 0, dur: 0.9, r: 170, color: '#ff5a3a' });
    addZone({ x: e.x, y: e.y, r: 150, delay: 0.95, dmg: e.atk * 0.8, kind: 'nova', color: '#ff5a3a', kn: 320, src: e });
    burst(e.x, e.y - 20, 50, { color: ['#ff7a3d', '#ffd25a', '#ff5a4a', '#ffffff'], spMin: 80, spMax: 300, lifeMin: 0.4, lifeMax: 1.0, glow: true });
    lightFlash(e.x, e.y - 20, 200, [255, 120, 60], 0.6);
    if (RPG.UI) { RPG.UI.showBanner('2페이즈 — 타락한 군주의 진노', e.def.phase2Line || ''); RPG.UI.updateBoss(); }
    // buff
    e.spd = Math.round(e.spd * 1.2);
  }
  E.startPhase2 = startPhase2;

  function onBossDefeated(e) {
    A.sfx('bossDie'); addShake(16); G.slowmo = 1.0; G.hitstop = 0.12;
    burst(e.x, e.y - 20, 70, { color: ['#ffd24a', '#ff9a3d', '#ffffff', '#b06cff'], spMin: 60, spMax: 320, lifeMin: 0.6, lifeMax: 1.3, glow: true });
    addEffect({ type: 'nova', x: e.x, y: e.y - 10, t: 0, dur: 1.2, r: 200, color: '#ffe08a' });
    bossBarrier(null, false);
    const def = e.def;
    G.flags.defeated[def.id] = true;
    G.boss = null;
    if (RPG.UI) { RPG.UI.hideBoss(); }
    A.setBgm(G.area.def.music);
    // rewards
    const xp = def.xp; addXP(xp);
    const gold = Math.round(rand(def.gold[0], def.gold[1]));
    dropGold(e.x, e.y, gold, 8);
    // minions die
    for (const m of G.enemies) { if (m.isMinion && !m.dead) { m.hp = 0; m.dead = true; burst(m.x, m.y - 10, 8, { color: ['#b06cff', '#ffffff'], lifeMin: 0.2, lifeMax: 0.5 }); } }
    G.projectiles = G.projectiles.filter(p => p.team !== 'enemy');
    G.zones = [];
    if (def.intro) RPG.UI && RPG.UI.toast(def.death || '', 'boss');
    if (def.shard && def.id !== 'malachai') {
      G.flags.shards[def.shard] = true;
      A.sfx('quest');
      addEffect({ type: 'flash', x: e.x, y: e.y - 30, r: 160, color: [255, 220, 120], t: 0, dur: 0.6 });
      RPG.UI && RPG.UI.showBanner('성배 조각 획득! (' + E.shardCount() + '/3)', def.shard === 'forest' ? '숲의 조각 — 잔불의 빛이 손안에서 맥동한다' : '묘지의 조각 — 차가운 빛이 성배를 부른다');
    }
    E.saveGame(true);
    if (def.id === 'malachai') {
      G.flags.shards.citadel = true;
      RPG.UI && RPG.UI.showBanner('성배 조각 3개 완성!', '잔불의 성배가 다시 타오른다');
      E.after(2.6, () => { if (G.state === 'playing') E.showVictory(); });
    }
  }

  /* =====================================================================
   * 플레이어 업데이트 & 행동
   * ===================================================================== */
  function updatePlayer(dt) {
    const p = G.player, st = E.getStats(p);
    const I = G.input;
    // timers
    p.attackCd = Math.max(0, p.attackCd - dt); p.comboT = Math.max(0, p.comboT - dt);
    p.rollCd = Math.max(0, p.rollCd - dt); p.rollT = Math.max(0, p.rollT - dt);
    p.iframeT = Math.max(0, p.iframeT - dt); p.hurtFlash = Math.max(0, p.hurtFlash - dt); p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.attackAnim = Math.max(0, p.attackAnim - dt);
    p.skillCd.k = Math.max(0, p.skillCd.k - dt); p.skillCd.l = Math.max(0, p.skillCd.l - dt);
    p.buffs.oath = Math.max(0, p.buffs.oath - dt); p.buffs.rangerBuff = Math.max(0, p.buffs.rangerBuff - dt);
    p.potCd.hp = Math.max(0, p.potCd.hp - dt); p.potCd.mp = Math.max(0, p.potCd.mp - dt);
    if (p.burnT > 0) { p.burnT -= dt; p.burnTick -= dt; if (p.burnTick <= 0) { p.burnTick = 0.5; damagePlayer(Math.max(2, Math.round(st.maxHp * 0.025)), { dot: true, trueDmg: true }); } }
    if (p.slowT > 0) p.slowT -= dt;
    // regen
    p.mp = Math.min(st.maxMp, p.mp + st.mpRegen * dt * 1.15);
    p.stam = Math.min(100, p.stam + 26 * (1 + st.staRegenPct) * dt);
    if (p.buffs.oath > 0) { p.hp = Math.min(st.maxHp, p.hp + st.maxHp * 0.02 * dt); if (Math.random() < 0.3) addParticle({ x: p.x + rand(-12, 12), y: p.y - rand(0, 30), vy: -30, life: 0.6, size: 2, color: '#ffe08a', glow: true, shape: 'circ' }); }
    // knockback
    if (Math.abs(p.kx) > 1 || Math.abs(p.ky) > 1) { W.move(G.area, p, p.kx * dt, p.ky * dt, p.r); p.kx *= Math.pow(0.0008, dt); p.ky *= Math.pow(0.0008, dt); } else { p.kx = p.ky = 0; }

    // aim from mouse if recently moved
    const m = I.mouse;
    if (m.active && G.realTime - m.t < 4 && G.view.cssW > 720) {
      E.updateMouseWorld();
      const dx = m.wx - p.x, dy = m.wy - (p.y - 10);
      const len = Math.hypot(dx, dy);
      if (len > 4) { p.aimX = dx / len; p.aimY = dy / len; p.mouseAim = true; }
    } else p.mouseAim = false;

    const moving = readMove();
    // ---- roll ----
    if (I.dodgeQueued) {
      I.dodgeQueued = false;
      if (p.rollT <= 0 && p.rollCd <= 0 && p.stam >= 22 && !p.dead) {
        let dx = I.mv.x, dy = I.mv.y;
        if (Math.hypot(dx, dy) < 0.2) { dx = p.aimX; dy = p.aimY; }
        const l = Math.hypot(dx, dy) || 1;
        p.rollX = dx / l; p.rollY = dy / l; p.rollT = 0.34; p.iframeT = Math.max(p.iframeT, 0.27); p.stam -= 22; p.rollCd = 0.12;
        p.aimX = p.rollX; p.aimY = p.rollY; setDirFromVec(p, p.rollX, p.rollY);
        A.sfx('roll');
        burst(p.x, p.y, 6, { color: ['#d8d0c0', '#a89a86'], spMin: 20, spMax: 70, lifeMin: 0.2, lifeMax: 0.4, sizeMin: 2, sizeMax: 3.2 });
        if (p.cls === 'ranger') p.buffs.rangerBuff = 1.2;
      }
    }
    if (p.rollT > 0) {
      const sp = 250 * (0.55 + p.rollT / 0.34 * 0.6);
      W.move(G.area, p, p.rollX * sp * dt, p.rollY * sp * dt, p.r);
      p.moving = true; p.animT += dt * 14;
      if (Math.random() < 0.4) addParticle({ x: p.x + rand(-4, 4), y: p.y, vy: -10, life: 0.3, size: 2.4, color: '#c8c0b0', shape: 'circ' });
    } else if (!p.dead) {
      const slow = p.slowT > 0 ? 0.55 : 1;
      const atkSlow = p.attackAnim > 0 ? 0.55 : 1;
      const speed = st.spd * slow * atkSlow;
      if (moving) {
        let mx = I.mv.x, my = I.mv.y;
        // clamp diagonal
        const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
        W.move(G.area, p, mx * speed * dt, my * speed * dt, p.r);
        if (!p.mouseAim) { p.aimX = mx / (l || 1); p.aimY = my / (l || 1); setDirFromVec(p, mx, my); }
        p.moving = true; p.animT += dt * (speed / 22);
        p.stepT -= dt;
        if (p.stepT <= 0) {
          p.stepT = 0.28;
          const theme = G.area.theme;
          const dustCol = theme === 'village' ? '#c8b88a' : theme === 'forest' ? '#6b8a5a' : theme === 'catacombs' ? '#5a6078' : '#5a4050';
          addParticle({ x: p.x + rand(-3, 3), y: p.y - 1, vx: -mx * 12, vy: -8, life: 0.3, size: 2, color: dustCol, shape: 'circ', drag: 2 });
        }
      } else { p.moving = false; p.animT = 0; }
    }
    if (p.dead) { p.moving = false; return; }

    // ---- attack ----
    if (I.attackQueued) { I.attackQueued = false; tryBasicAttack(); }
    if (I.kQueued) { I.kQueued = false; trySkill('k'); }
    if (I.lQueued) { I.lQueued = false; trySkill('l'); }
    if (I.interactQueued) { I.interactQueued = false; E.tryInteract(); }
  }

  function setDirFromVec(p, x, y) {
    if (Math.abs(x) > Math.abs(y) * 0.9) p.dir = x < 0 ? 'left' : 'right';
    else p.dir = y < 0 ? 'up' : 'down';
  }

  function tryBasicAttack() {
    const p = G.player, st = E.getStats(p), C = RPG.CLASSES[p.cls], B = C.basic;
    if (p.attackCd > 0 || p.rollT > 0) return;
    const aspdMul = 1 + st.aspd + (p.buffs.rangerBuff > 0 ? 0.25 : 0);
    const ax = p.aimX, ay = p.aimY;
    if (Math.random() < 0.1) E.updateMouseWorld();
    if (B.type === 'melee') {
      const combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0;
      p.combo = combo; p.comboT = 0.8; p.attackCd = B.cd / aspdMul; p.attackAnim = 0.2; p.attackKind = 'melee' + combo;
      const range = combo === 2 ? B.range3 : B.range, mult = B.mult[combo], arc = B.arc;
      const ang = Math.atan2(ay, ax);
      addEffect({ type: 'slash', x: p.x + ax * 14, y: p.y - 10 + ay * 12, ang: ang, r: range, arc: arc, t: 0, dur: 0.2, color: combo === 2 ? '#ffe08a' : '#e8f0ff', heavy: combo === 2 });
      A.sfx(combo === 2 ? 'swingHeavy' : 'swing');
      // small lunge
      W.move(G.area, p, ax * 7, ay * 7, p.r);
      E.after(0.07, () => {
        if (G.state !== 'playing' && G.state !== 'dead') return;
        for (const e of G.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x, dy = (e.y - 8) - (p.y - 10);
          const d = Math.hypot(dx, dy);
          if (d > range + e.r) continue;
          let da = Math.atan2(dy, dx) - ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          if (d > 26 && Math.abs(da) > arc / 2 + (e.isBoss ? 0.25 : 0.12)) continue;
          const crit = rollCrit(st);
          let raw = st.atk * mult * (p.buffs.oath > 0 ? 1.25 : 1) * rand(0.92, 1.08);
          damageEnemy(e, raw, { crit: crit, critMult: st.critMult, kx: Math.cos(ang) * (combo === 2 ? B.knock3 : B.knock), ky: Math.sin(ang) * (combo === 2 ? B.knock3 : B.knock) * 0.8, ang: ang, hitstop: combo === 2 ? 0.075 : 0.045 });
          if (e.hp > 0 && combo === 2 && !e.isBoss) e.stunT = Math.max(e.stunT, 0.18);
        }
        // break jars with melee attacks
        for (const o of G.area.objects) {
          if (o.kind !== 'jar' || o.broken) continue;
          const dx = o.x - p.x, dy = (o.y - 8) - (p.y - 10), d = Math.hypot(dx, dy);
          if (d > range + 10) continue;
          let da = Math.atan2(dy, dx) - ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          if (d > 26 && Math.abs(da) > arc / 2 + 0.3) continue;
          breakJar(o);
        }
      });
    } else if (B.type === 'arrow') {
      p.attackCd = B.cd / aspdMul; p.attackAnim = 0.16; p.attackKind = 'bow';
      const crit = rollCrit(st);
      const ang = Math.atan2(ay, ax) + rand(-0.03, 0.03);
      spawnProjectile({ x: p.x + ax * 16, y: p.y - 12 + ay * 12, vx: Math.cos(ang) * B.speed, vy: Math.sin(ang) * B.speed, r: 5, dmg: st.atk * B.mult * rand(0.94, 1.06), team: 'player', kind: 'arrow', ang: ang, life: 1.1, pierce: B.pierce, crit: crit, critMult: st.critMult, knock: 70 });
      A.sfx('arrow');
    } else if (B.type === 'fireball') {
      p.attackCd = B.cd / aspdMul; p.attackAnim = 0.2; p.attackKind = 'cast';
      const crit = rollCrit(st);
      const ang = Math.atan2(ay, ax);
      spawnProjectile({ x: p.x + ax * 16, y: p.y - 12 + ay * 12, vx: Math.cos(ang) * B.speed, vy: Math.sin(ang) * B.speed, r: 7, dmg: st.atk * B.mult * (1 + st.skillPower * 0.5) * rand(0.94, 1.06), team: 'player', kind: 'fireball', ang: ang, life: 1.5, pierce: 0, crit: crit, critMult: st.critMult, splash: B.splash, burn: 2.0, burnDps: st.atk * 0.22, knock: 110 });
      A.sfx('fireball');
    }
  }

  function trySkill(which) {
    const p = G.player, st = E.getStats(p), C = RPG.CLASSES[p.cls], sk = C.skills[which];
    if (p.rollT > 0 || p.dead) return;
    if (p.skillCd[which] > 0) { return; }
    if (p.mp < sk.mp) { if (!E._denyT || G.realTime - E._denyT > 0.5) { E._denyT = G.realTime; A.sfx('deny'); RPG.UI && RPG.UI.toast('마나가 부족합니다.', 'bad'); } return; }
    p.mp -= sk.mp; p.skillCd[which] = sk.cd * (1 - st.cdr);
    const ax = p.aimX, ay = p.aimY, ang = Math.atan2(ay, ax);
    const sp = 1 + st.skillPower;
    p.attackAnim = 0.22; p.attackKind = which === 'k' ? 'skillK' : 'skillL';
    if (sk.id === 'smite') {
      A.sfx('holy'); addShake(8); p.iframeT = Math.max(p.iframeT, 0.18);
      addEffect({ type: 'smite', x: p.x, y: p.y, t: 0, dur: 0.45, r: 78 });
      addEffect({ type: 'pillar', x: p.x, y: p.y, t: 0, dur: 0.32, color: '#ffe9a8', w: 46 });
      burst(p.x, p.y - 6, 26, { color: ['#ffe08a', '#fff3c4', '#ffd24a', '#ffffff'], spMin: 60, spMax: 220, lifeMin: 0.3, lifeMax: 0.7, glow: true });
      lightFlash(p.x, p.y - 10, 130, [255, 220, 120], 0.35);
      for (const e of G.enemies) {
        if (e.dead) continue; const dx = e.x - p.x, dy = (e.y - 8) - (p.y - 8), d = Math.hypot(dx, dy);
        if (d > 78 + e.r) continue;
        const crit = rollCrit(st);
        damageEnemy(e, st.atk * 2.3 * sp * rand(0.95, 1.05), { crit: crit, critMult: st.critMult, kx: (dx / (d || 1)) * 260, ky: (dy / (d || 1)) * 220, stun: 0.45, hitstop: 0.09, color: crit ? '#ffd24a' : '#fff3c4', spark: ['#ffe08a', '#ffffff'] });
      }
    } else if (sk.id === 'oath') {
      A.sfx('ward'); p.buffs.oath = 5; p.iframeT = Math.max(p.iframeT, 0.25);
      addEffect({ type: 'oath', x: p.x, y: p.y, t: 0, dur: 5.0 });
      addEffect({ type: 'ring', x: p.x, y: p.y, t: 0, dur: 0.5, r0: 20, r1: 70, color: '#ffe08a', width: 4 });
      burst(p.x, p.y - 12, 20, { color: ['#ffe08a', '#fff3c4', '#ffd24a'], spMin: 30, spMax: 120, up: -50, lifeMin: 0.5, lifeMax: 1.0, glow: true });
      RPG.UI && RPG.UI.toast('수호의 맹세 — 5초간 피해 50% 감소, 공격력 +25%', 'buff');
    } else if (sk.id === 'volley') {
      A.sfx('arrow'); addShake(3);
      const n = 5, spread = 0.98;
      for (let i = 0; i < n; i++) {
        const a = ang + (i - (n - 1) / 2) * (spread / (n - 1));
        const crit = rollCrit(st);
        spawnProjectile({ x: p.x + ax * 14, y: p.y - 12 + ay * 12, vx: Math.cos(a) * 470, vy: Math.sin(a) * 470, r: 5, dmg: st.atk * 0.85 * sp * rand(0.94, 1.06), team: 'player', kind: 'arrow', ang: a, life: 1.0, pierce: 1, crit: crit, critMult: st.critMult, knock: 90, tint: '#9cffb4' });
      }
      addEffect({ type: 'ring', x: p.x + ax * 12, y: p.y - 10 + ay * 12, t: 0, dur: 0.22, r0: 4, r1: 28, color: '#9cffb4', width: 2 });
    } else if (sk.id === 'snare') {
      // find valid trap spot within 150px
      let tx = p.x, ty = p.y;
      for (let s = 16; s <= 150; s += 8) { const nx = p.x + ax * s, ny = p.y + ay * s; if (W.blocked(G.area, nx, ny, 6)) break; tx = nx; ty = ny; }
      if (G.traps.length >= 2) G.traps.shift();
      G.traps.push({ x: tx, y: ty, life: 8, arm: 0.15, triggered: false, t: 0, bounce: 0 });
      A.sfx('trap');
      addEffect({ type: 'ring', x: tx, y: ty, t: 0, dur: 0.3, r0: 4, r1: 20, color: '#b98b4a', width: 2 });
    } else if (sk.id === 'storm') {
      A.sfx('lightning');
      let hits = 0;
      for (let i = 0; i < 5; i++) {
        E.after(0.05 + i * 0.22, () => {
          if (G.state !== 'playing') return;
          const pool = G.enemies.filter(e => !e.dead && dist2(e.x, e.y, p.x, p.y) < 230 * 230);
          let tx, ty, target = null;
          if (pool.length) { target = pick(pool); tx = target.x + rand(-8, 8); ty = target.y - 4; }
          else { const a = rand(0, TAU), r = rand(30, 95); tx = p.x + Math.cos(a) * r; ty = p.y + Math.sin(a) * r; }
          addEffect({ type: 'lightning', x: tx, y: ty, t: 0, dur: 0.22 });
          addEffect({ type: 'ring', x: tx, y: ty, t: 0, dur: 0.28, r0: 6, r1: 42, color: '#ffe45a', width: 3 });
          lightFlash(tx, ty - 10, 110, [255, 235, 140], 0.2);
          burst(tx, ty - 6, 10, { color: ['#ffe45a', '#fffbe0', '#a48bff'], spMin: 60, spMax: 190, lifeMin: 0.15, lifeMax: 0.4, glow: true });
          addShake(3);
          for (const e of G.enemies) {
            if (e.dead) continue;
            if (dist2(e.x, e.y - 8, tx, ty) > (40 + e.r) * (40 + e.r)) continue;
            const crit = rollCrit(st);
            damageEnemy(e, st.atk * 1.25 * sp * rand(0.94, 1.06), { crit: crit, critMult: st.critMult, stun: 0.25, hitstop: 0.04, color: crit ? '#ffd24a' : '#fff3a0', spark: ['#ffe45a', '#fffbe0'] });
          }
        });
      }
    } else if (sk.id === 'nova') {
      A.sfx('frost'); addShake(5); p.iframeT = Math.max(p.iframeT, 0.15);
      addEffect({ type: 'nova', x: p.x, y: p.y, t: 0, dur: 0.5, r: 108, color: '#7fd8ff' });
      burst(p.x, p.y - 6, 26, { color: ['#bff0ff', '#7fd8ff', '#ffffff', '#4fb8e8'], spMin: 80, spMax: 230, lifeMin: 0.3, lifeMax: 0.7, glow: true, shape: 'circ' });
      lightFlash(p.x, p.y - 10, 150, [120, 210, 255], 0.35);
      for (const e of G.enemies) {
        if (e.dead) continue; const dx = e.x - p.x, dy = (e.y - 8) - (p.y - 8), d = Math.hypot(dx, dy);
        if (d > 108 + e.r) continue;
        const crit = rollCrit(st);
        damageEnemy(e, st.atk * 1.4 * sp * rand(0.95, 1.05), { crit: crit, critMult: st.critMult, slow: 3.0, kx: (dx / (d || 1)) * 90, ky: (dy / (d || 1)) * 80, hitstop: 0.05, color: crit ? '#ffd24a' : '#bff0ff', spark: ['#bff0ff', '#ffffff'] });
      }
    }
  }

  /* =====================================================================
   * 투사체 · 지역(예고) · 덫 · 픽업
   * ===================================================================== */
  function spawnProjectile(o) {
    o.hit = o.hit || {}; o.t = 0; o.pierceLeft = o.pierce || 0;
    G.projectiles.push(o);
    return o;
  }
  E.spawnProjectile = spawnProjectile;

  function addZone(o) { o.t = 0; o.team = o.team || 'enemy'; G.zones.push(o); return o; }

  function updateProjectiles(dt) {
    const p = G.player, area = G.area;
    for (let i = G.projectiles.length - 1; i >= 0; i--) {
      const pr = G.projectiles[i];
      pr.t += dt; pr.life -= dt;
      if (pr.kind === 'boomerang' || pr.homing) { /* reserved */ }
      pr.x += pr.vx * dt; pr.y += pr.vy * dt;
      let dead = pr.life <= 0;
      // wall collision
      if (!dead && W.blocked(area, pr.x, pr.y, 2)) {
        dead = true;
        if (pr.kind === 'fireball' || pr.kind === 'fire_e') explodeProjectile(pr, pr.x, pr.y);
        else burst(pr.x, pr.y, 4, { color: ['#ffffff', '#c8c8d8'], spMin: 20, spMax: 70, lifeMin: 0.1, lifeMax: 0.25 });
      }
      // trail particles
      if (!dead) {
        if (pr.kind === 'fireball') { if (Math.random() < 0.8) addParticle({ x: pr.x + rand(-2, 2), y: pr.y + rand(-2, 2), vx: rand(-15, 15), vy: rand(-25, 5), life: 0.32, size: rand(2, 4), color: pick(['#ffd24a', '#ff9a3d', '#ff5a3a']), glow: true, shape: 'circ' }); }
        else if (pr.kind === 'orb_dark') { if (Math.random() < 0.6) addParticle({ x: pr.x, y: pr.y, vx: rand(-10, 10), vy: rand(-10, 10), life: 0.3, size: 3, color: pick(['#b06cff', '#7a3fd0', '#e0c8ff']), glow: true, shape: 'circ' }); }
        else if (pr.kind === 'spirit_bolt') { if (Math.random() < 0.5) addParticle({ x: pr.x, y: pr.y, vx: 0, vy: 0, life: 0.25, size: 2.4, color: '#7de0c8', glow: true, shape: 'circ' }); }
        else if (pr.kind === 'fire_e') { if (Math.random() < 0.5) addParticle({ x: pr.x, y: pr.y, vx: rand(-10, 10), vy: rand(-10, 10), life: 0.22, size: 2.4, color: '#ff9a3d', glow: true, shape: 'circ' }); }
        else if (pr.kind === 'beam') { if (Math.random() < 0.7) addParticle({ x: pr.x, y: pr.y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.3, size: 3, color: pick(['#ff7a3d', '#ffd25a', '#b06cff']), glow: true, shape: 'circ' }); }
        else if (pr.kind === 'curse_orb') { if (Math.random() < 0.4) addParticle({ x: pr.x, y: pr.y, vx: 0, vy: 0, life: 0.3, size: 2.4, color: '#c05cff', glow: true, shape: 'circ' }); }
      }
      if (!dead) {
        if (pr.team === 'player') {
          for (const e of G.enemies) {
            if (e.dead || pr.hit[e.uid]) continue;
            if (e.spawnT > 0) continue;
            const rr = pr.r + e.r + 4;
            if (dist2(pr.x, pr.y, e.x, e.y - 8) > rr * rr) continue;
            pr.hit[e.uid] = true;
            if (pr.kind === 'fireball') {
              const a0 = Math.atan2(pr.vy, pr.vx);
              damageEnemy(e, pr.dmg * rand(0.95, 1.05), { crit: pr.crit, critMult: pr.critMult, kx: Math.cos(a0) * (pr.knock || 80), ky: Math.sin(a0) * (pr.knock || 80) * 0.7, ang: a0, hitstop: 0.05, burn: pr.burn || 0, burnDps: pr.burnDps, spark: ['#ffd24a', '#ff9a3d'] });
              explodeProjectile(pr, pr.x, pr.y);
              dead = true; break;
            }
            const critRoll = pr.crit;
            let raw = pr.dmg; if (pr.pierceHitCount) raw *= Math.pow(0.85, pr.pierceHitCount); pr.pierceHitCount = (pr.pierceHitCount || 0) + 1;
            const ang = Math.atan2(pr.vy, pr.vx);
            damageEnemy(e, raw * rand(0.95, 1.05), { crit: critRoll, critMult: pr.critMult, kx: Math.cos(ang) * (pr.knock || 80), ky: Math.sin(ang) * (pr.knock || 80) * 0.7, ang: ang, hitstop: pr.kind === 'arrow' ? 0.025 : 0.04, burn: pr.burn ? 2.0 : 0, burnDps: pr.burnDps, spark: pr.tint ? [pr.tint, '#ffffff'] : undefined });
            if (pr.pierceLeft > 0) pr.pierceLeft--; else { dead = true; break; }
          }
          // break jars
          if (!dead) for (const o of area.objects) {
            if (o.kind !== 'jar' || o.broken) continue;
            if (dist2(pr.x, pr.y, o.x, o.y - 10) < (pr.r + 12) * (pr.r + 12)) { breakJar(o); if (pr.kind === 'fireball') { explodeProjectile(pr, pr.x, pr.y); } dead = true; break; }
          }
        } else {
          const rr = pr.r + 11;
          if (dist2(pr.x, pr.y, p.x, p.y - 9) < rr * rr) {
            if (p.iframeT <= 0 && p.rollT <= 0.08) {
              damagePlayer(pr.dmg, { kx: Math.cos(Math.atan2(pr.vy, pr.vx)) * (pr.knock || 120), ky: Math.sin(Math.atan2(pr.vy, pr.vx)) * (pr.knock || 120) * 0.7, burn: pr.burn ? pr.burnDur || 2 : 0, slow: pr.slow || 0 });
              if (pr.splash) explodeProjectile(pr, pr.x, pr.y);
              dead = true;
            } else if (p.rollT > 0.08) {
              // dodged through
            }
          }
        }
      }
      if (dead) G.projectiles.splice(i, 1);
    }
  }

  function explodeProjectile(pr, x, y) {
    const r = pr.splash || 30;
    A.sfx('explosion'); addShake(pr.splash ? 4 : 2);
    addEffect({ type: 'explosion', x: x, y: y, r: r, t: 0, dur: 0.32, color: pr.team === 'player' ? '#ff9a3d' : '#ff5a3a' });
    burst(x, y, 14, { color: ['#ffd24a', '#ff9a3d', '#ff5a3a', '#fff3c4'], spMin: 40, spMax: 170, lifeMin: 0.2, lifeMax: 0.55, glow: true });
    lightFlash(x, y, 90, [255, 150, 70], 0.25);
    if (pr.team === 'player') {
      for (const e of G.enemies) {
        if (e.dead || pr.hit[e.uid]) continue;
        const d = Math.hypot(e.x - x, (e.y - 8) - y);
        if (d > r + e.r) continue;
        pr.hit[e.uid] = true;
        const ang = Math.atan2(e.y - y, e.x - x);
        damageEnemy(e, pr.dmg * 0.8 * rand(0.95, 1.05), { crit: pr.crit && d < r * 0.6, critMult: pr.critMult, kx: Math.cos(ang) * 120, ky: Math.sin(ang) * 100, burn: pr.burn, burnDps: pr.burnDps, hitstop: 0.03, spark: ['#ffd24a', '#ff9a3d'] });
      }
    } else {
      const d = Math.hypot(G.player.x - x, (G.player.y - 9) - y);
      if (d < r + 10) damagePlayer(pr.dmg * 0.8, { kx: (G.player.x - x) * 3, ky: (G.player.y - y) * 3 });
    }
  }

  function updateZones(dt) {
    const p = G.player;
    for (let i = G.zones.length - 1; i >= 0; i--) {
      const z = G.zones[i];
      z.t += dt;
      if (z.t >= z.delay) {
        // trigger
        if (z.kind === 'meteor') { A.sfx('explosion'); addShake(5); addEffect({ type: 'explosion', x: z.x, y: z.y, r: z.r, t: 0, dur: 0.38, color: '#ff7a3d' }); burst(z.x, z.y, 16, { color: ['#ffd24a', '#ff9a3d', '#ff5a3a', '#5a4a4a'], spMin: 50, spMax: 190, lifeMin: 0.25, lifeMax: 0.7, glow: true }); lightFlash(z.x, z.y, z.r * 1.6, [255, 140, 60], 0.3); }
        else if (z.kind === 'slam') { A.sfx('slam'); addShake(7); addEffect({ type: 'nova', x: z.x, y: z.y, t: 0, dur: 0.4, r: z.r + 14, color: z.color || '#ff8a4a' }); burst(z.x, z.y, 18, { color: ['#c9a070', '#ff9a3d', '#8a7a6a'], spMin: 50, spMax: 200, lifeMin: 0.25, lifeMax: 0.6 }); }
        else if (z.kind === 'nova') { addShake(8); addEffect({ type: 'nova', x: z.x, y: z.y, t: 0, dur: 0.45, r: z.r + 10, color: z.color || '#ff5a3a' }); burst(z.x, z.y, 22, { color: [z.color || '#ff5a3a', '#ffd24a', '#ffffff'], spMin: 70, spMax: 220, lifeMin: 0.25, lifeMax: 0.6, glow: true }); A.sfx('explosion'); }
        else if (z.kind === 'holy') { }
        if (z.team === 'enemy') {
          const d = Math.hypot(p.x - z.x, (p.y - 8) - z.y);
          if (d < z.r + 8) {
            const ang = Math.atan2(p.y - 8 - z.y, p.x - z.x);
            damagePlayer(z.dmg, { kx: Math.cos(ang) * (z.kn || 160), ky: Math.sin(ang) * (z.kn || 160) * 0.8, burn: z.burn || 0, slow: z.slow || 0 });
          }
        }
        if (z.onTrigger) z.onTrigger(z);
        G.zones.splice(i, 1);
      }
    }
  }

  function updateTraps(dt) {
    for (let i = G.traps.length - 1; i >= 0; i--) {
      const t = G.traps[i];
      t.life -= dt; t.arm -= dt; t.t += dt;
      if (t.life <= 0) { G.traps.splice(i, 1); continue; }
      if (t.arm > 0) continue;
      for (const e of G.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        if (dist2(e.x, e.y - 4, t.x, t.y - 4) > (e.r + 14) * (e.r + 14)) continue;
        // trigger
        A.sfx('trap'); addShake(3);
        const p = G.player, st = E.getStats(p);
        const ang = Math.atan2(e.y - t.y, e.x - t.x);
        damageEnemy(e, st.atk * 0.6, { kx: 0, ky: 0, hitstop: 0.04, color: '#b98b4a', spark: ['#b98b4a', '#6fd18a'] });
        if (!e.dead) {
          if (e.isBoss) e.slowT = Math.max(e.slowT, 2.0); else e.rootT = Math.max(e.rootT, 2.2);
          e.poisonT = Math.max(e.poisonT, 1.6); e.poisonDmg = Math.max(e.poisonDmg, st.atk * 0.35);
        }
        addEffect({ type: 'ring', x: t.x, y: t.y - 4, t: 0, dur: 0.35, r0: 6, r1: 34, color: '#9cffb4', width: 3 });
        burst(t.x, t.y - 6, 12, { color: ['#6fd18a', '#b98b4a', '#d8f5b0'], spMin: 40, spMax: 140, lifeMin: 0.3, lifeMax: 0.7 });
        addFloater(e.x, e.y - e.r - 14, e.isBoss ? '둔화!' : '속박!', '#9cffb4', 9, false);
        G.traps.splice(i, 1);
        break;
      }
    }
  }

  function updatePickups(dt) {
    const p = G.player;
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const k = G.pickups[i];
      k.t += dt;
      if (!k.mag) {
        k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= Math.pow(0.005, dt); k.vy *= Math.pow(0.005, dt);
        if (k.t > 0.35) {
          const d = Math.hypot(p.x - k.x, (p.y - 12) - k.y);
          if (d < 120 || k.t > 1.0) k.mag = true;
        }
      } else {
        const dx = p.x - k.x, dy = (p.y - 14) - k.y, d = Math.hypot(dx, dy) || 1;
        const sp = Math.max(120, 420 - d);
        k.x += dx / d * sp * dt; k.y += dy / d * sp * dt;
        if (d < 14) {
          if (k.type === 'gold') { p.gold += k.val; if (G.realTime - G.lastGoldSfx > 0.09) { G.lastGoldSfx = G.realTime; A.sfx('coin'); } }
          else { p.potions[k.kind] = (p.potions[k.kind] || 0) + 1; A.sfx('potion'); RPG.UI && RPG.UI.toast((k.kind === 'hp' ? '체력 포션' : '마나 포션') + ' 획득', 'loot'); }
          G.pickups.splice(i, 1);
        }
      }
    }
  }

  /* =====================================================================
   * 적 AI
   * ===================================================================== */
  function eMove(e, dx, dy) {
    const res = W.move(G.area, e, dx, dy, e.r);
    return res;
  }
  function faceTo(e) { const p = G.player; e.face = (p.x < e.x) ? -1 : 1; }
  function angToPlayer(e) { const p = G.player; return Math.atan2((p.y - 10) - (e.y - 10), p.x - e.x); }
  function distToPlayer(e) { const p = G.player; return Math.hypot(p.x - e.x, (p.y - 8) - (e.y - 8)); }

  function enemyShoot(e, kind, ang, speed, dmg, extra) {
    const o = Object.assign({ x: e.x + Math.cos(ang) * (e.r + 4), y: e.y - 10 + Math.sin(ang) * (e.r + 4), vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 7, dmg: dmg, team: 'enemy', kind: kind, ang: ang, life: 3.2, knock: 120, src: e.uid }, extra || {});
    if (kind === 'arrow_e') { o.r = 5; o.life = 2.4; }
    return spawnProjectile(o);
  }

  function updateEnemies(dt) {
    const p = G.player, area = G.area;
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      if (e.dead) { e.deadT -= dt; if (e.deadT <= 0) G.enemies.splice(i, 1); continue; }
      // statuses
      e.hitFlash = Math.max(0, e.hitFlash - dt); e.invuln = Math.max(0, e.invuln - dt); e.spawnT = Math.max(0, (e.spawnT || 0) - dt);
      if (e.burnT > 0) {
        e.burnT -= dt; e.burnTick -= dt;
        if (e.burnTick <= 0) { e.burnTick = 0.4; damageEnemy(e, Math.max(1, e.burnBy || 2), { dot: true, trueDmg: true, color: '#ff9a3d', small: true }); if (Math.random() < 0.6) addParticle({ x: e.x + rand(-6, 6), y: e.y - rand(4, 20), vy: -30, life: 0.4, size: 2.4, color: '#ff9a3d', glow: true, shape: 'circ' }); if (e.dead) continue; }
      }
      if (e.poisonT > 0) {
        e.poisonT -= dt; e.poisonTick -= dt;
        if (e.poisonTick <= 0) { e.poisonTick = 0.4; damageEnemy(e, Math.max(1, Math.round(e.poisonDmg || 2)), { dot: true, trueDmg: true, color: '#9cffb4' }); if (e.dead) continue; }
      }
      if (e.slowT > 0) e.slowT -= dt;
      if (e.rootT > 0) e.rootT -= dt;
      if (e.stunT > 0) e.stunT -= dt;
      // knockback
      if (Math.abs(e.kx) > 1 || Math.abs(e.ky) > 1) {
        eMove(e, e.kx * dt, e.ky * dt);
        if (e.isBoss) { e.kx *= Math.pow(0.00001, dt); e.ky *= Math.pow(0.00001, dt); } else { e.kx *= Math.pow(0.0004, dt); e.ky *= Math.pow(0.0004, dt); }
      } else { e.kx = e.ky = 0; }
      e.animT += dt * 5;
      if (e.isBoss) { updateBoss(e, dt); continue; }
      if (e.spawnT > 0) continue;
      if (e.stunT > 0 || e.rootT > 0) { if (e.hop) updateHop(e, dt, null); continue; }

      const d = distToPlayer(e);
      const aggroRange = e.def.behavior === 'ranged' || e.def.behavior === 'summoner' ? 230 : e.def.behavior === 'hopper' ? 150 : 180;
      if (!e.aggro && d < aggroRange && lineOfSight(e, p)) { e.aggro = true; }
      if (e.aggro && d > 620 && !e.isMinion) { e.aggro = false; }
      const slowMul = e.slowT > 0 ? 0.45 : 1;
      faceTo(e);

      if (e.hop) { updateHop(e, dt, slowMul); continue; }

      if (!e.aggro) {
        // idle wander back home / small bob
        continue;
      }

      const beh = e.def.behavior;
      if (beh === 'hopper') {
        e.cd -= dt;
        if (e.cd <= 0 && d < 260) {
          const ang = angToPlayer(e);
          const hopDur = 0.42, hopDist = Math.min(d + 8, 92);
          e.hop = { t: 0, dur: hopDur, vx: Math.cos(ang) * hopDist / hopDur * slowMul, vy: Math.sin(ang) * hopDist / hopDur * slowMul, landed: false, dmg: e.atk };
          e.cd = e.def.cd + rand(0, 0.5);
          A.sfx('roll');
        }
      } else if (beh === 'melee') {
        if (e.cd > 0) e.cd -= dt;
        if (e.state === 'windup') {
          e.stateT -= dt;
          if (e.stateT <= 0) {
            if (e.isDashWindup) {
              e.isDashWindup = false;
              e.state = 'dash'; e.stateT = 0.30; e.dashX = Math.cos(e.faceDx) * 340; e.dashY = Math.sin(e.faceDy) * 340; e.dashHit = false;
              A.sfx('swingHeavy');
            } else {
              e.state = 'recover'; e.stateT = 0.25; e.cd = (e.def.cd || 1.2) + rand(0, 0.35);
              const ang = angToPlayer(e), d2 = distToPlayer(e);
              const reach = (e.def.range || 38) + 14;
              addEffect({ type: 'slash', x: e.x + Math.cos(e.faceDx) * 16, y: e.y - 10 + Math.sin(e.faceDy) * 14, ang: Math.atan2(e.faceDy, e.faceDx), r: reach, arc: 1.9, t: 0, dur: 0.18, color: '#ff7a6a', enemy: true });
              A.sfx('swing');
              let da = ang - Math.atan2(e.faceDy, e.faceDx); while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
              if (d2 < reach + 10 && Math.abs(da) < 1.1) damagePlayer(e.atk * 1.0, { kx: Math.cos(ang) * 130, ky: Math.sin(ang) * 130 * 0.8 });
            }
          }
        } else if (e.state === 'dash') {
          e.stateT -= dt;
          eMove(e, e.dashX * dt, e.dashY * dt);
          if (Math.random() < 0.5) addParticle({ x: e.x, y: e.y - 10, vx: 0, vy: 0, life: 0.25, size: 4, color: '#ff5a5a', glow: true, shape: 'circ' });
          if (distToPlayer(e) < e.r + 18 && !e.dashHit) { e.dashHit = true; damagePlayer(e.atk * 1.25, { kx: e.dashX * 0.7, ky: e.dashY * 0.7 }); }
          if (e.stateT <= 0) { e.state = 'recover'; e.stateT = 0.35; e.invuln = Math.max(e.invuln, 0.1); e.cd = (e.def.cd || 1.5); }
        } else if (e.state === 'recover') {
          e.stateT -= dt; if (e.stateT <= 0) e.state = 'chase';
        } else {
          // chase
          if (d > (e.def.range || 38) + 4) {
            const ang = angToPlayer(e);
            eMove(e, Math.cos(ang) * e.spd * slowMul * dt, Math.sin(ang) * e.spd * slowMul * dt);
            separate(e, dt);
          }
          if (e.cd <= 0 && d < (e.def.range || 38) + 10 && lineOfSight(e, p)) {
            e.state = 'windup'; e.stateT = e.def.windup || 0.45; e.faceDx = Math.cos(angToPlayer(e)); e.faceDy = Math.sin(angToPlayer(e));
          } else if (e.cd <= 0 && e.def.dashAttack && d > 90 && d < 215 && lineOfSight(e, p)) {
            e.state = 'windup'; e.stateT = 0.55; e.isDashWindup = true; e.faceDx = Math.cos(angToPlayer(e)); e.faceDy = Math.sin(angToPlayer(e));
          }
        }
      } else if (beh === 'ranged' || beh === 'summoner') {
        e.cd -= dt;
        const range = e.def.range || 200, keep = e.def.keep || 140;
        if (e.state === 'windup') {
          e.stateT -= dt;
          // keep locked target angle (with slight tracking for first 60%)
          if (e.stateT > (e.def.windup || 0.5) * 0.25) { e.aimAng = angToPlayer(e); }
          if (e.stateT <= 0) {
            e.state = 'chase'; e.cd = e.def.cd + rand(0, 0.4);
            if (e.def.proj === 'fire_triple') {
              for (const da of [-0.26, 0, 0.26]) enemyShoot(e, 'fire_e', e.aimAng + da, 230, e.atk * 0.8, { burn: true, burnDur: 1.5, r: 6 });
              A.sfx('fireball');
            } else if (e.def.proj === 'curse_orb') {
              enemyShoot(e, 'curse_orb', e.aimAng, 150, e.atk * 0.9, { slow: 1.5, r: 8 });
              A.sfx('teleport');
              if (e.def.summon) {
                const mine = G.enemies.filter(m => m.ownerId === e.uid && !m.dead).length;
                if (mine < (e.def.maxMinions || 2)) {
                  const a = rand(0, TAU);
                  const sx = e.x + Math.cos(a) * 34, sy = e.y + Math.sin(a) * 34;
                  if (!W.blocked(area, sx, sy, 10)) E.spawnMinion(e.def.summon, sx, sy, e.uid);
                }
              }
            } else {
              enemyShoot(e, e.def.proj, e.aimAng, e.def.proj === 'arrow_e' ? 300 : 210, e.atk, { r: e.def.proj === 'arrow_e' ? 5 : 7 });
              A.sfx(e.def.proj === 'arrow_e' ? 'arrow' : 'swing');
            }
          }
        } else {
          // positioning
          const ang = angToPlayer(e);
          let mvx = 0, mvy = 0;
          if (d < keep) { mvx = -Math.cos(ang); mvy = -Math.sin(ang); }
          else if (d > range * 0.92) { mvx = Math.cos(ang); mvy = Math.sin(ang); }
          else { mvx = -Math.sin(ang) * 0.5; mvy = Math.cos(ang) * 0.5; }
          if (mvx || mvy) { eMove(e, mvx * e.spd * slowMul * dt, mvy * e.spd * slowMul * dt); separate(e, dt); }
          // forest spirit blink when player too close
          if (e.def.id === 'forest_spirit' && d < 52 && e.blinkCd === undefined) e.blinkCd = 0;
          if (e.def.id === 'forest_spirit' && d < 52) {
            e.blinkCd = (e.blinkCd || 0) - dt;
            if (e.blinkCd <= 0) {
              for (let k = 0; k < 8; k++) { const a = rand(0, TAU), r = rand(90, 150); const bx = e.x + Math.cos(a) * r, by = e.y + Math.sin(a) * r; if (!W.blocked(area, bx, by, 12)) { burst(e.x, e.y - 12, 6, { color: ['#7de0c8', '#b4ffe8'], lifeMin: 0.2, lifeMax: 0.4 }); e.x = bx; e.y = by; e.blinkCd = 3.5; A.sfx('teleport'); burst(e.x, e.y - 12, 6, { color: ['#7de0c8', '#b4ffe8'], lifeMin: 0.2, lifeMax: 0.4 }); break; } }
            }
          } else if (e.blinkCd !== undefined) e.blinkCd = 0;
          if (e.cd <= 0 && d < range && lineOfSight(e, p)) { e.state = 'windup'; e.stateT = e.def.windup || 0.5; e.aimAng = ang; }
        }
      }
    }
  }

  function lineOfSight(e, p) {
    const a = G.area; const steps = 6; const dx = (p.x - e.x) / steps, dy = ((p.y - 8) - (e.y - 8)) / steps;
    for (let i = 1; i < steps; i++) { if (W.blocked(a, e.x + dx * i, (e.y - 8) + dy * i, 2)) return false; }
    return true;
  }
  function separate(e, dt) {
    for (const o of G.enemies) {
      if (o === e || o.dead) continue;
      const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy), min = e.r + o.r + 2;
      if (d > 0.01 && d < min) { const push = (min - d) * 2.2 * dt * 10; W.move(G.area, e, (dx / d) * push, (dy / d) * push, e.r); }
    }
  }
  function updateHop(e, dt, slowMul) {
    const h = e.hop; h.t += dt;
    const k = Math.min(1, h.t / h.dur);
    eMove(e, h.vx * dt, h.vy * dt);
    e.z = Math.sin(k * Math.PI) * 12;
    if (k >= 1) {
      e.z = 0; e.hop = null;
      A.sfx('slam'); addShake(1.5);
      addEffect({ type: 'ring', x: e.x, y: e.y, t: 0, dur: 0.25, r0: 4, r1: 24, color: '#7de0c8', width: 2 });
      if (distToPlayer(e) < e.r + 22) damagePlayer(h.dmg, { kx: (G.player.x - e.x) * 2.5, ky: (G.player.y - e.y) * 2 });
    }
  }

  /* ---------- 보스 AI ---------- */
  function updateBoss(e, dt) {
    const p = G.player, arena = e.arena;
    // clamp inside arena
    const m = e.r + 4;
    e.x = clamp(e.x, arena.x0 + m, arena.x1 - m); e.y = clamp(e.y, arena.y0 + m + 8, arena.y1 - m);
    faceTo(e);
    const ai = e.ai, d = distToPlayer(e);
    const pat = e.def.pattern;

    if (e.state === 'intro') { e.stateT -= dt; if (e.stateT <= 0) e.state = 'chase'; return; }

    // global minion timer
    e.minionTimer -= dt;
    const aliveMinions = G.enemies.filter(x => x.ownerId === e.uid && !x.dead).length;

    // state handling
    if (ai.state === 'transform') { ai.t -= dt; if (ai.t <= 0) { ai.state = 'idle'; ai.next = 0.3; } return; }
    if (e.stunT > 0) { return; }

    if (ai.state === 'windup') {
      ai.t -= dt;
      if (ai.t <= 0) { ai.state = 'idle'; executeBossAttack(e); }
      return;
    }
    if (ai.state === 'charge') {
      ai.t -= dt;
      eMove(e, ai.dirx * ai.speed * dt, ai.diry * ai.speed * dt);
      // stop at arena bounds
      if (e.x <= arena.x0 + m + 2 || e.x >= arena.x1 - m - 2) ai.t = 0;
      if (e.y <= arena.y0 + m + 8 || e.y >= arena.y1 - m - 2) ai.t = 0;
      if (Math.random() < 0.6) addParticle({ x: e.x + rand(-8, 8), y: e.y - 8, vx: 0, vy: -10, life: 0.35, size: 4, color: '#ff8a4a', glow: true, shape: 'circ' });
      if (!ai.hit && distToPlayer(e) < e.r + 18) { ai.hit = true; damagePlayer(e.atk * 1.3, { kx: ai.dirx * 380, ky: ai.diry * 380 * 0.8 }); }
      if (ai.t <= 0) { ai.state = 'recover'; ai.t = 0.5; }
      return;
    }
    if (ai.state === 'recover') {
      ai.t -= dt;
      if (ai.t <= 0) { ai.state = 'idle'; ai.next = Math.min(ai.next, pat === 'malachai' && e.phase === 2 ? 0.55 : 0.9); }
      return;
    }
    // idle / chase
    // movement toward player (unless guardian/golem during idle wants slow approach)
    const speed = e.spd * (e.slowT > 0 ? 0.55 : 1);
    if (d > (pat === 'malachai' ? 70 : e.r + 22)) {
      const ang = angToPlayer(e);
      eMove(e, Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt);
    }
    ai.next -= dt;
    if (ai.next <= 0) {
      chooseBossAttack(e, d, aliveMinions);
    }
  }

  function chooseBossAttack(e, d, aliveMinions) {
    const ai = e.ai, pat = e.def.pattern, p = G.player, rnd = Math.random();
    const p2 = pat === 'malachai' && e.phase === 2;

    if (pat === 'guardian') {
      const hpPct = e.hp / e.maxHp;
      if (hpPct <= 0.66 && !e.sum1) { e.sum1 = true; bossSummon(e, ['slime', 'slime', 'forest_spirit']); return; }
      if (hpPct <= 0.33 && !e.sum2) { e.sum2 = true; bossSummon(e, ['slime', 'forest_spirit', 'slime']); return; }
      if (d < 110 && rnd < 0.6) {
        // stomp
        ai.state = 'windup'; ai.t = 0.7; ai.next = 0.5; ai.atk = 'stomp';
        addZone({ x: e.x, y: e.y, r: 96, delay: 0.7, dmg: e.atk * 1.1, kind: 'slam', color: '#8fd16a', kn: 240, src: e.uid });
      } else if (rnd < 0.5) {
        // root slam at player
        ai.state = 'windup'; ai.t = 0.85; ai.next = 0.4; ai.atk = 'slam';
        addZone({ x: p.x, y: p.y, r: 66, delay: 0.85, dmg: e.atk * 1.3, kind: 'slam', color: '#8fd16a', kn: 220, src: e.uid });
        addZone({ x: p.x + rand(-30, 30), y: p.y + rand(-30, 30), r: 58, delay: 1.15, dmg: e.atk * 1.1, kind: 'slam', color: '#8fd16a', kn: 180, src: e.uid });
      } else {
        // thorns
        ai.state = 'windup'; ai.t = 0.55; ai.next = 0.4; ai.atk = 'thorns';
      }
    } else if (pat === 'golem') {
      const hpPct = e.hp / e.maxHp;
      if (hpPct <= 0.5 && !e.sum1) { e.sum1 = true; bossSummon(e, ['skeleton', 'skeleton']); return; }
      if (d < 150 && rnd < 0.42) {
        ai.state = 'windup'; ai.t = 0.85; ai.next = 0.5; ai.atk = 'groundslam';
        addZone({ x: e.x, y: e.y, r: 88, delay: 0.85, dmg: e.atk * 1.4, kind: 'slam', color: '#ffb04a', kn: 300, src: e.uid });
      } else if (rnd < 0.44) {
        ai.state = 'windup'; ai.t = 0.45; ai.next = 0.5; ai.atk = 'boulders';
      } else {
        // charge
        ai.state = 'windup'; ai.t = 0.75; ai.next = 0.5; ai.atk = 'charge';
        const ang = angToPlayer(e); ai.dirx = Math.cos(ang); ai.diry = Math.sin(ang);
      }
    } else if (pat === 'malachai') {
      // summon in phase 2
      if (p2 && e.minionTimer <= 0 && aliveMinions < 3) { e.minionTimer = 24; bossSummon(e, ['black_knight', 'fire_imp', 'fire_imp']); return; }
      if (!p2 && e.minionTimer <= 0 && aliveMinions === 0 && e.hp < e.maxHp * 0.75) { e.minionTimer = 30; bossSummon(e, ['fire_imp', 'fire_imp']); return; }
      let opts;
      if (p2) opts = ['beamFlurry', 'meteor', 'blink', 'orbs', 'blink', 'meteor', 'beamFlurry', 'orbs'];
      else opts = ['orbs', 'blink', 'slash', 'nova', 'orbs', 'slash'];
      let choice;
      if (d < 92 && (p2 ? rnd < 0.5 : rnd < 0.45)) choice = p2 ? (rnd < 0.25 ? 'nova' : 'slash') : 'slash';
      else { let k = Math.floor(rnd * opts.length); choice = opts[k]; if (choice === 'slash' && d > 110) choice = 'orbs'; }
      if (e.lastChoice === choice && choice !== 'blink') { choice = choice === 'orbs' ? 'blink' : 'orbs'; }
      e.lastChoice = choice;
      const wind = { slash: 0.42, orbs: 0.42, blink: 0.3, nova: 0.55, beamFlurry: 0.45, meteor: 0.4 }[choice] || 0.45;
      ai.state = 'windup'; ai.t = p2 ? wind * 0.8 : wind; ai.next = 0.35; ai.atk = choice;
      // telegraphs
      if (choice === 'nova') {
        addZone({ x: e.x, y: e.y, r: 112, delay: p2 ? 0.85 : 1.0, dmg: e.atk * 1.15, kind: 'nova', color: '#b06cff', kn: 300, src: e.uid });
      }
    }
  }

  function bossSummon(e, list) {
    e.ai.state = 'windup'; e.ai.t = 0.8; e.ai.next = 0.5; e.ai.atk = 'summon'; e.ai.summonList = list;
  }

  function executeBossAttack(e) {
    const ai = e.ai, p = G.player, atk = ai.atk;
    const ang = angToPlayer(e);
    const bx = e.x, by = e.y - 12;
    if (atk === 'slam' || atk === 'stomp' || atk === 'groundslam') {
      A.sfx('slam'); addShake(6);
      addEffect({ type: 'slash', x: bx + Math.cos(ang) * 10, y: by, ang: ang, r: 60, arc: 2.4, t: 0, dur: 0.2, color: '#8fd16a', enemy: true });
      if (atk === 'groundslam') {
        // radial shards
        const n = e.phase === 2 ? 12 : 10;
        for (let i = 0; i < n; i++) { const a = i / n * TAU + rand(-0.1, 0.1); enemyShoot(e, 'shard', a, 190, e.atk * 0.65, { r: 7, life: 2.2, knock: 140 }); }
        if (G.state === 'playing') addEffect({ type: 'nova', x: e.x, y: e.y, t: 0, dur: 0.4, r: 96, color: '#ffb04a' });
      }
    } else if (atk === 'thorns') {
      A.sfx('arrow');
      const n = 7;
      for (let i = 0; i < n; i++) { const a = ang + (i - (n - 1) / 2) * 0.17; enemyShoot(e, 'thorn', a, 210, e.atk * 0.72, { r: 6, life: 2.6, knock: 100 }); }
      // second wave
      E.after(0.35, () => { if (e.dead || G.state !== 'playing') return; const a2 = angToPlayer(e); for (let i = 0; i < 5; i++) enemyShoot(e, 'thorn', a2 + (i - 2) * 0.22, 230, e.atk * 0.72, { r: 6, life: 2.6, knock: 100 }); });
    } else if (atk === 'boulders') {
      A.sfx('slam');
      const n = e.phase === 2 ? 6 : 4;
      for (let i = 0; i < n; i++) {
        const ox = i === 0 ? 0 : rand(-110, 110), oy = i === 0 ? 0 : rand(-90, 90);
        addZone({ x: clamp(p.x + ox, e.arena.x0 + 20, e.arena.x1 - 20), y: clamp(p.y + oy, e.arena.y0 + 20, e.arena.y1 - 20), r: 48, delay: 1.0 + i * 0.13, dmg: e.atk * 1.15, kind: 'meteor', color: '#c98f3e', kn: 180, src: e.uid });
      }
    } else if (atk === 'charge') {
      A.sfx('bossroar');
      // shockwave shards on launch
      for (let i = 0; i < 5; i++) enemyShoot(e, 'shard', ang + (i - 2) * 0.3, 170, e.atk * 0.55, { r: 6, life: 2.0 });
      e.ai.state = 'charge'; e.ai.t = 0.62; e.ai.speed = 320; e.ai.dirx = ai.dirx; e.ai.diry = ai.diry; e.ai.hit = false;
    } else if (atk === 'summon') {
      A.sfx('teleport');
      bossSummonSpawn(e, ai.summonList || []);
    } else if (atk === 'slash') {
      A.sfx('swingHeavy'); addShake(4);
      addEffect({ type: 'slash', x: bx + Math.cos(ang) * 18, y: by, ang: ang, r: 98, arc: 2.1, t: 0, dur: 0.22, color: '#ff5a4a', enemy: true, heavy: true });
      if (distToPlayer(e) < 100 + 6) { const a2 = angToPlayer(e); if (Math.abs(normAng(a2 - ang)) < 1.15) damagePlayer(e.atk * 1.25, { kx: Math.cos(ang) * 240, ky: Math.sin(ang) * 240 * 0.8 }); }
      if (e.phase === 2) { E.after(0.18, () => { if (e.dead || G.state !== 'playing') return; const a3 = angToPlayer(e); addEffect({ type: 'slash', x: e.x + Math.cos(a3) * 18, y: e.y - 12, ang: a3, r: 98, arc: 2.1, t: 0, dur: 0.22, color: '#ff7a3d', enemy: true, heavy: true }); A.sfx('swingHeavy'); if (distToPlayer(e) < 104) damagePlayer(e.atk * 1.05, { kx: Math.cos(a3) * 200, ky: Math.sin(a3) * 200 * 0.8 }); }); }
    } else if (atk === 'orbs') {
      A.sfx('fireball');
      const n = e.phase === 2 ? 9 : 7, spread = e.phase === 2 ? 1.5 : 1.15;
      for (let i = 0; i < n; i++) { const a = ang + (i - (n - 1) / 2) * (spread / (n - 1)); enemyShoot(e, 'orb_dark', a, 210, e.atk * 0.8, { r: 8, life: 3.4, knock: 130 }); }
      addShake(2);
    } else if (atk === 'nova') {
      A.sfx('phase2'); addShake(9);
      burst(e.x, e.y - 10, 24, { color: ['#b06cff', '#7a3fd0', '#ffffff', '#ff5a4a'], spMin: 80, spMax: 240, lifeMin: 0.3, lifeMax: 0.7, glow: true });
    } else if (atk === 'blink') {
      A.sfx('teleport');
      burst(e.x, e.y - 14, 14, { color: ['#b06cff', '#ffffff', '#3a2450'], spMin: 40, spMax: 140, lifeMin: 0.25, lifeMax: 0.5, glow: true });
      // teleport near player
      for (let k = 0; k < 12; k++) {
        const a = rand(0, TAU), r = rand(64, 96);
        const nx = clamp(p.x + Math.cos(a) * r, e.arena.x0 + 40, e.arena.x1 - 40), ny = clamp(p.y + Math.sin(a) * r, e.arena.y0 + 44, e.arena.y1 - 40);
        if (W.blocked(G.area, nx, ny, e.r)) continue;
        e.x = nx; e.y = ny; break;
      }
      burst(e.x, e.y - 14, 14, { color: ['#b06cff', '#ffffff', '#3a2450'], spMin: 40, spMax: 140, lifeMin: 0.25, lifeMax: 0.5, glow: true });
      const ang2 = angToPlayer(e);
      // short line telegraph slash after 0.28s
      addEffect({ type: 'telegraphLine', x: e.x, y: e.y - 10, ang: ang2, len: 110, t: 0, dur: 0.3, color: '#ff5a4a' });
      E.after(0.3, () => {
        if (e.dead || G.state !== 'playing') return;
        const a3 = angToPlayer(e);
        addEffect({ type: 'slash', x: e.x + Math.cos(a3) * 18, y: e.y - 12, ang: a3, r: 104, arc: 1.6, t: 0, dur: 0.2, color: e.phase === 2 ? '#ff7a3d' : '#ff5a4a', enemy: true, heavy: true });
        A.sfx('swingHeavy');
        const dx = p.x - e.x, dy = (p.y - 8) - (e.y - 8), dd = Math.hypot(dx, dy);
        const da = Math.abs(normAng(Math.atan2(dy, dx) - a3));
        if (dd < 118 && da < 0.95) damagePlayer(e.atk * 1.35, { kx: Math.cos(a3) * 280, ky: Math.sin(a3) * 280 * 0.8 });
        if (e.phase === 2) E.after(0.22, () => {
          if (e.dead || G.state !== 'playing') return;
          const a4 = angToPlayer(e);
          addEffect({ type: 'slash', x: e.x + Math.cos(a4) * 18, y: e.y - 12, ang: a4, r: 104, arc: 1.6, t: 0, dur: 0.2, color: '#ff7a3d', enemy: true, heavy: true });
          A.sfx('swingHeavy');
          if (Math.hypot(p.x - e.x, p.y - e.y) < 118) damagePlayer(e.atk * 1.15, { kx: Math.cos(a4) * 220, ky: Math.sin(a4) * 220 * 0.8 });
        });
      });
    } else if (atk === 'beamFlurry') {
      A.sfx('swingHeavy'); addShake(4);
      const n = 6;
      for (let i = 0; i < n; i++) {
        E.after(i * 0.16, () => {
          if (e.dead || G.state !== 'playing') return;
          const a = i % 2 === 0 ? angToPlayer(e) : angToPlayer(e) + (i % 4 === 1 ? 0.32 : -0.32);
          spawnProjectile({ x: e.x + Math.cos(a) * 26, y: e.y - 14 + Math.sin(a) * 22, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, r: 15, dmg: e.atk * 0.85, team: 'enemy', kind: 'beam', ang: a, life: 2.3, knock: 180 });
          addEffect({ type: 'slash', x: e.x + Math.cos(a) * 20, y: e.y - 14 + Math.sin(a) * 16, ang: a, r: 64, arc: 1.5, t: 0, dur: 0.16, color: '#ff7a3d', enemy: true });
          A.sfx('swing');
        });
      }
    } else if (atk === 'meteor') {
      A.sfx('phase2');
      const n = 8;
      for (let i = 0; i < n; i++) {
        let zx, zy;
        if (i < 3) { const a = i * 2.1, r = i === 0 ? 0 : 46; zx = p.x + Math.cos(a) * r; zy = p.y + Math.sin(a) * r; }
        else { zx = rand(e.arena.x0 + 30, e.arena.x1 - 30); zy = rand(e.arena.y0 + 30, e.arena.y1 - 30); }
        zx = clamp(zx, e.arena.x0 + 20, e.arena.x1 - 20); zy = clamp(zy, e.arena.y0 + 20, e.arena.y1 - 20);
        addZone({ x: zx, y: zy, r: 46, delay: 1.0 + i * 0.11, dmg: e.atk * 1.15, kind: 'meteor', color: '#ff7a3d', burn: 1.6, kn: 170, src: e.uid });
      }
    }
    e.ai.state = 'recover'; e.ai.t = e.phase === 2 ? 0.32 : 0.45;
  }
  function normAng(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }

  function bossSummonSpawn(e, list) {
    let spawned = 0;
    for (const type of list) {
      if (spawned >= 3) break;
      for (let k = 0; k < 10; k++) {
        const a = rand(0, TAU), r = rand(70, 130);
        const nx = clamp(e.x + Math.cos(a) * r, e.arena.x0 + 30, e.arena.x1 - 30), ny = clamp(e.y + Math.sin(a) * r, e.arena.y0 + 36, e.arena.y1 - 30);
        if (W.blocked(G.area, nx, ny, 12)) continue;
        const m = E.spawnMinion(type, nx, ny, e.uid);
        if (m) { m.aggro = true; m.invuln = 0.5; spawned++; }
        break;
      }
    }
    RPG.UI && RPG.UI.toast(e.name + ' — 하수인 소환!', 'boss');
  }

  /* =====================================================================
   * 상호작용
   * ===================================================================== */
  function findInteract() {
    const p = G.player, area = G.area;
    let best = null, bestD = 1e9;
    function consider(obj, ix, iy, radius, label, action) {
      const d = Math.hypot(p.x - ix, (p.y - 8) - iy);
      if (d > radius || d >= bestD) return;
      bestD = d; best = { obj: obj, x: ix, y: iy, label: label, action: action };
    }
    for (const o of area.objects) {
      if (o.kind === 'npc') {
        const npc = RPG.NPCS[o.id];
        consider(o, o.x, o.y - 10, 44, '대화 — ' + npc.name, () => E.talkTo(o.id));
      } else if (o.kind === 'chest') {
        if (G.flags.chests[o.id]) continue;
        if (o.opened) continue;
        consider(o, o.x, o.y - 8, 36, '보물상자 열기', () => E.openChest(o));
      } else if (o.kind === 'jar') {
        if (o.broken) continue;
        consider(o, o.x, o.y - 8, 32, '항아리 부수기', () => breakJar(o));
      } else if (o.kind === 'spring') {
        consider(o, o.x, o.y - 10, 62, '회복의 샘에서 회복', () => E.useSpring(o));
      } else if (o.kind === 'shrine') {
        consider(o, o.x, o.y - 12, 46, '잔불의 제단에서 회복·저장', () => E.useShrine(o));
      } else if (o.kind === 'sign') {
        consider(o, o.x, o.y - 10, 38, '팻말 읽기', () => E.readSign(o));
      } else if (o.kind === 'building' && o.interact) {
        consider(o, o.interact.x, o.interact.y - 8, 46, o.interact.label || '들어가기', () => E.useInn(o));
      } else if (o.kind === 'shard_altar') {
        if (G.flags.shards.citadel) continue;
        consider(o, o.x, o.y - 14, 48, '성배 조각 제단 조사', () => E.takeShardAltar(o));
      } else if (o.kind === 'seal') {
        if (o.disabled) continue;
        consider(o, o.x, o.y - 8, 62, '옥좌의 봉인문 열기', () => E.tryOpenSeal(o));
      }
    }
    for (const pt of area.portals) {
      consider(pt, pt.x, pt.y - 16, 48, '이동 → ' + pt.label, () => E.travelPortal(pt));
    }
    return best;
  }
  E.findInteract = findInteract;
  E.tryInteract = function () {
    if (G.state !== 'playing') return;
    const p = G.player;
    if (p.attackCd > 0.15) return;
    if (G.nearInteract) { const it = G.nearInteract; it.action(); }
  };

  function breakJar(o) {
    if (o.broken) return;
    o.broken = true; G.flags.jars[o.id] = true;
    if (o.solid) o.solid.disabled = true;
    A.sfx('shatter');
    burst(o.x, o.y - 10, 14, { color: ['#687690', '#4a5568', '#9fb0c8'], spMin: 40, spMax: 150, lifeMin: 0.25, lifeMax: 0.55 });
    const r = Math.random();
    if (r < 0.62) dropGold(o.x, o.y, Math.round(rand(5, 15)), 2);
    else if (r < 0.78) dropPotion(o.x, o.y, Math.random() < 0.65 ? 'hp' : 'mp');
  }
  E.breakJar = breakJar;

  E.openChest = function (o) {
    if (G.flags.chests[o.id]) return;
    G.flags.chests[o.id] = true; o.opened = true;
    A.sfx('chest');
    burst(o.x, o.y - 14, 20, { color: ['#ffe08a', '#ffd24a', '#ffffff'], spMin: 40, spMax: 160, up: -60, g: 120, lifeMin: 0.4, lifeMax: 0.9, glow: true });
    lightFlash(o.x, o.y - 14, 100, [255, 220, 120], 0.4);
    const loot = o.loot || {}, msgs = [];
    const p = G.player;
    if (loot.gold) { p.gold += loot.gold; msgs.push(loot.gold + ' 골드'); }
    if (loot.potions) for (const k of Object.keys(loot.potions)) { const pk = (k === 'pot_hp' || k === 'hp') ? 'hp' : 'mp'; p.potions[pk] = (p.potions[pk] || 0) + loot.potions[k]; msgs.push(RPG.ITEMS['pot_' + pk].name + ' ×' + loot.potions[k]); }
    if (loot.item) { p.owned[loot.item] = true; const it = RPG.ITEMS[loot.item]; msgs.push('[' + it.name + ']'); if (it.slot === 'relic' && !p.equipment.relic) E.equipItem(loot.item, true); else if (it.slot === 'weapon' && it.cls === p.cls) { /* keep */ } }
    RPG.UI && RPG.UI.toast('보물상자: ' + msgs.join(', '), 'loot');
    addFloater(o.x, o.y - 28, msgs[0] || '보물!', '#ffe08a', 9);
    E.saveGame(true);
  };

  E.useSpring = function (o) {
    if (o.cool > 0) { RPG.UI && RPG.UI.toast('샘이 잠시 가라앉아 있습니다. (' + Math.ceil(o.cool) + '초)', 'info'); A.sfx('deny'); return; }
    const p = G.player, st = E.getStats(p);
    p.hp = st.maxHp; p.mp = st.maxMp; p.stam = 100; p.burnT = 0; p.slowT = 0;
    o.cool = 20;
    A.sfx('shrine');
    burst(o.x, o.y - 24, 24, { color: ['#7fd8ff', '#bff0ff', '#ffffff'], spMin: 30, spMax: 120, up: -70, lifeMin: 0.5, lifeMax: 1.0, glow: true });
    addEffect({ type: 'ring', x: o.x, y: o.y - 20, t: 0, dur: 0.6, r0: 10, r1: 70, color: '#7fd8ff', width: 3 });
    RPG.UI && RPG.UI.toast('회복의 샘 — 체력과 마나가 모두 회복되었습니다.', 'heal');
    E.saveGame(true);
  };
  E.useShrine = function (o) {
    const p = G.player, st = E.getStats(p);
    const healed = p.hp < st.maxHp || p.mp < st.maxMp;
    p.hp = st.maxHp; p.mp = st.maxMp; p.stam = 100; p.burnT = 0; p.slowT = 0;
    A.sfx('shrine');
    burst(o.x, o.y - 30, 26, { color: ['#ffb85a', '#ffe08a', '#ffffff'], spMin: 30, spMax: 110, up: -80, lifeMin: 0.5, lifeMax: 1.1, glow: true });
    addEffect({ type: 'ring', x: o.x, y: o.y - 10, t: 0, dur: 0.6, r0: 8, r1: 64, color: '#ffb85a', width: 3 });
    addEffect({ type: 'pillar', x: o.x, y: o.y, t: 0, dur: 0.5, color: '#ffd8a0', w: 30 });
    RPG.UI && RPG.UI.toast('잔불의 제단 — ' + (healed ? '체력과 마나가 회복되고 ' : '') + '진행 상황이 저장되었습니다.', 'heal');
    E.saveGame(true);
  };
  E.useInn = function (o) {
    const p = G.player, st = E.getStats(p);
    if (o.cool > 0) { RPG.UI && RPG.UI.toast('여관 주인이 잠시 후 다시 오라 합니다. (' + Math.ceil(o.cool) + '초)', 'info'); return; }
    o.cool = 15;
    p.hp = st.maxHp; p.mp = st.maxMp; p.stam = 100; p.burnT = 0; p.slowT = 0;
    A.sfx('potion'); A.sfx('shrine');
    burst(p.x, p.y - 14, 16, { color: ['#ffe08a', '#bff0ff', '#ffffff'], spMin: 20, spMax: 90, up: -60, lifeMin: 0.4, lifeMax: 0.9, glow: true });
    RPG.UI && RPG.UI.toast('여관에서 푹 쉬었다. 체력과 마나가 회복되고 저장되었습니다.', 'heal');
    E.saveGame(true);
  };
  E.readSign = function (o) {
    E.openDialog({ name: '팻말', title: '', sprite: null, text: o.text || '…', choices: [{ label: '닫기', act: () => E.closeDialog() }] });
  };
  E.takeShardAltar = function (o) {
    if (G.flags.shards.citadel) return;
    G.flags.shards.citadel = true;
    A.sfx('quest'); addShake(5);
    addEffect({ type: 'flash', x: o.x, y: o.y - 30, r: 150, color: [255, 220, 120], t: 0, dur: 0.6 });
    addEffect({ type: 'pillar', x: o.x, y: o.y, t: 0, dur: 0.7, color: '#ffe9a8', w: 40 });
    burst(o.x, o.y - 30, 30, { color: ['#ffe08a', '#ffd24a', '#ffffff'], spMin: 40, spMax: 180, up: -60, lifeMin: 0.5, lifeMax: 1.1, glow: true });
    lightFlash(o.x, o.y - 30, 180, [255, 220, 120], 0.5);
    RPG.UI && RPG.UI.showBanner('성배 조각 획득! (' + E.shardCount() + '/3)', '성채의 조각 — 세 조각이 모두 모였다');
    RPG.UI && RPG.UI.toast(E.shardCount() === 3 ? '세 조각이 모두 모였다! 북쪽 옥좌의 봉인문으로 가자.' : '성배 조각을 얻었다. (' + E.shardCount() + '/3)', 'quest');
    E.saveGame(true);
  };
  E.tryOpenSeal = function (o) {
    if (o.disabled || G.flags.sealOpen) return;
    const n = E.shardCount();
    if (n >= 3) {
      o.disabled = true; G.flags.sealOpen = true;
      if (o.solid) o.solid.disabled = true;
      A.sfx('unlock'); addShake(10);
      addEffect({ type: 'nova', x: o.x, y: o.y - 20, t: 0, dur: 0.8, r: 130, color: '#ffe08a' });
      addEffect({ type: 'pillar', x: o.x, y: o.y - 10, t: 0, dur: 0.8, color: '#ffe9a8', w: 96 });
      burst(o.x, o.y - 24, 34, { color: ['#ffe08a', '#a48bff', '#ffffff', '#ff8a4a'], spMin: 50, spMax: 220, lifeMin: 0.4, lifeMax: 1.0, glow: true });
      lightFlash(o.x, o.y - 20, 200, [255, 220, 150], 0.6);
      RPG.UI && RPG.UI.showBanner('옥좌의 봉인이 풀렸다', '세 성배 조각의 빛이 문을 열었다');
      RPG.UI && RPG.UI.toast('봉인문이 열렸다. 안쪽에서 거대한 기운이 느껴진다…', 'quest');
      E.saveGame(true);
    } else {
      A.sfx('sealed');
      addShake(3);
      E.openDialog({ name: '옥좌의 봉인문', title: '', sprite: null, text: '거대한 봉인문이 닫혀 있다. 문에는 세 개의 홈이 있고, 그중 ' + n + '개의 빛이 맥동한다.\n성배 조각 3개가 모두 모여야 봉인이 풀릴 것이다. (보유 ' + n + '/3)', choices: [{ label: '닫기', act: () => E.closeDialog() }] });
    }
  };
  E.travelPortal = function (pt) {
    if (pt.cooldown > 0) return;
    A.sfx('portal');
    G.fade = 1;
    const to = pt.to, spawn = pt.spawn;
    E.after(0.12, () => { E.enterArea(to, spawn); });
    pt.cooldown = 1;
  };

  /* ---------- NPC 대화 ---------- */
  E.openDialog = function (node) {
    G.dialog = node;
    E.setState('dialog');
    RPG.UI && RPG.UI.openDialog(node);
  };
  E.closeDialog = function () {
    G.dialog = null;
    if (RPG.UI) RPG.UI.closeDialog();
    E.setState('playing');
    E.saveGame(true);
  };
  E.chooseDialog = function (i) {
    if (!G.dialog || !G.dialog.choices) return;
    const ch = G.dialog.choices[i];
    if (!ch) return;
    A.sfx('ui');
    if (ch.act) ch.act(); else E.closeDialog();
  };

  E.talkTo = function (npcId) {
    const F = G.flags, Q = G.quests, p = G.player;
    const n = E.shardCount();
    if (npcId === 'elder') {
      if (!F.talked.elder) {
        E.openDialog({
          name: RPG.NPCS.elder.name, title: RPG.NPCS.elder.title, sprite: 'npc_elder',
          text: '…떠돌이 모험가여, 마침 잘 왔네.\n\n에테리아의 성배 「잔불의 성배」가 부서진 이야기를 아는가? 왕국의 성기사단장이었던 말라카이가 성배를 탐내 스스로 부쉈고, 그 파편의 힘으로 흑요석 성채에 올라 어둠의 군주가 되었지.\n\n성배는 세 조각으로 나뉘어 흩어졌네. 숲의 수호자, 묘지의 골렘… 그리고 성채 안의 제단. 세 조각을 모아 성채 옥좌의 봉인을 풀고, 말라카이를 쓰러뜨려 주게.',
          choices: [
            { label: '잔불의 성배를 되찾겠습니다. (퀘스트 수락)', act: () => { F.talked.elder = true; Q.main.active = true; A.sfx('quest'); RPG.UI && RPG.UI.toast('메인 퀘스트 시작: 잔불의 성배', 'quest'); E.closeDialog(); } },
            { label: '아직 준비가 안 됐습니다. (나중에)', act: () => E.closeDialog() }
          ]
        });
        return;
      }
      if (F.defeated.malachai) {
        E.openDialog({ name: RPG.NPCS.elder.name, title: RPG.NPCS.elder.title, sprite: 'npc_elder', text: '성배의 잔불이 다시 타오르고 있네. 자네 덕분에 여명의 마을에도 진짜 새벽이 찾아왔어. 고맙네, 진정한 성기사여.', choices: [{ label: '닫기', act: () => E.closeDialog() }] });
        return;
      }
      const lines = [];
      if (n === 0) lines.push('첫 조각은 동쪽 속삭임의 숲 깊은 곳, 뒤틀린 고목 「숲의 수호자」가 지키고 있네. 숲 북쪽 공터로 가게.');
      else if (n === 1) lines.push('숲의 조각을 얻었군! 다음은 숲 북서쪽으로 이어진 가라앉은 지하묘지일세. 묘실 깊은 곳의 「묘지의 골렘」이 두 번째 조각을 지키고 있지.');
      else if (n === 2) lines.push('두 조각이라니 대단하군. 마지막 조각은 지하묘지 동쪽 끝, 흑요석 성채 안의 제단에 잠들어 있네. 성채는 용암과 흑기사가 가득하지.');
      else if (!F.sealOpen) lines.push('세 조각이 모두 모였군! 성채 안쪽 옥좌의 봉인문에 세 조각의 빛을 비추게. 봉인이 풀리면 말라카이가 기다리고 있을 걸세.');
      else lines.push('봉인이 풀렸군… 부디 살아 돌아오게. 마을의 잔불이 자네를 기다리고 있네.');
      lines.push('', '지친다면 마을의 회복 샘(광장 동쪽)에서 쉬어 가게. 대장장이 보른과 치유사 리아나도 자네를 도와줄 걸세.');
      E.openDialog({ name: RPG.NPCS.elder.name, title: RPG.NPCS.elder.title, sprite: 'npc_elder', text: lines.join('\n'), choices: [{ label: '닫기', act: () => E.closeDialog() }] });
      return;
    }
    if (npcId === 'boren') {
      const q = Q.goblin, qd = RPG.QUESTS.goblin;
      if (q.state === 'none') {
        E.openDialog({
          name: RPG.NPCS.boren.name, title: RPG.NPCS.boren.title, sprite: 'npc_boren',
          text: '흥, 모험가인가? 마침 잘 됐군. 속삭임의 숲의 고블린 놈들이 내 대장간 광석을 훔쳐 갔어. 5마리만 혼내 주게.\n\n보상은 두둑이 주지. 장비도 팔고 있으니 골드가 있으면 둘러보게.',
          choices: [
            { label: '고블린 5마리를 처치하겠습니다. (수락)', act: () => { q.state = 'active'; q.progress = 0; A.sfx('quest'); RPG.UI && RPG.UI.toast('사이드 퀘스트: 보른의 부탁 (고블린 0/5)', 'quest'); E.closeDialog(); } },
            { label: '상점 열기', act: () => { E.closeDialog(); E.openShop('boren'); } },
            { label: '닫기', act: () => E.closeDialog() }
          ]
        });
      } else if (q.state === 'active') {
        E.openDialog({
          name: RPG.NPCS.boren.name, title: RPG.NPCS.boren.title, sprite: 'npc_boren',
          text: '고블린 처치는 ' + q.progress + '/' + qd.goal.count + ' 진행 중이군. 녀석들은 속삭임의 숲 곳곳에 흩어져 있어. 장비는 필요한가?',
          choices: [
            { label: '상점 열기', act: () => { E.closeDialog(); E.openShop('boren'); } },
            { label: '닫기', act: () => E.closeDialog() }
          ]
        });
      } else if (q.state === 'ready') {
        E.openDialog({
          name: RPG.NPCS.boren.name, title: RPG.NPCS.boren.title, sprite: 'npc_boren',
          text: '좋아! 고블린 5마리를 모두 처치했군. 약속한 보상일세. 90 골드와 체력 포션 2개를 받게.',
          choices: [
            { label: '보상 받기', act: () => { q.state = 'done'; p.gold += qd.reward.gold; p.potions.hp += qd.reward.potions.pot_hp; A.sfx('chest'); RPG.UI && RPG.UI.toast('보른의 부탁 완료 — 90 골드, 체력 포션 ×2', 'quest'); E.saveGame(true); E.closeDialog(); } },
            { label: '상점 열기', act: () => { E.closeDialog(); E.openShop('boren'); } }
          ]
        });
      } else {
        E.openDialog({
          name: RPG.NPCS.boren.name, title: RPG.NPCS.boren.title, sprite: 'npc_boren',
          text: '대장간에 불이 활활 타오르고 있지. 장비를 손에 넣고 싶다면 사양 말게.',
          choices: [
            { label: '상점 열기', act: () => { E.closeDialog(); E.openShop('boren'); } },
            { label: '닫기', act: () => E.closeDialog() }
          ]
        });
      }
      return;
    }
    if (npcId === 'liana') {
      const q = Q.herb, qd = RPG.QUESTS.herb;
      const canHeal = !(RPG.UI && RPG.UI.healCool > 0);
      const healChoice = { label: '치료 받기 (무료 회복)', act: () => { const st = E.getStats(p); p.hp = st.maxHp; p.mp = st.maxMp; p.stam = 100; A.sfx('shrine'); burst(p.x, p.y - 14, 16, { color: ['#9cffb4', '#ffffff', '#bff0ff'], spMin: 20, spMax: 90, up: -60, lifeMin: 0.4, lifeMax: 0.9, glow: true }); RPG.UI && (RPG.UI.healCool = 15); RPG.UI && RPG.UI.toast('리아나의 치유之光으로 상처가 감쪽같이 사라졌다.', 'heal'); E.closeDialog(); } };
      if (q.state === 'none') {
        E.openDialog({
          name: RPG.NPCS.liana.name, title: RPG.NPCS.liana.title, sprite: 'npc_liana',
          text: '어서 오세요. 상처에는 약이 가장 좋죠.\n…혹시 속삭임의 숲에서 슬라임을 마주치면 도와줄 수 있나요? 슬라임 3마리만 잡아 주시면 약초 대신 포션을 드릴게요.',
          choices: [
            { label: '슬라임 3마리를 잡아 오겠습니다. (수락)', act: () => { q.state = 'active'; q.progress = 0; A.sfx('quest'); RPG.UI && RPG.UI.toast('사이드 퀘스트: 리아나의 약초 (슬라임 0/3)', 'quest'); E.closeDialog(); } },
            { label: '포션 상점 열기', act: () => { E.closeDialog(); E.openShop('liana'); } },
            healChoice,
            { label: '닫기', act: () => E.closeDialog() }
          ]
        });
      } else if (q.state === 'active') {
        E.openDialog({
          name: RPG.NPCS.liana.name, title: RPG.NPCS.liana.title, sprite: 'npc_liana',
          text: '슬라임 처치는 ' + q.progress + '/' + qd.goal.count + ' 진행 중이네요. 부디 다치지 마세요.',
          choices: [{ label: '포션 상점 열기', act: () => { E.closeDialog(); E.openShop('liana'); } }, healChoice, { label: '닫기', act: () => E.closeDialog() }]
        });
      } else if (q.state === 'ready') {
        E.openDialog({
          name: RPG.NPCS.liana.name, title: RPG.NPCS.liana.title, sprite: 'npc_liana',
          text: '슬라임 3마리를 잡아 오셨네요! 약속대로 60 골드와 마나 포션 2개를 드릴게요.',
          choices: [
            { label: '보상 받기', act: () => { q.state = 'done'; p.gold += qd.reward.gold; p.potions.mp += qd.reward.potions.pot_mp; A.sfx('chest'); RPG.UI && RPG.UI.toast('리아나의 약초 완료 — 60 골드, 마나 포션 ×2', 'quest'); E.saveGame(true); E.closeDialog(); } },
            { label: '포션 상점 열기', act: () => { E.closeDialog(); E.openShop('liana'); } },
            healChoice
          ]
        });
      } else {
        E.openDialog({
          name: RPG.NPCS.liana.name, title: RPG.NPCS.liana.title, sprite: 'npc_liana',
          text: '언제든 상처를 치유해 드릴게요. 포션도 넉넉히 있어요.',
          choices: [{ label: '포션 상점 열기', act: () => { E.closeDialog(); E.openShop('liana'); } }, healChoice, { label: '닫기', act: () => E.closeDialog() }]
        });
      }
    }
  };

  /* ---------- 상점 / 장비 / 포션 ---------- */
  E.openShop = function (shopId) {
    G.shop = shopId;
    E.setState('shop');
    RPG.UI && RPG.UI.openShop(shopId);
  };
  E.closeShop = function () { G.shop = null; RPG.UI && RPG.UI.closeShop(); E.setState('playing'); E.saveGame(true); };
  E.shopItemState = function (id) {
    const it = RPG.ITEMS[id], p = G.player;
    if (!it) return { can: false, reason: '' };
    if (it.slot === 'potion') return { can: p.gold >= it.price, reason: p.gold >= it.price ? '' : '골드 부족' };
    if (p.owned[id]) return { can: false, owned: true, reason: '보유 중' };
    if (it.cls && it.cls !== p.cls) return { can: false, hidden: true };
    if (it.reqShards && E.shardCount() < it.reqShards) return { can: false, reason: '성배 조각 ' + it.reqShards + '개 필요' };
    if (p.gold < it.price) return { can: false, reason: '골드 부족' };
    return { can: true, reason: '' };
  };
  E.buyItem = function (id) {
    const p = G.player, it = RPG.ITEMS[id], st = E.shopItemState(id);
    if (!st.can) { A.sfx('deny'); if (st.reason) RPG.UI && RPG.UI.shopMessage(st.reason); return false; }
    p.gold -= it.price;
    if (it.slot === 'potion') {
      const k = id === 'pot_hp' ? 'hp' : 'mp';
      p.potions[k] = (p.potions[k] || 0) + 1;
      A.sfx('potion');
      RPG.UI && RPG.UI.shopMessage(it.name + '을(를) 구입했습니다.');
    } else {
      p.owned[id] = true;
      E.equipItem(id, true);
      A.sfx('uiBuy');
      RPG.UI && RPG.UI.shopMessage(it.name + '을(를) 구입하고 장착했습니다!');
      RPG.UI && RPG.UI.toast('장비 장착: ' + it.name, 'loot');
    }
    E.saveGame(true);
    RPG.UI && RPG.UI.refreshShop && RPG.UI.refreshShop();
    return true;
  };
  E.equipItem = function (id, silent) {
    const p = G.player, it = RPG.ITEMS[id];
    if (!it || !p.owned[id] || it.slot === 'potion') return false;
    p.equipment[it.slot] = id;
    E.clampVitals();
    if (!silent) { A.sfx('uiBuy'); RPG.UI && RPG.UI.toast(it.name + ' 장착', 'info'); }
    E.saveGame(true);
    RPG.UI && RPG.UI.refreshInventory && RPG.UI.refreshInventory();
    return true;
  };
  E.usePotion = function (kind) {
    const p = G.player, st = E.getStats(p);
    if (!p || p.dead || p.potCd[kind] > 0) return false;
    if ((p.potions[kind] || 0) <= 0) { A.sfx('deny'); RPG.UI && RPG.UI.toast((kind === 'hp' ? '체력' : '마나') + ' 포션이 없습니다.', 'bad'); return false; }
    p.potions[kind]--; p.potCd[kind] = 0.7;
    if (kind === 'hp') { const heal = Math.round(45 + st.maxHp * 0.25); p.hp = Math.min(st.maxHp, p.hp + heal); addFloater(p.x, p.y - 40, '+' + heal, '#7dff9a', 10); burst(p.x, p.y - 14, 12, { color: ['#7dff9a', '#ffffff', '#bfffd0'], spMin: 20, spMax: 80, up: -50, lifeMin: 0.4, lifeMax: 0.8, glow: true }); }
    else { const gain = Math.round(st.maxMp * 0.45); p.mp = Math.min(st.maxMp, p.mp + gain); addFloater(p.x, p.y - 40, '+' + gain + ' MP', '#7dd8ff', 10); burst(p.x, p.y - 14, 12, { color: ['#7dd8ff', '#ffffff', '#bff0ff'], spMin: 20, spMax: 80, up: -50, lifeMin: 0.4, lifeMax: 0.8, glow: true }); }
    A.sfx('potion');
    return true;
  };

  /* ---------- 오버레이 (인벤토리/지도/일시정지) ---------- */
  E.openInventory = function () { if (G.state !== 'playing') return; E.setState('inventory'); RPG.UI && RPG.UI.openInventory(); };
  E.openMap = function () { if (G.state !== 'playing') return; E.setState('map'); RPG.UI && RPG.UI.openMap(); };
  E.openPause = function () { if (G.state !== 'playing') return; E.setState('pause'); RPG.UI && RPG.UI.openPause(); };
  E.closeOverlay = function () { if (RPG.UI) RPG.UI.closeOverlays && RPG.UI.closeOverlays(); if (G.state !== 'playing' && G.state !== 'dialog') E.setState('playing'); };

  /* ---------- 엔딩 ---------- */
  E.showVictory = function () {
    G.flags.endingSeen = true;
    E.setState('victory');
    A.sfx('levelup'); A.setBgm('village');
    E.saveGame(true);
    if (RPG.UI && RPG.UI.showVictory) RPG.UI.showVictory();
  };
  E.continueExploring = function () {
    if (RPG.UI && RPG.UI.hideOverlays) RPG.UI.hideOverlays();
    E.setState('playing');
  };

  /* =====================================================================
   * 퀘스트 트래커 데이터
   * ===================================================================== */
  E.getMainStep = function () {
    if (!G.quests.main.active) return 0;
    if (!G.flags.talked.elder) return 0;
    if (!G.flags.shards.forest) return 1;
    if (!G.flags.shards.catacombs) return 2;
    if (!G.flags.shards.citadel) return 3;
    if (!G.flags.sealOpen) return 4;
    if (!G.flags.defeated.malachai) return 5;
    return 6;
  };
  E.getTracker = function () {
    const out = [];
    const qs = RPG.QUESTS.main.steps, step = E.getMainStep();
    if (G.quests.main.active) {
      out.push({ type: 'main', title: RPG.QUESTS.main.title, text: step >= qs.length ? '완료 — 에테리아에 새벽이 왔다' : qs[step].text, step: step, total: qs.length, shards: E.shardCount() });
    } else {
      out.push({ type: 'main', title: RPG.QUESTS.main.title, text: '여명의 마을 촌장 엘드린을 찾아가자', step: 0, total: qs.length, shards: 0, inactive: true });
    }
    for (const qid of ['goblin', 'herb']) {
      const q = G.quests[qid], qd = RPG.QUESTS[qid];
      if (q.state === 'active') out.push({ type: 'side', title: qd.title, text: qd.desc + ' (' + q.progress + '/' + qd.goal.count + ')', progress: q.progress, count: qd.goal.count });
      else if (q.state === 'ready') out.push({ type: 'side', title: qd.title, text: '목표 달성! ' + (qd.giver === 'boren' ? '보른' : '리아나') + '에게 보고하자', ready: true });
    }
    return out;
  };

  /* =====================================================================
   * 메인 스텝
   * ===================================================================== */
  function step(realDt) {
    G.realTime += realDt;
    if (G.state === 'title') { updateTitle(realDt); return; }
    if (G.state === 'classSelect' || G.state === 'intro') { return; }
    if (G.state === 'dialog' || G.state === 'shop' || G.state === 'inventory' || G.state === 'map' || G.state === 'pause' || G.state === 'victory') {
      // keep ambient/floaters subtly alive behind overlay
      updateEffectsOnly(realDt);
      return;
    }
    if (G.state === 'dead') {
      const dt0 = realDt * 0.4;
      updateEffectsOnly(dt0); updateEnemies(dt0); updateProjectiles(dt0); updateZones(dt0); updateCamera(realDt);
      return;
    }
    if (G.state !== 'playing') return;
    if (G.hitstop > 0) { G.hitstop -= realDt; return; }
    let dt = realDt;
    if (G.slowmo > 0) { G.slowmo -= realDt; dt *= 0.35; }
    G.time += dt;
    if (G.player) G.player.playTime += dt;
    // timers
    for (let i = G.timers.length - 1; i >= 0; i--) { const t = G.timers[i]; t.t -= dt; if (t.t <= 0) { G.timers.splice(i, 1); try { t.fn(); } catch (err) { console.error(err); } } }
    // objects cooldown
    for (const o of G.area.objects) if (o.cool > 0) o.cool -= dt;
    for (const pt of G.area.portals) if (pt.cooldown > 0) pt.cooldown -= dt;

    updatePlayer(dt);
    // boss trigger
    if (G.area.arena && !G.boss && !G.flags.defeated[G.area.def.boss.id]) {
      const ar = G.area.arena, p = G.player;
      if (p.x > ar.px && p.x < ar.px + ar.pw && p.y > ar.py && p.y < ar.py + ar.ph) E.spawnBoss(G.area.def.boss.id);
    }
    updateEnemies(dt);
    updateProjectiles(dt);
    updateZones(dt);
    updateTraps(dt);
    updatePickups(dt);
    updateEffectsOnly(dt);
    updateAmbient(dt, true);
    updateCamera(realDt);
    // near interact
    G.nearInteract = findInteract();
    // autosave
    G.autosaveT += realDt;
    if (G.autosaveT > 30) { G.autosaveT = 0; E.saveGame(true); }
    // fade
    if (G.fade > 0) G.fade = Math.max(0, G.fade - realDt * 3.5);
  }

  function updateEffectsOnly(dt) {
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const q = G.particles[i];
      q.life -= dt;
      if (q.life <= 0) { G.particles.splice(i, 1); continue; }
      q.vy += q.g * dt; if (q.drag) { q.vx *= Math.pow(0.02, dt * q.drag * 0.5); q.vy *= Math.pow(0.02, dt * q.drag * 0.5); }
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
    for (let i = G.effects.length - 1; i >= 0; i--) { const ef = G.effects[i]; ef.t += dt; if (ef.t >= ef.dur) G.effects.splice(i, 1); }
    for (let i = G.floaters.length - 1; i >= 0; i--) { const f = G.floaters[i]; f.t += dt; f.y += f.vy * dt; f.vy *= Math.pow(0.25, dt); if (f.t >= f.dur) G.floaters.splice(i, 1); }
    if (G.cam.shake > 0) G.cam.shake = Math.max(0, G.cam.shake - dt * 34);
    if (G.state !== 'playing' && G.area) updateAmbient(dt, false);
  }

  function updateCamera(dt, snap) {
    const p = G.player, area = G.area, v = G.view;
    if (!p || !area) return;
    let tx = p.x - v.w / 2, ty = p.y - 12 - v.h / 2;
    tx = clamp(tx, 0, Math.max(0, area.tw - v.w)); ty = clamp(ty, 0, Math.max(0, area.th - v.h));
    if (snap) { G.cam.x = tx; G.cam.y = ty; }
    else { const k = 1 - Math.pow(0.001, dt); G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k; }
    if (G.cam.shake > 0.1) { G.cam.sx = rand(-1, 1) * G.cam.shake; G.cam.sy = rand(-1, 1) * G.cam.shake; } else { G.cam.sx = 0; G.cam.sy = 0; }
    G.cam.x = clamp(G.cam.x, 0, Math.max(0, area.tw - v.w)); G.cam.y = clamp(G.cam.y, 0, Math.max(0, area.th - v.h));
  }

  /* ---------- 환경 파티클 (반딧불, 잎, 먼지, 불씨) ---------- */
  function updateAmbient(dt, active) {
    const area = G.area; if (!area) return;
    const amb = area.def.ambient, v = G.view;
    const want = amb === 'embers' ? 34 : amb === 'leaves' ? 30 : amb === 'dust' ? 26 : 22;
    while (G.ambient.length < want) {
      const x = G.cam.x + rand(-20, v.w + 20), y = G.cam.y + rand(-20, v.h + 20);
      G.ambient.push(spawnAmbient(amb, x, y, v));
    }
    for (let i = G.ambient.length - 1; i >= 0; i--) {
      const a = G.ambient[i];
      a.t += dt;
      if (amb === 'fireflies') { a.x += Math.sin(a.t * a.f + a.ph) * 14 * dt + a.vx * dt; a.y += Math.cos(a.t * a.f * 0.7) * 10 * dt + a.vy * dt; a.a = 0.35 + 0.65 * Math.abs(Math.sin(a.t * 1.7 + a.ph)); }
      else if (amb === 'leaves') { a.x += (a.vx + Math.sin(a.t * 1.5 + a.ph) * 18) * dt; a.y += a.vy * dt; a.rot += dt * 1.5; }
      else if (amb === 'dust') { a.x += a.vx * dt; a.y += a.vy * dt; a.a = 0.25 + 0.35 * Math.sin(a.t * 1.2 + a.ph); }
      else if (amb === 'embers') { a.x += Math.sin(a.t * 2 + a.ph) * 20 * dt; a.y -= a.vy * dt; a.a = Math.max(0, 1 - a.t / a.life); }
      if (a.t > a.life || a.x < G.cam.x - 60 || a.x > G.cam.x + v.w + 60 || a.y < G.cam.y - 60 || a.y > G.cam.y + v.h + 60) {
        G.ambient[i] = spawnAmbient(amb, G.cam.x + rand(0, v.w), amb === 'embers' ? G.cam.y + v.h + 10 : G.cam.y + rand(0, v.h), v);
      }
    }
  }
  function spawnAmbient(amb, x, y, v) {
    if (amb === 'fireflies') return { x: x, y: y, vx: rand(-8, 8), vy: rand(-8, 8), t: 0, life: rand(4, 8), f: rand(0.8, 1.8), ph: rand(0, TAU), a: 1, kind: 'firefly' };
    if (amb === 'leaves') return { x: x, y: y - rand(0, 80), vx: rand(-14, 6), vy: rand(16, 34), t: 0, life: rand(5, 9), rot: rand(0, TAU), ph: rand(0, TAU), a: 0.85, color: pick(['#6f8f3a', '#8a7a2a', '#b06a2a', '#4f7a3a']), kind: 'leaf' };
    if (amb === 'dust') return { x: x, y: y, vx: rand(-6, 6), vy: rand(-10, 4), t: 0, life: rand(4, 8), ph: rand(0, TAU), a: 0.5, kind: 'dust' };
    return { x: x, y: y, vx: rand(-5, 5), vy: rand(14, 42), t: 0, life: rand(1.5, 3.2), ph: rand(0, TAU), a: 0.9, kind: 'ember' };
  }

  /* =====================================================================
   * 렌더링 — 월드
   * ===================================================================== */
  function drawWorld() {
    const area = G.area, p = G.player, v = G.view, cam = { x: Math.round(G.cam.x + G.cam.sx), y: Math.round(G.cam.y + G.cam.sy) };
    const cw = v.w, ch = v.h;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, cw, ch);
    if (!area) return;
    // ground
    ctx.drawImage(area.ground, cam.x, cam.y, cw, ch, 0, 0, cw, ch);
    // animated tiles
    const tx0 = Math.floor(cam.x / TILE), tx1 = Math.ceil((cam.x + cw) / TILE), ty0 = Math.floor(cam.y / TILE), ty1 = Math.ceil((cam.y + ch) / TILE);
    const tframe = Math.floor(G.time * 3.2);
    for (const a of area.animated) {
      if (a.tx < tx0 || a.tx > tx1 || a.ty < ty0 || a.ty > ty1) continue;
      ctx.drawImage(S.tile(area.theme, a.ch, a.v, (tframe + a.tx + a.ty) % 3), a.tx * TILE - cam.x, a.ty * TILE - cam.y);
    }
    // ground effects: traps, zones, ground rings
    for (const t of G.traps) {
      const sx = t.x - cam.x, sy = t.y - cam.y;
      ctx.save();
      ctx.strokeStyle = t.arm > 0 ? 'rgba(200,160,90,0.5)' : '#c98f3e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sx, sy, 12, 7, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#8a5c22'; ctx.beginPath(); ctx.ellipse(sx, sy, 7, 4, 0, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#6fd18a'; ctx.fillRect(sx - 1, sy - 3, 2, 2); ctx.fillRect(sx - 6, sy + 1, 2, 2); ctx.fillRect(sx + 4, sy, 2, 2);
      if (t.arm <= 0) { ctx.strokeStyle = 'rgba(156,255,180,' + (0.25 + 0.2 * Math.sin(G.time * 6)) + ')'; ctx.beginPath(); ctx.arc(sx, sy, 14 + Math.sin(G.time * 4) * 2, 0, TAU); ctx.stroke(); }
      ctx.restore();
    }
    for (const z of G.zones) drawZone(ctx, z, cam);
    // below-layer effects (rings, oasis, etc.)
    for (const ef of G.effects) if (ef.type === 'ring' || ef.type === 'oath' || ef.type === 'spawn' || ef.type === 'nova' || ef.type === 'smite') drawEffect(ctx, ef, cam);

    // ---- y-sorted entities ----
    const list = [];
    for (const pr of area.props) { if (pr.x < cam.x - 60 || pr.x > cam.x + cw + 60 || pr.y < cam.y - 20 || pr.y > cam.y + ch + 90) continue; list.push({ sortY: pr.sortY, kind: 'spr', c: pr.c, x: pr.x, y: pr.y, ax: pr.ax, ay: pr.ay }); }
    for (const o of area.objects) {
      if (o.x < cam.x - 140 || o.x > cam.x + cw + 140 || o.y < cam.y - 100 || o.y > cam.y + ch + 120) continue;
      if (o.kind === 'jar' && o.broken) continue;
      list.push({ sortY: o.sortY !== undefined ? o.sortY : o.y, kind: 'obj', o: o });
    }
    for (const pt of area.portals) list.push({ sortY: pt.sortY, kind: 'portal', o: pt });
    for (const tr of area.torches) { if (tr.x < cam.x - 30 || tr.x > cam.x + cw + 30 || tr.y < cam.y - 30 || tr.y > cam.y + ch + 40) continue; list.push({ sortY: tr.sortY, kind: 'torch', o: tr }); }
    for (const e of G.enemies) { if (e.x < cam.x - 90 || e.x > cam.x + cw + 90 || e.y < cam.y - 60 || e.y > cam.y + ch + 110) continue; list.push({ sortY: e.y, kind: 'enemy', e: e }); }
    for (const k of G.pickups) list.push({ sortY: k.y + 2000, kind: 'pickup', k: k });
    if (p) list.push({ sortY: p.y, kind: 'player' });
    list.sort((a, b) => a.sortY - b.sortY);
    for (const it of list) {
      if (it.kind === 'spr') ctx.drawImage(it.c, Math.round(it.x - it.ax - cam.x), Math.round(it.y - it.ay - cam.y));
      else if (it.kind === 'obj') drawObject(ctx, it.o, cam);
      else if (it.kind === 'portal') drawPortal(ctx, it.o, cam);
      else if (it.kind === 'torch') drawTorch(ctx, it.o, cam);
      else if (it.kind === 'enemy') drawEnemy(ctx, it.e, cam);
      else if (it.kind === 'pickup') drawPickup(ctx, it.k, cam);
      else if (it.kind === 'player') drawPlayer(ctx, p, cam);
    }
    // boss barrier visual
    if (G.boss && G.arenaRect) drawBarrier(ctx, G.arenaRect, cam);
    // projectiles
    for (const pr of G.projectiles) drawProjectile(ctx, pr, cam);
    // above-layer effects
    for (const ef of G.effects) if (!(ef.type === 'ring' || ef.type === 'oath' || ef.type === 'spawn' || ef.type === 'nova' || ef.type === 'smite')) drawEffect(ctx, ef, cam);
    // particles
    for (const q of G.particles) drawParticle(ctx, q, cam);
    // lighting
    const extra = [];
    if (p) extra.push({ x: p.x, y: p.y - 14, r: area.theme === 'catacombs' ? 120 : 100, a: 0.9 });
    for (const pr of G.projectiles) { if (pr.kind === 'fireball') extra.push({ x: pr.x, y: pr.y, r: 70, color: [255, 160, 70], a: 0.8, flicker: true, phase: pr.t * 9 }); else if (pr.kind === 'orb_dark' || pr.kind === 'beam') extra.push({ x: pr.x, y: pr.y, r: 64, color: pr.kind === 'beam' ? [255, 110, 60] : [150, 90, 255], a: 0.7, flicker: true, phase: pr.t * 7 }); else if (pr.kind === 'fire_e') extra.push({ x: pr.x, y: pr.y, r: 44, color: [255, 120, 60], a: 0.6 }); else if (pr.kind === 'spirit_bolt') extra.push({ x: pr.x, y: pr.y, r: 38, color: [90, 220, 190], a: 0.45 }); }
    if (p) extra.player = { x: p.x, y: p.y - 14 };
    W.drawLighting(ctx, area, cam, cw, ch, G.time, extra);
    // ambient weather (above lighting)
    drawAmbient(ctx, cam);
    // world text: interact prompt + floaters
    drawFloatText(ctx, cam);
    // enemy windup telegraphs (arc / aim lines)
    for (const e of G.enemies) if (!e.dead && e.state === 'windup') drawEnemyTelegraph(ctx, e, cam);
    // vignette
    drawVignette(cw, ch, area.def.vignette || 0.35);
    // fade
    if (G.fade > 0) { ctx.fillStyle = 'rgba(8,6,16,' + Math.min(1, G.fade) + ')'; ctx.fillRect(0, 0, cw, ch); }
  }

  function drawZone(c, z, cam) {
    const sx = z.x - cam.x, sy = z.y - cam.y;
    const k = clamp(z.t / z.delay, 0, 1);
    c.save();
    const col = z.color || '#ff6a4a';
    c.globalAlpha = 0.30 + k * 0.28;
    c.fillStyle = col;
    c.beginPath(); c.ellipse(sx, sy, z.r * (0.35 + 0.65 * k), z.r * (0.35 + 0.65 * k) * 0.6, 0, 0, TAU); c.fill();
    c.globalAlpha = 0.65 + 0.35 * Math.sin(G.time * 22);
    c.strokeStyle = col; c.lineWidth = 2;
    c.beginPath(); c.ellipse(sx, sy, z.r, z.r * 0.6, 0, 0, TAU); c.stroke();
    c.setLineDash([6, 5]); c.lineDashOffset = -G.time * 30;
    c.strokeStyle = '#ffffff'; c.lineWidth = 1;
    c.beginPath(); c.ellipse(sx, sy, z.r - 3, (z.r - 3) * 0.6, 0, 0, TAU); c.stroke();
    c.restore();
  }

  function drawBarrier(c, r, cam) {
    const x = r.x0 - cam.x, y = r.y0 - cam.y, w = r.x1 - r.x0, h = r.y1 - r.y0;
    c.save();
    const a = 0.45 + 0.25 * Math.sin(G.time * 6);
    c.strokeStyle = 'rgba(255,90,90,' + a + ')'; c.lineWidth = 3; c.setLineDash([10, 6]); c.lineDashOffset = G.time * 24;
    c.strokeRect(x, y, w, h);
    c.strokeStyle = 'rgba(180,120,255,' + (a * 0.6) + ')'; c.lineWidth = 1.5; c.strokeRect(x + 4, y + 4, w - 8, h - 8);
    c.restore();
  }

  function shadow(c, sx, sy, rx, ry) { c.fillStyle = 'rgba(0,0,0,0.34)'; c.beginPath(); c.ellipse(sx, sy, rx, ry || rx * 0.42, 0, 0, TAU); c.fill(); }

  function drawPlayer(c, p, cam) {
    if (!p) return;
    const sx = Math.round(p.x - cam.x), sy = Math.round(p.y - cam.y);
    const set = S.char[p.cls]; if (!set) return;
    const frame = p.moving ? (Math.floor(p.animT) % 4 + 4) % 4 : 0;
    const spr = set[p.dir][frame];
    // shadow
    shadow(c, sx, sy, 12, 5);
    c.save();
    // i-frame blink
    if (p.iframeT > 0 && p.iframeT < 0.5) c.globalAlpha = 0.55 + 0.45 * Math.sin(p.iframeT * 70);
    // oath aura
    if (p.buffs.oath > 0) {
      c.strokeStyle = 'rgba(255,224,138,' + (0.55 + 0.3 * Math.sin(G.time * 8)) + ')'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(sx, sy - 2, 20, 10, 0, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(255,224,138,0.10)'; c.beginPath(); c.ellipse(sx, sy - 16, 20, 24, 0, 0, TAU); c.fill();
    }
    if (p.rollT > 0) {
      // roll: squash + spin hint
      const k = 1 - Math.abs(p.rollT / 0.34 - 0.5) * 2;
      c.translate(sx, sy); c.scale(1 + 0.15 * k, 1 - 0.28 * k); c.translate(-sx, -sy);
    }
    const bobOff = p.attackAnim > 0 ? 1 : 0;
    c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 3 + bobOff);
    c.restore();
    // hurt flash
    if (p.hurtFlash > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(0.55, p.hurtFlash * 2); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 3); c.restore(); }
    // potion / buff indicator small
    if (p.buffs.rangerBuff > 0) { c.strokeStyle = 'rgba(156,255,180,0.5)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(sx, sy - 2, 15, 7, 0, 0, TAU); c.stroke(); }
  }

  function drawEnemy(c, e, cam) {
    const sx = Math.round(e.x - cam.x), sy = Math.round(e.y - cam.y);
    let spr;
    if (e.isBoss) {
      const ph = S.bossFrames[e.sprite]; const frames = ph[Math.min(2, e.phase)] || ph[1];
      const fi = e.state === 'intro' ? 0 : (Math.floor(e.animT) % 4);
      spr = frames[fi];
    } else {
      const fr = S.enemyFrames[e.sprite]; if (!fr) return;
      spr = fr[Math.floor(e.animT) % 4];
    }
    const r = e.r;
    shadow(c, sx, sy, r * (e.isBoss ? 1.25 : 1.05), r * (e.isBoss ? 0.5 : 0.42));
    c.save();
    if (e.spawnT > 0) c.globalAlpha = 0.4 + 0.6 * (1 - e.spawnT / 0.5);
    if (e.invuln > 0 && e.isBoss && e.ai.state === 'transform') c.globalAlpha = 0.7 + 0.3 * Math.sin(G.time * 30);
    const zOff = e.z ? -e.z : 0;
    const dx = sx - Math.floor(spr.width / 2);
    const dy = sy - spr.height + 3 + zOff;
    if (e.face < 0) { c.translate(sx, 0); c.scale(-1, 1); c.drawImage(spr, -Math.floor(spr.width / 2), dy); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; }
    else c.drawImage(spr, dx, dy);
    c.restore();
    if (e.hitFlash > 0) {
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(0.6, e.hitFlash * 5);
      if (e.face < 0) { c.translate(sx, 0); c.scale(-1, 1); c.drawImage(spr, -Math.floor(spr.width / 2), dy); }
      else c.drawImage(spr, dx, dy);
      c.restore(); c.imageSmoothingEnabled = false;
    }
    // status icons
    if (e.burnT > 0) { c.fillStyle = '#ff9a3d'; c.fillRect(sx - 3, sy - spr.height - 4, 3, 3); c.fillRect(sx + 2, sy - spr.height - 6, 2, 2); }
    if (e.rootT > 0) { c.strokeStyle = '#6fd18a'; c.lineWidth = 2; c.beginPath(); c.ellipse(sx, sy, r + 6, (r + 6) * 0.45, 0, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(sx - r, sy - 4); c.lineTo(sx + r, sy + 4); c.stroke(); }
    if (e.slowT > 0) { c.fillStyle = 'rgba(127,216,255,0.35)'; c.beginPath(); c.ellipse(sx, sy - spr.height * 0.45, r + 3, spr.height * 0.45, 0, 0, TAU); c.fill(); }
    if (e.stunT > 0 && !e.isBoss) { for (let i = 0; i < 3; i++) { const a = G.time * 6 + i * 2.1; c.fillStyle = '#ffe45a'; c.fillRect(sx + Math.cos(a) * 10 - 1.5, sy - spr.height - 2 + Math.sin(a) * 3, 3, 3); } }
    // small HP bar for non-boss when damaged
    if (!e.isBoss && e.hp < e.maxHp) {
      const w = Math.max(22, r * 2 + 4), hpg = Math.max(0, e.hp / e.maxHp);
      c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillRect(sx - w / 2 - 1, sy - spr.height - 8, w + 2, 5);
      c.fillStyle = '#e04a4a'; c.fillRect(sx - w / 2, sy - spr.height - 7, w * hpg, 3);
    }
  }

  function drawEnemyTelegraph(c, e, cam) {
    const sx = e.x - cam.x, sy = e.y - cam.y;
    const wind = (e.def && e.def.windup) || 0.5;
    const k = clamp(1 - e.stateT / wind, 0, 1);
    c.save();
    if (e.def && (e.def.behavior === 'ranged' || e.def.behavior === 'summoner')) {
      const a = e.aimAng !== undefined ? e.aimAng : angToPlayer(e);
      c.strokeStyle = 'rgba(255,90,90,' + (0.3 + 0.5 * k) + ')'; c.lineWidth = 1.5; c.setLineDash([5, 4]);
      c.beginPath(); c.moveTo(sx, sy - 10); c.lineTo(sx + Math.cos(a) * 170, sy - 10 + Math.sin(a) * 170); c.stroke();
    } else if (e.def && e.def.behavior === 'melee') {
      const a = Math.atan2(e.faceDy || 0, e.faceDx || 1);
      c.strokeStyle = 'rgba(255,90,90,' + (0.25 + 0.5 * k) + ')'; c.lineWidth = 2;
      c.beginPath(); c.arc(sx, sy - 4, (e.def.range || 38) + 14, a - 0.95, a + 0.95); c.stroke();
    }
    c.restore();
  }

  function drawObject(c, o, cam) {
    const sx = Math.round(o.x - cam.x), sy = Math.round(o.y - cam.y);
    if (o.kind === 'building') {
      const spr = o.sprite; c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2);
      // chimney smoke
      if ((o.id === 'house_elder' || o.id === 'inn' || o.id === 'forge') && Math.random() < 0.10) {
        const off = o.id === 'forge' ? 60 : o.id === 'inn' ? 70 : 78;
        addParticle({ x: o.x + off, y: o.y - 164, vx: rand(4, 14), vy: rand(-22, -12), life: rand(1.0, 1.8), size: rand(3, 6), color: o.id === 'forge' ? '#8a8698' : '#d8d2e0', shape: 'circ', drag: 0.3 });
      }
      return;
    }
    if (o.kind === 'npc') {
      const spec = RPG.NPCS[o.id]; const set = S.char[spec.sprite];
      const bobIdle = (Math.floor(G.realTime * 1.5 + o.x) % 4 === 1) ? 1 : 0;
      const spr = set.down[bobIdle ? 1 : 0];
      shadow(c, sx, sy, 11, 5);
      c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 3);
      // talk indicator
      const d = Math.hypot(G.player.x - o.x, G.player.y - o.y);
      if (d < 70) { c.fillStyle = 'rgba(20,14,34,0.85)'; c.fillRect(sx - 6, sy - spr.height - 12 + Math.sin(G.realTime * 4) * 1.5, 12, 9); c.fillStyle = '#ffe08a'; c.fillRect(sx - 1, sy - spr.height - 10 + Math.sin(G.realTime * 4) * 1.5, 2, 4); c.fillRect(sx - 1, sy - spr.height - 5 + Math.sin(G.realTime * 4) * 1.5, 2, 2); }
      return;
    }
    if (o.kind === 'chest') {
      const spr = (o.opened || G.flags.chests[o.id]) ? S.obj.chestOpen : S.obj.chestClosed;
      shadow(c, sx, sy, 14, 5);
      c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2);
      return;
    }
    if (o.kind === 'jar') { const spr = S.obj.jar; shadow(c, sx, sy, 9, 4); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2); return; }
    if (o.kind === 'barrel') { const spr = S.obj.barrel; shadow(c, sx, sy, 10, 4); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2); return; }
    if (o.kind === 'sign') { const spr = S.obj.sign; shadow(c, sx, sy, 9, 4); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2); return; }
    if (o.kind === 'lamp') { const spr = S.obj.lamp; shadow(c, sx, sy, 7, 3); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2); return; }
    if (o.kind === 'spring') {
      const spr = S.obj.spring; shadow(c, sx, sy - 8, 34, 12); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 10);
      // sparkling water
      for (let i = 0; i < 3; i++) { const t = G.realTime * 1.4 + i * 2.1; c.fillStyle = 'rgba(200,245,255,' + (0.4 + 0.4 * Math.sin(t * 3)) + ')'; c.fillRect(sx - 18 + ((i * 17 + Math.floor(t * 14)) % 36), sy - 22 - ((i * 5) % 6), 2, 2); }
      return;
    }
    if (o.kind === 'campfire') {
      const spr = S.obj.campfire; shadow(c, sx, sy, 16, 6); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2);
      drawFlame(c, sx, sy - 12, G.realTime, 1.0, '#ff9a3d', '#ffe08a');
      if (Math.random() < 0.25) addParticle({ x: o.x + rand(-6, 6), y: o.y - 14, vx: rand(-10, 10), vy: rand(-42, -22), life: rand(0.6, 1.3), size: rand(1.5, 2.6), color: pick(['#ffd24a', '#ff9a3d', '#ff5a3a']), glow: true, shape: 'circ' });
      return;
    }
    if (o.kind === 'shrine') {
      const spr = S.obj.shrine; shadow(c, sx, sy, 18, 6); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2);
      drawFlame(c, sx, sy - 36, G.realTime + 1.3, 0.7, '#ff9a3d', '#ffe08a');
      if (Math.random() < 0.2) addParticle({ x: o.x + rand(-5, 5), y: o.y - 38, vx: rand(-6, 6), vy: rand(-30, -16), life: rand(0.5, 1.1), size: rand(1.4, 2.4), color: '#ffd24a', glow: true, shape: 'circ' });
      return;
    }
    if (o.kind === 'shard_altar') {
      const spr = S.obj.altar; shadow(c, sx, sy, 16, 6); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2);
      if (!G.flags.shards.citadel) {
        const fy = Math.sin(G.realTime * 2.4) * 3;
        c.save(); c.translate(sx, sy - 44 + fy);
        c.fillStyle = 'rgba(255,220,120,0.25)'; c.beginPath(); c.arc(0, 0, 16 + Math.sin(G.realTime * 4) * 2, 0, TAU); c.fill();
        c.fillStyle = '#ffd05a'; c.beginPath(); c.moveTo(0, -10); c.lineTo(7, 0); c.lineTo(2, 9); c.lineTo(-5, 6); c.lineTo(-7, -3); c.closePath(); c.fill();
        c.fillStyle = '#fff6d0'; c.beginPath(); c.moveTo(0, -10); c.lineTo(3, -1); c.lineTo(0, 5); c.lineTo(-4, -2); c.closePath(); c.fill();
        c.restore();
      }
      return;
    }
    if (o.kind === 'seal') {
      const spr = o.disabled ? S.obj.sealOpen : S.obj.sealClosed;
      c.drawImage(spr, Math.round(o.sx0 - cam.x - 4), Math.round(o.sy0 - cam.y - 6));
      if (!o.disabled) {
        c.save(); c.strokeStyle = 'rgba(180,130,255,' + (0.4 + 0.25 * Math.sin(G.realTime * 3)) + ')'; c.lineWidth = 2; c.strokeRect(o.sx0 - cam.x, o.sy0 - cam.y, o.sx1 - o.sx0, o.sy1 - o.sy0); c.restore();
      }
      return;
    }
    if (o.kind === 'throne') { const spr = S.obj.throne; c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2); return; }
  }

  function drawFlame(c, sx, sy, t, scale, c1, c2) {
    for (let i = 0; i < 3; i++) {
      const w = (7 - i * 1.8) * scale, h = (12 - i * 2.4) * scale + Math.sin(t * 12 + i * 1.7) * 2.2 * scale;
      const ox = Math.sin(t * 9 + i * 2.1) * 1.6 * scale;
      c.fillStyle = i === 0 ? c1 : i === 1 ? '#ffb04a' : c2;
      c.beginPath();
      c.moveTo(sx + ox - w / 2, sy);
      c.quadraticCurveTo(sx + ox - w / 2, sy - h * 0.6, sx + ox, sy - h);
      c.quadraticCurveTo(sx + ox + w / 2, sy - h * 0.6, sx + ox + w / 2, sy);
      c.closePath(); c.fill();
    }
  }
  function drawPortal(c, o, cam) {
    const spr = S.obj.portal; const sx = Math.round(o.x - cam.x), sy = Math.round(o.y - cam.y + 2);
    shadow(c, sx, sy - 2, 24, 7);
    c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 4);
    // swirl inside arch
    c.save();
    c.beginPath(); c.rect(sx - 14, sy - 52, 28, 48); c.clip();
    const t = G.realTime;
    for (let i = 0; i < 3; i++) {
      const rr = 8 + i * 5 + Math.sin(t * 3 + i) * 1.5;
      c.strokeStyle = ['rgba(190,160,255,0.8)', 'rgba(130,190,255,0.6)', 'rgba(230,210,255,0.5)'][i]; c.lineWidth = 2;
      c.beginPath(); c.arc(sx + Math.sin(t * 2 + i * 2) * 3, sy - 28 + Math.cos(t * 1.7 + i) * 3, rr, t * (2 + i) + i * 2, t * (2 + i) + i * 2 + 4.2); c.stroke();
    }
    const gr = c.createRadialGradient(sx, sy - 28, 1, sx, sy - 28, 22); gr.addColorStop(0, 'rgba(220,200,255,0.65)'); gr.addColorStop(1, 'rgba(110,80,200,0)');
    c.fillStyle = gr; c.fillRect(sx - 16, sy - 54, 32, 52);
    c.restore();
    if (Math.random() < 0.2) addParticle({ x: o.x + rand(-10, 10), y: o.y - rand(8, 44), vx: rand(-4, 4), vy: rand(-20, -8), life: rand(0.5, 1.0), size: rand(1.4, 2.4), color: pick(['#c8b0ff', '#8fb8ff', '#ffffff']), glow: true, shape: 'circ' });
  }
  function drawTorch(c, o, cam) {
    const spr = S.obj.torch; const sx = Math.round(o.x - cam.x), sy = Math.round(o.y - cam.y);
    c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 4);
    drawFlame(c, sx, sy - spr.height + 12, G.realTime + o.x * 0.05, 0.55, '#ff9a3d', '#ffe08a');
    if (Math.random() < 0.06) addParticle({ x: o.x + rand(-2, 2), y: o.y - 16, vx: rand(-6, 6), vy: rand(-26, -12), life: rand(0.4, 0.8), size: 1.6, color: '#ffb04a', glow: true, shape: 'circ' });
  }
  function drawPickup(c, k, cam) {
    const sx = Math.round(k.x - cam.x), sy = Math.round(k.y - cam.y);
    const bob = Math.sin(G.realTime * 6 + k.x) * 2;
    if (k.type === 'gold') {
      c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(sx, sy - 4 + bob, 4, 0, TAU); c.fill();
      c.fillStyle = '#fff3b0'; c.fillRect(sx - 2, sy - 6 + bob, 2, 2);
      c.strokeStyle = '#a8741a'; c.lineWidth = 1; c.beginPath(); c.arc(sx, sy - 4 + bob, 4, 0, TAU); c.stroke();
    } else {
      c.fillStyle = '#c9a54a'; c.fillRect(sx - 2, sy - 14 + bob, 4, 3);
      c.fillStyle = k.kind === 'hp' ? '#e04a4a' : '#4a8ae0'; c.beginPath(); c.arc(sx, sy - 6 + bob, 6, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(sx - 3, sy - 9 + bob, 2, 3);
    }
  }

  function drawProjectile(c, pr, cam) {
    const sx = pr.x - cam.x, sy = pr.y - cam.y;
    const ang = Math.atan2(pr.vy, pr.vx);
    c.save();
    if (pr.kind === 'arrow' || pr.kind === 'arrow_e' || pr.kind === 'thorn') {
      c.translate(sx, sy); c.rotate(ang);
      const col = pr.kind === 'arrow_e' ? '#ff9a8a' : pr.kind === 'thorn' ? '#8fd16a' : (pr.tint || '#e8f0fa');
      c.fillStyle = '#8a6a3a'; c.fillRect(-10, -1, 16, 2);
      c.fillStyle = col; c.beginPath(); c.moveTo(10, 0); c.lineTo(3, -3.5); c.lineTo(3, 3.5); c.closePath(); c.fill();
      if (pr.kind === 'arrow') { c.fillStyle = pr.tint || '#6fd18a'; c.fillRect(-12, -3, 4, 2); c.fillRect(-12, 1, 4, 2); }
      if (pr.kind === 'arrow' && pr.crit) { c.fillStyle = 'rgba(255,210,74,0.9)'; c.fillRect(2, -2, 6, 1); }
    } else if (pr.kind === 'fireball' || pr.kind === 'fire_e') {
      const r = pr.r + 1;
      const g = c.createRadialGradient(sx, sy, 1, sx, sy, r + 4);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(0.4, '#ffd24a'); g.addColorStop(0.75, '#ff7a2a'); g.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = g; c.beginPath(); c.arc(sx, sy, r + 4, 0, TAU); c.fill();
    } else if (pr.kind === 'spirit_bolt') {
      const g = c.createRadialGradient(sx, sy, 1, sx, sy, pr.r + 5);
      g.addColorStop(0, '#eafff8'); g.addColorStop(0.35, '#6fe6c8'); g.addColorStop(0.8, '#1f9a86'); g.addColorStop(1, 'rgba(31,154,134,0)');
      c.fillStyle = g; c.beginPath(); c.arc(sx, sy, pr.r + 5, 0, TAU); c.fill();
    } else if (pr.kind === 'orb_dark' || pr.kind === 'curse_orb') {
      const g = c.createRadialGradient(sx, sy, 1, sx, sy, pr.r + 6);
      g.addColorStop(0, '#f0d8ff'); g.addColorStop(0.35, pr.kind === 'curse_orb' ? '#c05cff' : '#9a4cff'); g.addColorStop(0.8, '#3a1a66'); g.addColorStop(1, 'rgba(40,10,80,0)');
      c.fillStyle = g; c.beginPath(); c.arc(sx, sy, pr.r + 6, 0, TAU); c.fill();
      c.fillStyle = '#140a26'; c.beginPath(); c.arc(sx, sy, pr.r * 0.45, 0, TAU); c.fill();
    } else if (pr.kind === 'shard') {
      c.translate(sx, sy); c.rotate(ang);
      c.fillStyle = '#c98f5a'; c.beginPath(); c.moveTo(8, 0); c.lineTo(-2, -5); c.lineTo(-6, 0); c.lineTo(-2, 5); c.closePath(); c.fill();
      c.fillStyle = '#ffd08a'; c.beginPath(); c.moveTo(5, 0); c.lineTo(-1, -2.5); c.lineTo(-1, 2.5); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,150,70,0.25)'; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill();
    } else if (pr.kind === 'beam') {
      // crescent sword wave
      c.translate(sx, sy); c.rotate(ang);
      c.fillStyle = 'rgba(255,110,60,0.30)'; c.beginPath(); c.ellipse(0, 0, 18, 20, 0, 0, TAU); c.fill();
      c.strokeStyle = '#ff7a3d'; c.lineWidth = 5; c.beginPath(); c.arc(-8, 0, 17, -1.15, 1.15); c.stroke();
      c.strokeStyle = '#ffe08a'; c.lineWidth = 2; c.beginPath(); c.arc(-8, 0, 17, -1.0, 1.0); c.stroke();
      c.strokeStyle = 'rgba(176,108,255,0.8)'; c.lineWidth = 3; c.beginPath(); c.arc(-14, 0, 15, -0.9, 0.9); c.stroke();
    }
    c.restore();
  }

  function drawParticle(c, q, cam) {
    const a = clamp(q.life / q.max, 0, 1);
    c.globalAlpha = a;
    if (q.glow) {
      c.fillStyle = q.color; c.beginPath(); c.arc(q.x - cam.x, q.y - cam.y, q.size * (0.6 + a * 0.6), 0, TAU); c.fill();
      c.globalAlpha = a * 0.25; c.beginPath(); c.arc(q.x - cam.x, q.y - cam.y, q.size * 2.4, 0, TAU); c.fill();
    } else if (q.shape === 'circ') {
      c.fillStyle = q.color; c.beginPath(); c.arc(q.x - cam.x, q.y - cam.y, q.size * a, 0, TAU); c.fill();
    } else {
      c.fillStyle = q.color; c.fillRect(Math.round(q.x - cam.x - q.size / 2), Math.round(q.y - cam.y - q.size / 2), Math.max(1, Math.round(q.size)), Math.max(1, Math.round(q.size)));
    }
    c.globalAlpha = 1;
  }

  function drawEffect(c, ef, cam) {
    const k = clamp(ef.t / ef.dur, 0, 1);
    const sx = ef.x - cam.x, sy = ef.y - cam.y;
    c.save();
    if (ef.type === 'ring') {
      const r = ef.r0 + (ef.r1 - ef.r0) * (1 - Math.pow(1 - k, 2));
      c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = ef.color; c.lineWidth = ef.width || 3;
      c.beginPath(); c.ellipse(sx, sy, r, r * 0.62, 0, 0, TAU); c.stroke();
    } else if (ef.type === 'slash') {
      c.globalAlpha = (1 - k) * 0.95;
      const r = ef.r * (0.72 + 0.28 * k);
      const a0 = ef.ang - ef.arc / 2 + ef.arc * 0.25 * k, a1 = ef.ang + ef.arc / 2 - ef.arc * 0.25 * k;
      c.strokeStyle = ef.color; c.lineWidth = ef.heavy ? 8 : 5; c.lineCap = 'round';
      c.beginPath(); c.ellipse(sx, sy, r, r * 0.8, 0, a0, a1); c.stroke();
      c.strokeStyle = '#ffffff'; c.lineWidth = ef.heavy ? 3 : 2; c.globalAlpha = (1 - k) * 0.9;
      c.beginPath(); c.ellipse(sx, sy, r - 3, (r - 3) * 0.8, 0, a0 + 0.08, a1 - 0.08); c.stroke();
    } else if (ef.type === 'smite') {
      const r = ef.r * (0.4 + 0.6 * Math.min(1, k * 1.6));
      c.globalAlpha = (1 - k) * 0.9;
      c.strokeStyle = '#ffe08a'; c.lineWidth = 5; c.beginPath(); c.ellipse(sx, sy, r, r * 0.62, 0, 0, TAU); c.stroke();
      c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.ellipse(sx, sy, r * 0.82, r * 0.5, 0, 0, TAU); c.stroke();
      c.globalAlpha = (1 - k) * 0.35; c.fillStyle = '#ffe9a8'; c.beginPath(); c.ellipse(sx, sy, r, r * 0.62, 0, 0, TAU); c.fill();
      // rays
      c.globalAlpha = (1 - k) * 0.8; c.strokeStyle = '#fff3c4'; c.lineWidth = 2;
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.4; c.beginPath(); c.moveTo(sx + Math.cos(a) * r * 0.35, sy + Math.sin(a) * r * 0.22); c.lineTo(sx + Math.cos(a) * r * 0.98, sy + Math.sin(a) * r * 0.6); c.stroke(); }
    } else if (ef.type === 'pillar') {
      const alpha = Math.sin(k * Math.PI);
      const w = ef.w || 40;
      const g = c.createLinearGradient(sx - w / 2, 0, sx + w / 2, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.35, ef.color); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.65, ef.color); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.globalAlpha = alpha * 0.55; c.fillStyle = g; c.fillRect(sx - w / 2, sy - 118 * (0.6 + 0.4 * k), w, 118 * (0.6 + 0.4 * k));
    } else if (ef.type === 'lightning') {
      const alpha = 1 - k;
      c.globalAlpha = alpha; c.strokeStyle = '#fffbe0'; c.lineWidth = 4; c.lineJoin = 'round';
      const pts = [[sx + rand(-18, 18), sy - 170]];
      const steps = 6;
      for (let i = 1; i <= steps; i++) pts.push([sx + (i === steps ? 0 : rand(-9, 9)), sy - 170 + (170 * i / steps)]);
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke();
      c.strokeStyle = '#ffe45a'; c.lineWidth = 8; c.globalAlpha = alpha * 0.5; c.stroke();
      c.strokeStyle = '#a48bff'; c.lineWidth = 2; c.globalAlpha = alpha * 0.8; c.beginPath(); c.moveTo(sx + rand(-14, 14), sy - 170); c.lineTo(sx, sy); c.stroke();
      c.globalAlpha = alpha * 0.9; c.fillStyle = 'rgba(255,245,180,0.65)'; c.beginPath(); c.ellipse(sx, sy, 30 * (0.5 + k), 14 * (0.5 + k), 0, 0, TAU); c.fill();
    } else if (ef.type === 'explosion') {
      const r = ef.r * (0.5 + 0.7 * k);
      c.globalAlpha = (1 - k) * 0.95;
      const g = c.createRadialGradient(sx, sy, 1, sx, sy, r);
      g.addColorStop(0, '#fff6c8'); g.addColorStop(0.4, '#ffc24a'); g.addColorStop(0.75, ef.color || '#ff7a2a'); g.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = g; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill();
      c.strokeStyle = '#fff3c4'; c.lineWidth = 2.5; c.globalAlpha = (1 - k); c.beginPath(); c.ellipse(sx, sy, ef.r * (0.6 + 0.55 * k), ef.r * (0.38 + 0.33 * k), 0, 0, TAU); c.stroke();
    } else if (ef.type === 'nova') {
      const r = ef.r * (0.25 + 0.75 * Math.pow(k, 0.6));
      c.globalAlpha = (1 - k) * 0.9;
      c.strokeStyle = ef.color; c.lineWidth = 6 * (1 - k * 0.5);
      c.beginPath(); c.ellipse(sx, sy, r, r * 0.62, 0, 0, TAU); c.stroke();
      c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.globalAlpha = (1 - k) * 0.7;
      c.beginPath(); c.ellipse(sx, sy, r * 0.86, r * 0.86 * 0.62, 0, 0, TAU); c.stroke();
      c.globalAlpha = (1 - k) * 0.16; c.fillStyle = ef.color; c.beginPath(); c.ellipse(sx, sy, r, r * 0.62, 0, 0, TAU); c.fill();
      // ice shards for frost
      if (ef.color === '#7fd8ff') { c.globalAlpha = (1 - k) * 0.85; c.fillStyle = '#d8f6ff'; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; const rr = r * 0.72; c.beginPath(); c.moveTo(sx + Math.cos(a) * (rr + 8), sy + Math.sin(a) * rr * 0.62); c.lineTo(sx + Math.cos(a + 0.12) * rr, sy + Math.sin(a + 0.12) * rr * 0.62 - 5); c.lineTo(sx + Math.cos(a - 0.12) * rr, sy + Math.sin(a - 0.12) * rr * 0.62 + 2); c.closePath(); c.fill(); } }
    } else if (ef.type === 'oath') {
      const remain = 1 - k;
      c.globalAlpha = (0.35 + 0.25 * Math.sin(G.time * 7)) * Math.min(1, remain * 6);
      c.strokeStyle = '#ffe08a'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(sx, sy, 24, 11, 0, 0, TAU); c.stroke();
      c.globalAlpha *= 0.4; c.fillStyle = '#ffe08a'; c.beginPath(); c.ellipse(sx, sy - 18, 20, 24, 0, 0, TAU); c.fill();
    } else if (ef.type === 'spawn') {
      const r = (ef.big ? 70 : 26) * (0.4 + 0.8 * k);
      c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = ef.color || '#b06cff'; c.lineWidth = 2.5;
      c.beginPath(); c.ellipse(sx, sy, r, r * 0.6, 0, 0, TAU); c.stroke();
      c.beginPath(); c.ellipse(sx, sy, r * 0.6, r * 0.36, 0, 0, TAU); c.stroke();
      c.globalAlpha = (1 - k) * 0.22; c.fillStyle = ef.color || '#b06cff'; c.beginPath(); c.ellipse(sx, sy, r, r * 0.6, 0, 0, TAU); c.fill();
    } else if (ef.type === 'flash') {
      const r = ef.r * (0.5 + 0.6 * k);
      const col = ef.color || [255, 220, 140];
      const g = c.createRadialGradient(sx, sy, 1, sx, sy, r);
      g.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + ((1 - k) * 0.55) + ')'); g.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
      c.fillStyle = g; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill();
    } else if (ef.type === 'levelup') {
      c.globalAlpha = (1 - k) * 0.9; c.strokeStyle = '#ffe45a'; c.lineWidth = 3;
      const r = 14 + k * 46; c.beginPath(); c.ellipse(sx, sy + 10, r, r * 0.5, 0, 0, TAU); c.stroke();
      const g = c.createLinearGradient(sx, sy - 110, sx, sy + 10); g.addColorStop(0, 'rgba(255,240,160,0)'); g.addColorStop(0.6, 'rgba(255,240,160,' + ((1 - k) * 0.45) + ')'); g.addColorStop(1, 'rgba(255,240,160,0)');
      c.fillStyle = g; c.fillRect(sx - 16, sy - 110, 32, 120);
    } else if (ef.type === 'telegraphLine') {
      c.globalAlpha = (0.3 + 0.5 * k); c.strokeStyle = ef.color; c.lineWidth = 5; c.setLineDash([12, 8]); c.lineDashOffset = -G.time * 60;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(ef.ang) * ef.len, sy + Math.sin(ef.ang) * ef.len); c.stroke();
      c.globalAlpha = 0.15; c.fillStyle = ef.color;
      c.beginPath(); c.moveTo(sx, sy); c.arc(sx, sy, ef.len, ef.ang - 0.42, ef.ang + 0.42); c.closePath(); c.fill();
    }
    c.restore();
  }

  function drawAmbient(c, cam) {
    const amb = G.area.def.ambient;
    for (const a of G.ambient) {
      const sx = a.x - cam.x, sy = a.y - cam.y;
      if (amb === 'fireflies') { c.globalAlpha = a.a * 0.9; c.fillStyle = '#e8ff8a'; c.beginPath(); c.arc(sx, sy, 1.6, 0, TAU); c.fill(); c.globalAlpha = a.a * 0.25; c.beginPath(); c.arc(sx, sy, 5, 0, TAU); c.fill(); }
      else if (amb === 'leaves') { c.globalAlpha = 0.8; c.save(); c.translate(sx, sy); c.rotate(a.rot); c.fillStyle = a.color; c.fillRect(-3, -1.5, 6, 3); c.restore(); }
      else if (amb === 'dust') { c.globalAlpha = a.a; c.fillStyle = '#c8d0e8'; c.fillRect(Math.round(sx), Math.round(sy), 1.5, 1.5); }
      else if (amb === 'embers') { c.globalAlpha = a.a; c.fillStyle = pick(['#ffb04a', '#ff7a3d', '#ffe08a']); c.beginPath(); c.arc(sx, sy, 1.6, 0, TAU); c.fill(); c.globalAlpha = a.a * 0.25; c.beginPath(); c.arc(sx, sy, 4.5, 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1;
  }

  function drawFloatText(c, cam) {
    c.save();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const f of G.floaters) {
      const k = f.t / f.dur;
      const alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      const pop = f.crit && k < 0.2 ? 1.25 : 1;
      c.globalAlpha = alpha;
      c.font = 'bold ' + Math.round(f.size * pop) + 'px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      const x = Math.round(f.x - cam.x), y = Math.round(f.y - cam.y);
      c.lineWidth = 3; c.strokeStyle = 'rgba(8,6,14,0.95)'; c.strokeText(f.text, x, y);
      c.fillStyle = f.color; c.fillText(f.text, x, y);
    }
    // interact prompt
    if (G.state === 'playing' && G.nearInteract) {
      const it = G.nearInteract;
      const x = Math.round(it.x - cam.x), y = Math.round(it.y - cam.y - 46 + Math.sin(G.realTime * 4) * 1.5);
      const label = ('E  ' + it.label);
      c.font = 'bold 8px "Malgun Gothic", sans-serif'; c.textAlign = 'center';
      const tw = c.measureText(label).width + 10;
      c.globalAlpha = 0.92; c.fillStyle = 'rgba(16,12,28,0.88)'; c.fillRect(Math.round(x - tw / 2), y - 7, Math.round(tw), 13);
      c.strokeStyle = '#e8c15a'; c.lineWidth = 1; c.strokeRect(Math.round(x - tw / 2) + 0.5, y - 6.5, Math.round(tw) - 1, 12);
      c.fillStyle = '#fff3c4'; c.fillText(label, x, y + 0.5);
    }
    c.restore();
  }

  let vignetteCache = {};
  function drawVignette(w, h, strength) {
    const key = w + 'x' + h + '_' + strength;
    let img = vignetteCache[key];
    if (!img) {
      img = document.createElement('canvas'); img.width = w; img.height = h;
      const x = img.getContext('2d');
      const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,2,10,' + strength + ')');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      vignetteCache[key] = img;
    }
    ctx.drawImage(img, 0, 0);
  }

  /* =====================================================================
   * 타이틀 화면 (야경 + 성채 실루엣 + 모닥불 + 잔불)
   * ===================================================================== */
  function initTitle() {
    const T = G.title;
    T.stars = [];
    for (let i = 0; i < 130; i++) T.stars.push({ x: hash(i, 1, 11), y: hash(i, 2, 23) * 0.62, r: 0.6 + hash(i, 3, 31) * 1.3, tw: hash(i, 4, 7) * 6.28, sp: 0.6 + hash(i, 5, 3) * 2.2 });
    T.embers = [];
    T.shooting = [];
  }
  function updateTitle(dt) {
    const T = G.title; T.t += dt;
    // embers
    if (T.embers.length < 70 && Math.random() < 0.9) {
      T.embers.push({ x: 0.20 + rand(-0.02, 0.02), y: 0.80 + rand(-0.01, 0.01), vx: rand(-0.012, 0.03), vy: rand(-0.10, -0.045), life: rand(1.6, 3.6), t: 0, size: rand(0.8, 2.2), ph: rand(0, 6.28) });
    }
    for (let i = T.embers.length - 1; i >= 0; i--) {
      const e = T.embers[i]; e.t += dt;
      e.x += (e.vx + Math.sin(T.t * 2.2 + e.ph) * 0.012) * dt; e.y += e.vy * dt; e.vy *= Math.pow(0.5, dt);
      if (e.t > e.life) T.embers.splice(i, 1);
    }
    if (Math.random() < 0.012 && T.shooting.length < 2) {
      T.shooting.push({ x: rand(0.1, 0.9), y: rand(0.03, 0.3), vx: rand(-0.55, -0.3), vy: rand(0.18, 0.32), t: 0, life: 0.8 });
    }
    for (let i = T.shooting.length - 1; i >= 0; i--) { const s = T.shooting[i]; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.t > s.life) T.shooting.splice(i, 1); }
  }

  function drawTitleScene() {
    const v = G.view, cw = v.w, ch = v.h;
    ctx.imageSmoothingEnabled = false;
    // virtual 640x360 scaled to fit width (aspect cover)
    const scale = ch / 360;
    const Wv = cw / scale;
    ctx.save(); ctx.scale(scale, scale);
    const T = G.title, t = T.t;
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, 240);
    sky.addColorStop(0, '#070720'); sky.addColorStop(0.35, '#161038'); sky.addColorStop(0.7, '#3a1a4e'); sky.addColorStop(1, '#7a2e46');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, Wv, 360);
    // stars
    for (const s of T.stars) {
      const sx = s.x * Wv, sy = s.y * 230;
      const a = 0.45 + 0.55 * Math.abs(Math.sin(t * s.sp + s.tw));
      ctx.fillStyle = 'rgba(255,245,220,' + a.toFixed(2) + ')';
      ctx.fillRect(Math.round(sx), Math.round(sy), s.r > 1.3 ? 2 : 1, s.r > 1.3 ? 2 : 1);
      if (s.r > 1.6) { ctx.fillStyle = 'rgba(200,220,255,' + (a * 0.35).toFixed(2) + ')'; ctx.fillRect(Math.round(sx) - 2, Math.round(sy), 5, 1); ctx.fillRect(Math.round(sx), Math.round(sy) - 2, 1, 5); }
    }
    // shooting stars
    for (const s of T.shooting) {
      const sx = s.x * Wv, sy = s.y * 230, k = s.t / s.life;
      ctx.strokeStyle = 'rgba(255,250,230,' + (1 - k) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - s.vx * 40, sy - s.vy * 40); ctx.stroke();
    }
    // moon
    const narrow = Wv < 300;
    const mx = Wv * (narrow ? 0.82 : 0.80), my = narrow ? 32 : 66, mr = narrow ? 10 : 19;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3.3); halo.addColorStop(0, 'rgba(255,240,200,0.42)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = halo; ctx.fillRect(mx - mr * 3.3, my - mr * 3.3, mr * 6.6, mr * 6.6);
    ctx.save();
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.clip();
    ctx.fillStyle = '#fff3d0'; ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    ctx.fillStyle = '#e9d7ab'; ctx.beginPath(); ctx.arc(mx + mr * 0.62, my + mr * 0.42, mr * 0.98, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,252,235,0.55)'; ctx.beginPath(); ctx.arc(mx - mr * 0.38, my - mr * 0.38, mr * 0.24, 0, TAU); ctx.fill();
    ctx.restore();
    // clouds
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 150 + t * (4 + i)) % (Wv + 300)) - 150, cy = 84 + i * 15;
      ctx.fillStyle = 'rgba(40,24,72,' + (0.34 - i * 0.03) + ')';
      ctx.beginPath(); ctx.ellipse(cx, cy, 70, 8, 0, 0, TAU); ctx.ellipse(cx + 40, cy - 5, 40, 7, 0, 0, TAU); ctx.ellipse(cx - 46, cy + 2, 34, 5, 0, 0, TAU); ctx.fill();
    }
    // far mountains
    ctx.fillStyle = '#1a1036';
    ctx.beginPath(); ctx.moveTo(0, 250);
    for (let x = 0; x <= Wv; x += 40) ctx.lineTo(x, 208 - Math.abs(((x * 0.13) % 60) - 30) * 0.9 - 10 * Math.sin(x * 0.013));
    ctx.lineTo(Wv, 360); ctx.lineTo(0, 360); ctx.fill();
    // citadel silhouette on right cliff
    const cx0 = Wv * 0.70, cy0 = 236;
    ctx.fillStyle = '#0e0a22';
    ctx.beginPath(); ctx.moveTo(cx0 - 60, 360); ctx.lineTo(cx0 - 40, cy0 + 10); ctx.lineTo(cx0 - 18, cy0 + 6); ctx.lineTo(cx0 + 78, cy0 + 6); ctx.lineTo(cx0 + 92, cy0 + 16); ctx.lineTo(cx0 + 120, 360); ctx.closePath(); ctx.fill();
    // towers
    const towers = [[-14, 40, 22], [16, 66, 26], [46, 30, 18], [62, 46, 20]];
    towers.forEach(([ox, hgt, wd], i) => {
      ctx.fillStyle = '#120c28'; ctx.fillRect(cx0 + ox, cy0 + 8 - hgt, wd, hgt + 8);
      ctx.beginPath(); ctx.moveTo(cx0 + ox - 3, cy0 + 8 - hgt); ctx.lineTo(cx0 + ox + wd / 2, cy0 + 8 - hgt - 14); ctx.lineTo(cx0 + ox + wd + 3, cy0 + 8 - hgt); ctx.closePath(); ctx.fill();
      // windows glow
      for (let wy = 0; wy < Math.floor(hgt / 13); wy++) {
        for (let wx = 0; wx < 2; wx++) {
          const fl = 0.5 + 0.5 * Math.sin(t * (2 + i) + wy * 1.7 + wx);
          if (fl > 0.55) { ctx.fillStyle = 'rgba(255,150,60,' + (0.45 + 0.4 * fl) + ')'; ctx.fillRect(cx0 + ox + 5 + wx * (wd - 12), cy0 + 2 - hgt + wy * 13, 4, 6); }
        }
      }
    });
    // lava glow at citadel base
    const lg = ctx.createRadialGradient(cx0 + 34, cy0 + 18, 2, cx0 + 34, cy0 + 18, 70); lg.addColorStop(0, 'rgba(255,90,40,0.55)'); lg.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = lg; ctx.fillRect(cx0 - 40, cy0 - 50, 150, 110);
    // mid hills / forest silhouette
    ctx.fillStyle = '#120e2a';
    ctx.beginPath(); ctx.moveTo(0, 360); ctx.lineTo(0, 262);
    for (let x = 0; x <= Wv; x += 14) ctx.lineTo(x, 256 + Math.sin(x * 0.03) * 8 + Math.sin(x * 0.011) * 10 + (x > Wv * 0.62 ? -4 : 0));
    ctx.lineTo(Wv, 360); ctx.fill();
    // tree silhouettes
    for (let i = 0; i < 16; i++) {
      const tx = (i * 53 + 20) % Wv, base = 268 + Math.sin(tx * 0.03) * 8;
      if (tx > Wv * 0.64 && tx < Wv * 0.94) continue;
      const th = 22 + (i % 3) * 8;
      ctx.fillStyle = '#0d0a20';
      ctx.fillRect(tx - 2, base - th * 0.4, 4, th * 0.5);
      ctx.beginPath(); ctx.moveTo(tx - th * 0.38, base - th * 0.35); ctx.lineTo(tx, base - th * 1.25); ctx.lineTo(tx + th * 0.38, base - th * 0.35); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(tx - th * 0.46, base - th * 0.1); ctx.lineTo(tx, base - th * 0.95); ctx.lineTo(tx + th * 0.46, base - th * 0.1); ctx.closePath(); ctx.fill();
    }
    // foreground ground
    const gg = ctx.createLinearGradient(0, 280, 0, 360); gg.addColorStop(0, '#0c0a1e'); gg.addColorStop(1, '#05040d');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(0, 360); ctx.lineTo(0, 292);
    for (let x = 0; x <= Wv; x += 20) ctx.lineTo(x, 288 + Math.sin(x * 0.025 + 1) * 6);
    ctx.lineTo(Wv, 360); ctx.closePath(); ctx.fill();

    // campfire (bottom-left)
    const fx = Wv * 0.20, fy = 292;
    const warm = ctx.createRadialGradient(fx, fy - 6, 3, fx, fy - 6, 130);
    warm.addColorStop(0, 'rgba(255,170,80,0.55)'); warm.addColorStop(0.4, 'rgba(255,120,50,0.2)'); warm.addColorStop(1, 'rgba(255,120,50,0)');
    ctx.fillStyle = warm; ctx.fillRect(fx - 140, fy - 140, 280, 200);
    // light pool on ground
    ctx.fillStyle = 'rgba(255,150,70,0.20)'; ctx.beginPath(); ctx.ellipse(fx, fy + 4, 58, 12, 0, 0, TAU); ctx.fill();
    // logs
    ctx.fillStyle = '#2a180e'; ctx.fillRect(fx - 16, fy - 3, 32, 6); ctx.fillStyle = '#3e2616'; ctx.fillRect(fx - 12, fy - 7, 24, 5);
    // hero silhouette (paladin sprite, flipped to face left toward fire)
    const spr = S.char.paladin.right[0];
    ctx.imageSmoothingEnabled = false;
    const hsc = 2.2;
    const hw = spr.width * hsc, hh = spr.height * hsc;
    ctx.drawImage(spr, Math.round(fx + 26), Math.round(fy + 4 - hh), Math.round(hw), Math.round(hh));
    // flame
    for (let i = 0; i < 4; i++) {
      const w = (16 - i * 3.2), h = (26 - i * 5) + Math.sin(t * 10 + i * 1.3) * 4;
      const ox = Math.sin(t * 7 + i * 2) * 2;
      ctx.fillStyle = i === 0 ? '#ff6a2a' : i === 1 ? '#ff9a3d' : i === 2 ? '#ffd05a' : '#fff3c4';
      ctx.beginPath(); ctx.moveTo(fx + ox - w / 2, fy - 2); ctx.quadraticCurveTo(fx + ox - w / 2, fy - h * 0.6, fx + ox, fy - h); ctx.quadraticCurveTo(fx + ox + w / 2, fy - h * 0.6, fx + ox + w / 2, fy - 2); ctx.closePath(); ctx.fill();
    }
    // embers
    for (const e of T.embers) {
      const k = e.t / e.life;
      ctx.globalAlpha = (1 - k) * 0.95; ctx.fillStyle = k < 0.4 ? '#ffe08a' : '#ff8a3d';
      const sx = e.x * Wv, sy = e.y * 360 - k * 26;
      ctx.fillRect(sx, sy, e.size, e.size);
      ctx.globalAlpha = (1 - k) * 0.3; ctx.fillRect(sx - 2, sy - 2, e.size + 4, e.size + 4);
    }
    ctx.globalAlpha = 1;
    // floating embers across the sky
    for (let i = 0; i < 18; i++) {
      const ex = ((i * 97 + t * (8 + i % 4)) % (Wv + 40)) - 20, ey = 330 - ((t * (14 + (i % 5) * 5) + i * 37) % 300);
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 3 + i); ctx.fillStyle = '#ffb04a'; ctx.fillRect(ex, ey, 2, 2);
    }
    ctx.globalAlpha = 1;
    // vignette
    const vg = ctx.createRadialGradient(Wv / 2, 180, 120, Wv / 2, 180, Math.max(Wv, 360) * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,1,8,0.72)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, Wv, 360);
    ctx.restore();
  }

  /* =====================================================================
   * 렌더 진입점 & 루프
   * ===================================================================== */
  E.render = function () {
    if (!ctx) return;
    const v = G.view;
    if (G.state === 'title' || G.state === 'classSelect' || G.state === 'intro') { drawTitleScene(); return; }
    if (!G.area || !G.player) { ctx.fillStyle = '#07060c'; ctx.fillRect(0, 0, v.w, v.h); return; }
    drawWorld();
  };

  let lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const t = ts / 1000;
    let dt = lastTs ? Math.min(0.05, t - lastTs) : 0.016; lastTs = t;
    try { step(dt); } catch (err) { console.error(err); }
    try { E.render(); } catch (err) { console.error(err); }
    if (RPG.UI && RPG.UI.tick) { try { RPG.UI.tick(dt); } catch (err) { console.error(err); } }
  }

  /* debug/test hook */
  E.debug = {
    giveGold(n) { G.player.gold += n; },
    giveShards(n) { const keys = ['forest', 'catacombs', 'citadel']; for (let i = 0; i < n; i++) G.flags.shards[keys[i]] = true; },
    teleport(x, y) { G.player.x = x; G.player.y = y; updateCamera(0, true); },
    teleportTile(tx, ty) { G.player.x = tx * TILE; G.player.y = ty * TILE; updateCamera(0, true); },
    spawn(type, tx, ty) { return spawnEnemy(type, tx * TILE, ty * TILE, {}); },
    setHp(v) { G.player.hp = v; },
    skipBossIntro() { if (G.boss) { G.boss.invuln = 0; G.boss.state = 'chase'; G.boss.stateT = 0; } },
    damageBoss(frac) { if (G.boss) { G.boss.hp = Math.max(1, G.boss.hp - G.boss.maxHp * frac); if (G.boss.def.pattern === 'malachai' && G.boss.phase === 1 && G.boss.hp <= G.boss.maxHp * 0.5) startPhase2(G.boss); } },
    killBoss() { if (G.boss) { G.boss.hp = 0; killEnemy(G.boss, {}); } },
    toScene(cls, areaId, tx, ty) { /* for screenshots */ }
  };

  window.addEventListener('DOMContentLoaded', () => { RPG.boot.queue.push(E.boot); });
})();
