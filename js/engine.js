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
    flags: null, quests: null, stats: { kills: 0, deaths: 0, savedAt: 0, justDodges: 0, maxCombo: 0, killedBy: {} }, settings: { muted: false },
    boss: null, bossSpawning: 0, nearInteract: null, dialog: null, shop: null, lastShopMsg: null,
    input: { keys: {}, mv: { x: 0, y: 0 }, joystick: { x: 0, y: 0, active: false }, mouse: { sx: 0, sy: 0, wx: 0, wy: 0, active: false, t: 0 }, attackQueued: false, kQueued: false, lQueued: false, dodgeQueued: false, interactQueued: false, aimAngle: 0, potCds: { hp: 0, mp: 0 } },
    title: { t: 0, embers: [], stars: [], shooting: [], isles: [] },
    uid: 1, autosaveT: 0, lastGoldSfx: 0, timersPaused: false,
    combo: { count: 0, t: 0, pulse: 0, best: 0 },
    blessingQueue: [], blessingChoices: [], blessingPickedT: 0,
    hook: null, lumi: { x: 0, y: 0, t: 0, say: '', sayT: 0, sayDur: 2.4, pend: null, hinted: {}, target: null, init: false },
    invTab: 'gear', frozen: false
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
      else if (k === 'KeyI') E.openInventory('gear');
      else if (k === 'KeyU') E.openJournal();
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
      if (k === 'Escape' || k === 'Tab' && st === 'map' || k === 'KeyI' && st === 'inventory' || k === 'KeyU' && st === 'inventory') E.closeOverlay();
    } else if (st === 'blessing') {
      if (/^Digit[1-3]$/.test(k)) E.chooseBlessing(parseInt(k.slice(5), 10) - 1);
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
      justDodgeT: 0, justDodgeCd: 0, auraTick: 0, burnT: 0, slowT: 0, stepT: 0, bobT: 0,
      dead: false, playTime: 0, kx: 0, ky: 0
    };
  };

  function blessLv(id) { const b = G.flags && G.flags.blessings; return (b && b[id]) || 0; }
  E.blessLv = blessLv;

  E.getStats = function (p) {
    const C = RPG.CLASSES[p.cls];
    const s = {
      maxHp: C.hp + (p.level - 1) * 12, maxMp: C.mp + (p.level - 1) * 7,
      atk: C.atk + (p.level - 1) * 2, def: C.def + (p.level - 1) * 1,
      spd: C.spd, crit: C.crit, critMult: C.critMult, mpRegen: C.mpRegen * (1 + (p.level - 1) * 0.04),
      cdr: 0, aspd: 0, staRegenPct: 0, lifeOnKill: 0, skillPower: 0, spdPct: 0,
      dmgReduce: 0, iframeBonus: 0, lifesteal: 0, fortune: 0, comboAtk: 0, rollCdReduce: 0, emberAura: 0, frostArmor: 0
    };
    for (const slot of ['weapon', 'armor', 'relic']) {
      const id = p.equipment[slot];
      if (!id) continue;
      const st = RPG.ITEMS[id].stats || {};
      s.atk += st.atk || 0; s.def += st.def || 0; s.maxHp += st.hp || 0; s.maxMp += st.mp || 0;
      s.crit += st.crit || 0; s.aspd += st.aspd || 0; s.cdr += st.cdr || 0;
      s.staRegenPct += st.staRegenPct || 0; s.lifeOnKill += st.lifeOnKill || 0; s.skillPower += st.skillPower || 0; s.spdPct += st.spdPct || 0;
    }
    // ---- 잔불의 축복 ----
    const lvGa = blessLv('guardian_aegis'), lvAs = blessLv('aether_spring'), lvDs = blessLv('deadly_strike'), lvWs = blessLv('wind_step');
    const lvFa = blessLv('frost_armor'), lvEl = blessLv('ember_lifesteal'), lvSf = blessLv('star_of_fortune'), lvBt = blessLv('battle_trance'), lvEa = blessLv('ember_aura');
    s.maxHp += 20 * lvGa; s.def += 3 * lvGa; s.iframeBonus = 0.1 * lvGa;
    s.maxMp += 15 * lvAs; s.mpRegen *= (1 + 0.25 * lvAs);
    s.crit += 0.06 * lvDs; s.critMult += 0.15 * lvDs;
    s.spdPct += 0.08 * lvWs; s.rollCdReduce = 0.15 * lvWs;
    s.dmgReduce = Math.min(0.6, 0.08 * lvFa); s.frostArmor = lvFa;
    s.lifeOnKill += 4 * lvEl; s.lifesteal = 0.06 * lvEl;
    s.fortune = 0.15 * lvSf;
    s.comboAtk = 0.03 * lvBt;
    s.emberAura = 0.35 * lvEa;
    s.spd = Math.round(C.spd * (1 + s.spdPct));
    s.crit = Math.min(0.8, s.crit);
    s.cdr = Math.min(0.45, s.cdr);
    return s;
  };
  E.clampVitals = function () {
    const p = G.player, s = E.getStats(p);
    p.hp = Math.min(p.hp, s.maxHp); p.mp = Math.min(p.mp, s.maxMp);
  };

  E.newFlags = () => ({ shards: { forest: false, catacombs: false, citadel: false }, defeated: {}, chests: {}, jars: {}, sealOpen: false, talked: {}, endingSeen: false, lore: {}, secrets: {}, blessings: {}, achievements: {}, lumiSeen: {}, lumiHints: {} });
  E.newQuests = () => ({ main: { active: false }, goblin: { state: 'none', progress: 0 }, herb: { state: 'none', progress: 0 } });
  E.shardCount = () => { const s = G.flags.shards; return (s.forest ? 1 : 0) + (s.catacombs ? 1 : 0) + (s.citadel ? 1 : 0); };

  E.serialize = function () {
    const p = G.player;
    return {
      v: 2, cls: p.cls, level: p.level, xp: p.xp, hp: Math.round(p.hp), mp: Math.round(p.mp), gold: p.gold,
      potions: { hp: p.potions.hp, mp: p.potions.mp }, equipment: Object.assign({}, p.equipment), owned: Object.keys(p.owned),
      area: G.areaId, spawnKey: G.spawnKey, x: Math.round(p.x), y: Math.round(p.y),
      quests: JSON.parse(JSON.stringify(G.quests)), flags: JSON.parse(JSON.stringify(G.flags)),
      stats: { kills: G.stats.kills, deaths: G.stats.deaths, playTime: Math.round(p.playTime), justDodges: G.stats.justDodges || 0, maxCombo: G.stats.maxCombo || 0, killedBy: Object.assign({}, G.stats.killedBy || {}) },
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
    try { const raw = localStorage.getItem(RPG.SAVE_KEY); if (!raw) return false; const d = JSON.parse(raw); return !!(d && (d.v === 1 || d.v === 2) && RPG.CLASSES[d.cls]); } catch (e) { return false; }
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
    // 구버전(v1) 세이브도 안전하게 병합 — 새 필드(비석·축복·업적) 기본값 채움
    G.flags = Object.assign(E.newFlags(), d.flags || {});
    const defF = E.newFlags();
    for (const k of ['lore', 'secrets', 'blessings', 'achievements', 'lumiSeen', 'lumiHints', 'defeated', 'chests', 'jars', 'talked']) {
      G.flags[k] = Object.assign({}, defF[k], (d.flags && d.flags[k]) || {});
    }
    G.flags.shards = Object.assign({ forest: false, catacombs: false, citadel: false }, (d.flags && d.flags.shards) || {});
    for (const k of Object.keys(G.flags.blessings)) {
      const id = k, lv = Math.floor(Number(G.flags.blessings[k]) || 0);
      if (!RPG.BLESSING_BY_ID[id] || lv <= 0) delete G.flags.blessings[k]; else G.flags.blessings[k] = Math.min(RPG.BLESSING_BY_ID[id].maxLv, lv);
    }
    G.quests = Object.assign(E.newQuests(), d.quests || {});
    G.stats.kills = (d.stats && d.stats.kills) || 0;
    G.stats.deaths = (d.stats && d.stats.deaths) || 0;
    G.stats.justDodges = (d.stats && d.stats.justDodges) || 0;
    G.stats.maxCombo = (d.stats && d.stats.maxCombo) || 0;
    G.stats.killedBy = Object.assign({}, (d.stats && d.stats.killedBy) || {});
    G.blessingQueue.length = 0; G.blessingChoices = []; G.combo.count = 0; G.combo.t = 0;
    G.settings.muted = !!(d.settings && d.settings.muted);
    A.setMuted(G.settings.muted);
    // 장비/축복 반영된 실제 최대치로 다시 보정
    const st2 = E.getStats(p);
    p.hp = clamp(p.hp, 1, st2.maxHp); p.mp = clamp(p.mp, 0, st2.maxMp);
    const areaId = RPG.MAPS[d.area] ? d.area : 'village';
    return { areaId: areaId, spawnKey: d.spawnKey || 'default', x: d.x, y: d.y, fromVersion: d.v || 1 };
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
    G.flags = E.newFlags(); G.quests = E.newQuests(); G.stats = { kills: 0, deaths: 0, savedAt: 0, justDodges: 0, maxCombo: 0, killedBy: {} };
    G.blessingQueue.length = 0; G.blessingChoices = []; G.combo.count = 0; G.combo.t = 0; G.hook = null;
    G.lumi.hinted = {}; G.lumi.say = ''; G.lumi.sayT = 0; G.lumi.pend = null; G.lumi.init = false;
    E.setState('intro');
    if (RPG.UI && RPG.UI.showIntro) RPG.UI.showIntro(cls);
  };
  E.beginAdventure = function () {
    if (!G.player) return;
    E.onFirstGesture();
    A.sfx('portal');
    if (RPG.UI && RPG.UI.hideStartScreens) RPG.UI.hideStartScreens();
    G.flags.lumiSeen.village = true;
    E.enterArea('village', 'default', { silent: true });
    E.setState('playing');
    E.saveGame(true);
    // ---- 오프닝 몰입 훅: 성배의 잔불 유성이 하늘을 스친다 (입력 막지 않음) ----
    G.hook = { t: 0, dur: 1.75 };
    G.lumi.pend = { t: 1.9, text: RPG.LUMI_LINES.village };
    A.sfx('emberMeteor');
    if (RPG.UI && RPG.UI.showBanner) RPG.UI.showBanner('여명의 마을', '잔불의 성배 — 첫 번째 불씨가 깨어난다', { soft: true });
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
    // ---- 루미: 플레이어 곁으로 재배치 ----
    const L = G.lumi;
    L.x = p.x - 18; L.y = p.y - 30; L.t = 0; L.say = ''; L.sayT = 0; L.target = null; L.init = true; L.hinted = {};
    if (!G.flags.lumiSeen[areaId]) {
      G.flags.lumiSeen[areaId] = true;
      L.pend = { t: 0.9, text: RPG.LUMI_LINES[areaId] || '' };
    } else L.pend = null;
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
   * 확장 시스템: 콤보 · 잔불의 축복 · 루미 · 저스트 회피 · 업적 · 모험 수첩
   * ===================================================================== */
  function addCombo(n) {
    const C = G.combo; C.count += n; C.t = 2.4;
    if (C.count > (C.best || 0)) C.best = C.count;
    if (C.count > (G.stats.maxCombo || 0)) G.stats.maxCombo = C.count;
    if (C.count > 0 && C.count % 10 === 0) { C.pulse = 0.5; addFloater(G.player.x, G.player.y - 66, C.count + ' COMBO!', '#ffe9a8', 14, true); }
    else if (C.count > 0 && C.count % 5 === 0) C.pulse = 0.32;
    if (C.count >= 10) unlockAchievement('combo_10');
  }
  E.addCombo = addCombo;

  function queueBlessing(reason) {
    for (const q of G.blessingQueue) if (q.reason === reason) return;
    G.blessingQueue.push({ reason: reason });
  }
  E.queueBlessing = queueBlessing;

  function rollBlessingChoices(n) {
    const pool = RPG.BLESSINGS.filter(b => (blessLv(b.id) || 0) < b.maxLv);
    const out = [], copy = pool.slice();
    while (out.length < n && copy.length) out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
    return out;
  }
  E.openBlessingCard = function () {
    if (G.state !== 'playing') return false;
    if (!G.blessingQueue.length) return false;
    if (RPG.BLESSINGS.every(b => (blessLv(b.id) || 0) >= b.maxLv)) { G.blessingQueue.length = 0; return false; }
    G.blessingChoices = rollBlessingChoices(3);
    E.setState('blessing');
    A.sfx('blessing');
    if (RPG.UI && RPG.UI.openBlessing) RPG.UI.openBlessing(G.blessingChoices, G.blessingQueue[0]);
    return true;
  };
  E.chooseBlessing = function (i) {
    if (G.state !== 'blessing') return false;
    const b = G.blessingChoices[i]; if (!b) return false;
    const p = G.player; const before = E.getStats(p);
    const cur = blessLv(b.id) || 0;
    const lv = Math.min(b.maxLv, cur + 1);
    G.flags.blessings[b.id] = lv;
    const after = E.getStats(p);
    p.hp = Math.min(after.maxHp, p.hp + Math.max(0, after.maxHp - before.maxHp));
    p.mp = Math.min(after.maxMp, p.mp + Math.max(0, after.maxMp - before.maxMp));
    G.blessingQueue.shift();
    A.sfx('blessing');
    addEffect({ type: 'levelup', x: p.x, y: p.y - 10, t: 0, dur: 1.0 });
    addEffect({ type: 'ring', x: p.x, y: p.y, t: 0, dur: 0.6, r0: 10, r1: 80, color: b.color, width: 3 });
    burst(p.x, p.y - 14, 22, { color: [b.color, '#fff3c4', '#ffffff'], spMin: 30, spMax: 140, up: -50, lifeMin: 0.4, lifeMax: 0.9, glow: true });
    addFloater(p.x, p.y - 54, '축복 — ' + b.name + ' Lv.' + lv, b.color, 11, true);
    RPG.UI && RPG.UI.toast('잔불의 축복: ' + b.name + ' Lv.' + lv + (cur > 0 ? ' (강화)' : ''), 'blessing');
    const total = Object.values(G.flags.blessings).reduce((s, v) => s + v, 0);
    unlockAchievement('first_blessing');
    if (total >= 5) unlockAchievement('bless_5');
    E.saveGame(true);
    if (G.blessingQueue.length && RPG.BLESSINGS.some(bb => (blessLv(bb.id) || 0) < bb.maxLv)) {
      G.blessingChoices = rollBlessingChoices(3);
      if (RPG.UI && RPG.UI.openBlessing) RPG.UI.openBlessing(G.blessingChoices, G.blessingQueue[0]);
    } else {
      G.blessingChoices = [];
      if (RPG.UI && RPG.UI.closeBlessing) RPG.UI.closeBlessing();
      E.setState('playing');
    }
    return true;
  };

  function lumiSay(text, dur) {
    if (!text) return;
    const L = G.lumi; L.say = text; L.sayDur = dur || 2.4; L.sayT = L.sayDur;
    if (G.flags && G.flags.achievements && !G.flags.achievements.lumi_friend) unlockAchievement('lumi_friend');
  }
  E.lumiSay = lumiSay;

  function unlockAchievement(id) {
    const def = RPG.ACHIEVEMENTS.find(a => a.id === id);
    if (!def) return false;
    G.flags.achievements = G.flags.achievements || {};
    if (G.flags.achievements[id]) return false;
    G.flags.achievements[id] = true;
    A.sfx('achievement');
    RPG.UI && RPG.UI.toast('업적 달성 — ' + def.name + ' : ' + def.desc, 'achievement');
    return true;
  }
  E.unlockAchievement = unlockAchievement;

  function chainThunder(from, lv) {
    const st = E.getStats(G.player);
    const near = G.enemies.filter(e => !e.dead && e !== from && dist2(e.x, e.y, from.x, from.y) < 130 * 130).sort((a, b) => dist2(a.x, a.y, from.x, from.y) - dist2(b.x, b.y, from.x, from.y)).slice(0, 2);
    if (!near.length) return;
    let ax = from.x, ay = from.y - 8;
    for (const t of near) {
      addEffect({ type: 'chainArc', x: ax, y: ay, x2: t.x, y2: t.y - 8, t: 0, dur: 0.22, color: '#9fd0ff' });
      lightFlash(t.x, t.y - 8, 70, [150, 200, 255], 0.18);
      damageEnemy(t, st.atk * 0.5 * lv * rand(0.92, 1.08), { chain: true, hitstop: 0.025, color: '#bfe0ff', spark: ['#9fd0ff', '#ffffff'] });
      ax = t.x; ay = t.y - 8;
    }
    if (G.realTime - (E._thunderSfx || 0) > 0.15) { E._thunderSfx = G.realTime; A.sfx('thunder'); }
  }

  function checkJustDodge(hx, hy) {
    const p = G.player;
    if (p.rollT <= 0.14) return false;
    if (p.justDodgeCd > 0) return false;
    p.justDodgeCd = 0.9; p.justDodgeT = 1.9;
    const st = E.getStats(p);
    G.slowmo = Math.max(G.slowmo || 0, 0.42);
    G.hitstop = Math.max(G.hitstop, 0.045);
    p.mp = Math.min(st.maxMp, p.mp + st.maxMp * 0.12);
    p.stam = Math.min(100, p.stam + 30);
    addFloater(p.x, p.y - 50, '저스트 회피!', '#ffe08a', 12, true);
    addEffect({ type: 'justDodge', x: p.x, y: p.y - 10, t: 0, dur: 0.45 });
    addEffect({ type: 'ring', x: p.x, y: p.y, t: 0, dur: 0.4, r0: 12, r1: 56, color: '#ffe08a', width: 3 });
    burst(p.x, p.y - 12, 16, { color: ['#ffe08a', '#fff3c4', '#ffffff', '#8fe6da'], spMin: 40, spMax: 160, lifeMin: 0.25, lifeMax: 0.6, glow: true });
    lightFlash(p.x, p.y - 12, 90, [255, 225, 150], 0.25);
    A.sfx('justDodge');
    G.stats.justDodges = (G.stats.justDodges || 0) + 1;
    unlockAchievement('first_dodge');
    if (G.stats.justDodges >= 10) unlockAchievement('dodge_master');
    return true;
  }
  E.checkJustDodge = checkJustDodge;

  function takeCrit(st) {
    const p = G.player;
    if (p && p.justDodgeT > 0) {
      p.justDodgeT = 0;
      addFloater(p.x, p.y - 56, '필살의 일격!', '#ffd24a', 11, true);
      lightFlash(p.x, p.y - 12, 70, [255, 210, 120], 0.2);
      return { crit: true, critMult: st.critMult * 1.35 };
    }
    return { crit: rollCrit(st), critMult: st.critMult };
  }

  function comboBonus(st) {
    if (!st.comboAtk) return 1;
    const stacks = Math.min(4, Math.floor((G.combo.count || 0) / 5));
    return 1 + st.comboAtk * stacks;
  }

  E.getJournal = function () {
    const flags = G.flags || E.newFlags();
    const lore = Object.keys(RPG.LORE).map(id => { const L = RPG.LORE[id]; return { id: id, area: RPG.MAPS[L.area] ? RPG.MAPS[L.area].name : L.area, title: L.title, text: L.text, found: !!flags.lore[id] }; });
    const monsters = [];
    for (const id of Object.keys(RPG.ENEMIES)) { const d = RPG.ENEMIES[id]; const k = (G.stats.killedBy && G.stats.killedBy[id]) || 0; monsters.push({ id: id, name: d.name, desc: d.lore || '', kills: k, unlocked: k > 0, boss: false }); }
    for (const id of Object.keys(RPG.BOSSES)) { const d = RPG.BOSSES[id]; const k = (G.stats.killedBy && G.stats.killedBy[id]) || 0; monsters.push({ id: id, name: d.name, desc: d.lore || '', kills: k, unlocked: k > 0 || !!flags.defeated[id], boss: true }); }
    const achievements = RPG.ACHIEVEMENTS.map(a => Object.assign({ unlocked: !!flags.achievements[a.id] }, a));
    const blessings = RPG.BLESSINGS.map(b => ({ id: b.id, name: b.name, en: b.en, color: b.color, lv: blessLv(b.id) || 0, maxLv: b.maxLv, desc: b.desc(Math.max(1, blessLv(b.id) || 0)) }));
    const loreFound = Object.keys(RPG.LORE).filter(id => flags.lore[id]).length;
    const achCount = RPG.ACHIEVEMENTS.filter(a => flags.achievements[a.id]).length;
    return { lore: lore, loreFound: loreFound, loreTotal: lore.length, monsters: monsters, achievements: achievements, achCount: achCount, blessings: blessings, stats: { justDodges: G.stats.justDodges || 0, maxCombo: G.stats.maxCombo || 0, kills: G.stats.kills || 0, secrets: Object.keys(flags.secrets || {}).filter(k => flags.secrets[k]).length } };
  };

  E.readLore = function (o) {
    const L = RPG.LORE[o.id]; if (!L) return;
    const first = !G.flags.lore[o.id];
    if (first) {
      G.flags.lore[o.id] = true; o.read = true;
      const p = G.player;
      p.gold += L.reward.gold;
      addXP(L.reward.xp);
      A.sfx('resonance'); addShake(3);
      addEffect({ type: 'pillar', x: o.x, y: o.y - 4, t: 0, dur: 0.7, color: '#a8ecff', w: 26 });
      addEffect({ type: 'ring', x: o.x, y: o.y - 8, t: 0, dur: 0.6, r0: 6, r1: 56, color: '#8fe6ff', width: 3 });
      burst(o.x, o.y - 26, 22, { color: ['#8fe6ff', '#d6fbff', '#ffffff', '#ffe08a'], spMin: 30, spMax: 130, up: -50, lifeMin: 0.4, lifeMax: 0.9, glow: true });
      lightFlash(o.x, o.y - 26, 110, [140, 220, 255], 0.4);
      addFloater(o.x, o.y - 40, '+' + L.reward.xp + ' XP · +' + L.reward.gold + ' G', '#a8ecff', 10);
      unlockAchievement('first_lore');
      const n = Object.keys(G.flags.lore).filter(id => G.flags.lore[id]).length;
      if (n >= 5) unlockAchievement('lore_5');
      if (n >= Object.keys(RPG.LORE).length) unlockAchievement('lore_all');
      lumiSay('룬이 우리 말로 속삭였어… 「' + L.title + '」', 2.6);
      E.saveGame(true);
    } else { A.sfx('ui'); }
    E.openDialog({ name: L.title, title: '고대의 룬 비석' + (first ? ' — 해독 완료' : ''), sprite: null, text: L.text + (first ? '\n\n— 고대의 기록이 모험 수첩에 새겨졌다. (+' + L.reward.xp + ' XP, +' + L.reward.gold + ' G)' : ''), choices: [{ label: '닫기', act: () => E.closeDialog() }] });
  };

  E.useRuneSwitch = function (o) {
    if (o.activated) { E.openDialog({ name: '룬 횃불', title: '이미 타오르고 있다', sprite: null, text: '룬 횃불은 환하게 타오르고 있다. 숨겨진 봉인은 이미 풀렸다.', choices: [{ label: '닫기', act: () => E.closeDialog() }] }); return; }
    o.activated = true; G.flags.secrets[o.id] = true;
    A.sfx('runeUnlock'); addShake(7);
    addEffect({ type: 'nova', x: o.x, y: o.y - 14, t: 0, dur: 0.7, r: 110, color: '#ffe08a' });
    addEffect({ type: 'pillar', x: o.x, y: o.y - 4, t: 0, dur: 0.8, color: '#ffe9a8', w: 34 });
    burst(o.x, o.y - 24, 30, { color: ['#ffe08a', '#ffd24a', '#ffffff', '#ff9a3d'], spMin: 40, spMax: 190, up: -60, lifeMin: 0.5, lifeMax: 1.1, glow: true });
    lightFlash(o.x, o.y - 24, 160, [255, 215, 130], 0.5);
    for (const c2 of G.area.objects) {
      if (c2.kind === 'chest' && c2.secret === o.id && c2.hidden) {
        c2.hidden = false; c2.revealT = 0.9;
        c2.solid = W.addSolid(G.area, c2.x - 12, c2.y - 10, c2.x + 12, c2.y + 2, c2);
        addEffect({ type: 'spawn', x: c2.x, y: c2.y - 8, t: 0, dur: 0.8, color: '#ffe08a', big: true });
        burst(c2.x, c2.y - 16, 18, { color: ['#ffe08a', '#fff3c4', '#ffffff'], spMin: 30, spMax: 130, up: -40, lifeMin: 0.4, lifeMax: 0.9, glow: true });
      }
    }
    if (o.id === 'forest_rune') unlockAchievement('secret_forest');
    if (o.id === 'catacomb_rune') unlockAchievement('secret_catacombs');
    RPG.UI && RPG.UI.showBanner('숨겨진 봉인이 풀렸다', '룬 횃불이 타오르며 비밀의 보물이 모습을 드러낸다');
    RPG.UI && RPG.UI.toast('비밀 발견! 숨겨진 보물상자가 나타났다.', 'achievement');
    lumiSay('반짝! 저기 뭔가 나타났어!', 2.2);
    E.saveGame(true);
  };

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
    if (!opts.dot && dmg > 0) {
      addCombo(1);
      const p0 = G.player;
      if (p0) {
        const st0 = E.getStats(p0);
        if (st0.lifesteal > 0) p0.hp = Math.min(st0.maxHp, p0.hp + Math.max(1, Math.round(dmg * st0.lifesteal)));
        const lvT = blessLv('thunder');
        if (lvT > 0 && !opts.chain && e.hp > 0 && Math.random() < 0.20 + 0.12 * lvT) chainThunder(e, lvT);
      }
    }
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
    if (p.rollT > 0.08) { if (!opts.dot) checkJustDodge(p.x, p.y); return 0; }
    if (p.iframeT > 0) return 0;
    const stD = E.getStats(p);
    let dmg = raw;
    if (!opts.trueDmg) dmg = Math.max(1, Math.round(raw - stD.def * 0.45));
    if (p.buffs.oath > 0) dmg = Math.max(1, Math.round(dmg * 0.5));
    if (stD.dmgReduce > 0) dmg = Math.max(1, Math.round(dmg * (1 - stD.dmgReduce)));
    p.hp -= dmg; p.iframeT = 0.55 + (stD.iframeBonus || 0); p.hurtFlash = 0.25;
    // 축복: 서리 갑옷 — 피격 시 주위 적 둔화
    if (stD.frostArmor > 0) {
      const r2 = 78 + stD.frostArmor * 10;
      for (const en of G.enemies) { if (en.dead) continue; if (dist2(en.x, en.y, p.x, p.y) < r2 * r2) en.slowT = Math.max(en.slowT, 1.0 + 0.4 * stD.frostArmor); }
      addEffect({ type: 'nova', x: p.x, y: p.y, t: 0, dur: 0.4, r: r2, color: '#8fd8ff' });
    }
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
    G.stats.killedBy = G.stats.killedBy || {};
    G.stats.killedBy[e.def.id] = (G.stats.killedBy[e.def.id] || 0) + 1;
    e.deadT = e.isBoss ? 0.02 : 0.25;
    const p = G.player;
    burst(e.x, e.y - e.r, e.isBoss ? 40 : 14, { color: e.isBoss ? ['#ffd24a', '#ff9a3d', '#ffffff', '#b06cff'] : ['#ffffff', '#ffd24a', '#c9c9e0'], spMin: 40, spMax: e.isBoss ? 260 : 150, lifeMin: 0.3, lifeMax: 0.8, glow: true });
    A.sfx('enemyDie');
    if (e.isBoss) { onBossDefeated(e); return; }
    addCombo(2);
    // rewards
    const xp = Math.round(e.xp);
    addFloater(e.x, e.y - 34, '+' + xp + ' XP', '#7de0ff', 8);
    addXP(xp);
    const gmin = e.gold ? e.gold[0] : 1, gmax = e.gold ? e.gold[1] : 2;
    const stF = E.getStats(p);
    dropGold(e.x, e.y, Math.round(rand(gmin, gmax) * (1 + (stF.fortune || 0))), e.isMinion ? 0 : 1);
    if (Math.random() < 0.07) dropPotion(e.x, e.y, Math.random() < 0.65 ? 'hp' : 'mp');
    const st = E.getStats(p);
    if (st.lifeOnKill > 0) { p.hp = Math.min(st.maxHp, p.hp + st.lifeOnKill); }
    // 축복: 잔불의 흡혈 — 처치 시 최대 HP 비율 회복
    const lvEl = blessLv('ember_lifesteal');
    if (lvEl > 0 && !e.isMinion) { const heal = Math.round(st.maxHp * 0.04 * lvEl); p.hp = Math.min(st.maxHp, p.hp + heal); }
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
    n = Math.round(n * (1 + (E.getStats(p).fortune || 0)));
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
      RPG.UI && RPG.UI.toast('레벨 업! Lv.' + p.level + ' — 잔불의 축복을 선택하자', 'level');
      queueBlessing('levelup');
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
    if (RPG.UI) { RPG.UI.showBoss(e); RPG.UI.showBanner(def.name, def.title, { boss: true }); }
    if (def.intro) RPG.UI && RPG.UI.toast(def.intro, 'boss');
    G.lumi.pend = { t: 3.05, text: def.pattern === 'malachai' ? '…이건, 말라카이야. 조심해! 내 힘을 다 줄게!' : '…조심해! 보통 상대가 아니야!' };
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
    if (def.id === 'forest_guardian') unlockAchievement('boss_guardian');
    if (def.id === 'catacomb_golem') unlockAchievement('boss_golem');
    if (def.id === 'malachai') unlockAchievement('boss_malachai');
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
      queueBlessing('shard');
      lumiSay('성배의 조각이야… 우리가 하나 더 가까워졌어!', 2.4);
    }
    E.saveGame(true);
    if (def.id === 'malachai') {
      G.flags.shards.citadel = true;
      RPG.UI && RPG.UI.showBanner('성배 조각 3개 완성!', '잔불의 성배가 다시 타오른다');
      queueBlessing('shard');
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
    p.justDodgeT = Math.max(0, p.justDodgeT - dt); p.justDodgeCd = Math.max(0, p.justDodgeCd - dt); p.bobT += dt;
    if (p.burnT > 0) { p.burnT -= dt; p.burnTick -= dt; if (p.burnTick <= 0) { p.burnTick = 0.5; damagePlayer(Math.max(2, Math.round(st.maxHp * 0.025)), { dot: true, trueDmg: true }); } }
    if (p.slowT > 0) p.slowT -= dt;
    // regen
    p.mp = Math.min(st.maxMp, p.mp + st.mpRegen * dt * 1.15);
    p.stam = Math.min(100, p.stam + 26 * (1 + st.staRegenPct) * dt);
    if (p.buffs.oath > 0) { p.hp = Math.min(st.maxHp, p.hp + st.maxHp * 0.02 * dt); if (Math.random() < 0.3) addParticle({ x: p.x + rand(-12, 12), y: p.y - rand(0, 30), vy: -30, life: 0.6, size: 2, color: '#ffe08a', glow: true, shape: 'circ' }); }
    // 축복: 잔불의 오라
    if (st.emberAura > 0) {
      p.auraTick -= dt;
      if (p.auraTick <= 0) {
        p.auraTick = 0.5;
        for (const en of G.enemies) { if (en.dead) continue; if (Math.hypot(en.x - p.x, en.y - p.y) < 66 + en.r) damageEnemy(en, st.atk * st.emberAura * 0.5, { dot: true, trueDmg: true, color: '#ff9a3d', small: true }); }
        if (G.enemies.some(en => !en.dead && Math.hypot(en.x - p.x, en.y - p.y) < 66 + en.r)) addParticle({ x: p.x + rand(-30, 30), y: p.y - rand(0, 12), vy: -22, life: 0.5, size: 2.6, color: '#ff9a3d', glow: true, shape: 'circ' });
      }
    }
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
        p.rollX = dx / l; p.rollY = dy / l; p.rollT = 0.34; p.iframeT = Math.max(p.iframeT, 0.27); p.stam -= 22; p.rollCd = 0.12 * (1 - (st.rollCdReduce || 0));
        p.aimX = p.rollX; p.aimY = p.rollY; setDirFromVec(p, p.rollX, p.rollY);
        A.sfx('roll');
        burst(p.x, p.y, 6, { color: ['#d8d0c0', '#a89a86'], spMin: 20, spMax: 70, lifeMin: 0.2, lifeMax: 0.4, sizeMin: 2, sizeMax: 3.2 });
        addEffect({ type: 'dustPuff', x: p.x, y: p.y, t: 0, dur: 0.38, r: 20 });
        if (p.cls === 'ranger') p.buffs.rangerBuff = 1.2;
      }
    }
    if (p.rollT > 0) {
      const sp = 250 * (0.55 + p.rollT / 0.34 * 0.6);
      W.move(G.area, p, p.rollX * sp * dt, p.rollY * sp * dt, p.r);
      p.moving = true; p.animT += dt * 14;
      if (Math.random() < 0.4) addParticle({ x: p.x + rand(-4, 4), y: p.y, vy: -10, life: 0.3, size: 2.4, color: '#c8c0b0', shape: 'circ' });
      if (Math.random() < 0.25) addParticle({ x: p.x - p.rollX * 6 + rand(-3, 3), y: p.y - 2, vx: -p.rollX * 14, vy: -6, life: 0.32, size: 3.4, color: '#cfc6b4', shape: 'circ', drag: 2 });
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
          addParticle({ x: p.x - mx * 6 + rand(-2, 2), y: p.y - 1, vx: -mx * 10 + rand(-6, 6), vy: -10, life: 0.42, size: 3.2, color: dustCol, shape: 'circ', drag: 2.4 });
          addParticle({ x: p.x - mx * 4 + rand(-3, 3), y: p.y - 2, vx: -mx * 6 + rand(-8, 8), vy: -14, life: 0.5, size: 2.4, color: dustCol, shape: 'circ', drag: 2.6 });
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
      addEffect({ type: 'slashTrail', x: p.x + ax * 12, y: p.y - 10 + ay * 10, ang: ang, r: range * 0.95, arc: arc * 0.9, t: 0, dur: 0.34, color: combo === 2 ? '#ffe08a' : '#cfe2ff', heavy: combo === 2 });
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
          const cr = takeCrit(st);
          let raw = st.atk * mult * (p.buffs.oath > 0 ? 1.25 : 1) * comboBonus(st) * rand(0.92, 1.08);
          damageEnemy(e, raw, { crit: cr.crit, critMult: cr.critMult, kx: Math.cos(ang) * (combo === 2 ? B.knock3 : B.knock), ky: Math.sin(ang) * (combo === 2 ? B.knock3 : B.knock) * 0.8, ang: ang, hitstop: combo === 2 ? 0.075 : 0.045 });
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
      const cr = takeCrit(st);
      const ang = Math.atan2(ay, ax) + rand(-0.03, 0.03);
      spawnProjectile({ x: p.x + ax * 16, y: p.y - 12 + ay * 12, vx: Math.cos(ang) * B.speed, vy: Math.sin(ang) * B.speed, r: 5, dmg: st.atk * B.mult * comboBonus(st) * rand(0.94, 1.06), team: 'player', kind: 'arrow', ang: ang, life: 1.1, pierce: B.pierce, crit: cr.crit, critMult: cr.critMult, knock: 70 });
      A.sfx('arrow');
    } else if (B.type === 'fireball') {
      p.attackCd = B.cd / aspdMul; p.attackAnim = 0.2; p.attackKind = 'cast';
      const cr = takeCrit(st);
      const ang = Math.atan2(ay, ax);
      spawnProjectile({ x: p.x + ax * 16, y: p.y - 12 + ay * 12, vx: Math.cos(ang) * B.speed, vy: Math.sin(ang) * B.speed, r: 7, dmg: st.atk * B.mult * (1 + st.skillPower * 0.5) * comboBonus(st) * rand(0.94, 1.06), team: 'player', kind: 'fireball', ang: ang, life: 1.5, pierce: 0, crit: cr.crit, critMult: cr.critMult, splash: B.splash, burn: 2.0, burnDps: st.atk * 0.22, knock: 110 });
      A.sfx('fireball');
    }
  }

  function trySkill(which) {
    const p = G.player, st = E.getStats(p), C = RPG.CLASSES[p.cls], sk = C.skills[which];
    if (p.rollT > 0 || p.dead) return;
    if (p.skillCd[which] > 0) { return; }
    if (p.mp < sk.mp) { if (!E._denyT || G.realTime - E._denyT > 0.5) { E._denyT = G.realTime; A.sfx('deny'); RPG.UI && RPG.UI.toast('마나가 부족합니다.', 'bad'); } return; }
    p.mp -= sk.mp; p.skillCd[which] = sk.cd * (1 - st.cdr);
    // 축복: 폭풍의 메아리 — 확률로 쿨다운 60% 환급
    const lvEcho = blessLv('storm_echo');
    if (lvEcho > 0 && Math.random() < 0.20 * lvEcho) {
      p.skillCd[which] *= 0.4;
      addFloater(p.x, p.y - 46, '폭풍의 메아리!', '#c8b0ff', 10);
      addEffect({ type: 'ring', x: p.x, y: p.y, t: 0, dur: 0.3, r0: 6, r1: 38, color: '#c8b0ff', width: 2 });
    }
    // 축복: 태양의 섬광 — 확률로 주변 황금 폭발·기절
    const lvSun = blessLv('sun_flash');
    if (lvSun > 0 && Math.random() < 0.20 * lvSun) {
      addFloater(p.x, p.y - 46, '태양의 섬광!', '#ffe08a', 10);
      E.after(0.12, () => {
        if (G.state !== 'playing' && G.state !== 'blessing') return;
        const pp = G.player, s2 = E.getStats(pp);
        addEffect({ type: 'nova', x: pp.x, y: pp.y, t: 0, dur: 0.5, r: 95, color: '#ffe08a' });
        lightFlash(pp.x, pp.y - 10, 120, [255, 225, 140], 0.3); A.sfx('holy');
        for (const en of G.enemies) { if (en.dead) continue; if (Math.hypot(en.x - pp.x, (en.y - 8) - (pp.y - 8)) < 95 + en.r) damageEnemy(en, s2.atk * 0.8 * rand(0.95, 1.05), { crit: false, stun: 0.35, hitstop: 0.04, color: '#fff3c4', spark: ['#ffe08a', '#ffffff'] }); }
      });
    }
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
        const cr = takeCrit(st);
        damageEnemy(e, st.atk * 2.3 * sp * comboBonus(st) * rand(0.95, 1.05), { crit: cr.crit, critMult: cr.critMult, kx: (dx / (d || 1)) * 260, ky: (dy / (d || 1)) * 220, stun: 0.45, hitstop: 0.09, color: cr.crit ? '#ffd24a' : '#fff3c4', spark: ['#ffe08a', '#ffffff'] });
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
        const cr = takeCrit(st);
        spawnProjectile({ x: p.x + ax * 14, y: p.y - 12 + ay * 12, vx: Math.cos(a) * 470, vy: Math.sin(a) * 470, r: 5, dmg: st.atk * 0.85 * sp * comboBonus(st) * rand(0.94, 1.06), team: 'player', kind: 'arrow', ang: a, life: 1.0, pierce: 1, crit: cr.crit, critMult: cr.critMult, knock: 90, tint: '#9cffb4' });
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
            const cr = takeCrit(st);
            damageEnemy(e, st.atk * 1.25 * sp * comboBonus(st) * rand(0.94, 1.06), { crit: cr.crit, critMult: cr.critMult, stun: 0.25, hitstop: 0.04, color: cr.crit ? '#ffd24a' : '#fff3a0', spark: ['#ffe45a', '#fffbe0'] });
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
        const cr = takeCrit(st);
        damageEnemy(e, st.atk * 1.4 * sp * comboBonus(st) * rand(0.95, 1.05), { crit: cr.crit, critMult: cr.critMult, slow: 3.0, kx: (dx / (d || 1)) * 90, ky: (dy / (d || 1)) * 80, hitstop: 0.05, color: cr.crit ? '#ffd24a' : '#bff0ff', spark: ['#bff0ff', '#ffffff'] });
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
            if (p.rollT > 0.08) {
              // 구르기 무적 — 간발의 차면 저스트 회피
              checkJustDodge(pr.x, pr.y);
              if (pr.splash) { explodeProjectile(pr, pr.x, pr.y); dead = true; }
            } else if (p.iframeT <= 0) {
              damagePlayer(pr.dmg, { kx: Math.cos(Math.atan2(pr.vy, pr.vx)) * (pr.knock || 120), ky: Math.sin(Math.atan2(pr.vy, pr.vx)) * (pr.knock || 120) * 0.7, burn: pr.burn ? pr.burnDur || 2 : 0, slow: pr.slow || 0 });
              if (pr.splash) explodeProjectile(pr, pr.x, pr.y);
              dead = true;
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
        if (o.hidden) continue;
        if (G.flags.chests[o.id]) continue;
        if (o.opened) continue;
        consider(o, o.x, o.y - 8, 36, '보물상자 열기', () => E.openChest(o));
      } else if (o.kind === 'lorestone') {
        consider(o, o.x, o.y - 14, 44, (G.flags.lore[o.id] ? '고대 비석 다시 읽기' : '고대 룬 비석 해독'), () => E.readLore(o));
      } else if (o.kind === 'runeswitch') {
        consider(o, o.x, o.y - 14, 44, (o.activated ? '룬 횃불 살펴보기' : '룬 횃불에 불을 붙이기'), () => E.useRuneSwitch(o));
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
    if (loot.blessing) { queueBlessing('blessing'); msgs.push('잔불의 축복'); }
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
  E.openInventory = function (tab) { if (G.state !== 'playing') return; G.invTab = tab || 'gear'; E.setState('inventory'); RPG.UI && RPG.UI.openInventory(G.invTab); };
  E.openJournal = function () { E.openInventory('journal'); };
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
    if (G.state === 'dialog' || G.state === 'shop' || G.state === 'inventory' || G.state === 'map' || G.state === 'pause' || G.state === 'victory' || G.state === 'blessing') {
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
    updateLumi(dt);
    updateCamera(realDt);
    // 오프닝 유성 훅 타이머
    if (G.hook) { G.hook.t += realDt; if (G.hook.t >= G.hook.dur) G.hook = null; }
    // 콤보 타이머
    if (G.combo.t > 0) { G.combo.t -= dt; if (G.combo.t <= 0) G.combo.count = 0; }
    if (G.combo.pulse > 0) G.combo.pulse = Math.max(0, G.combo.pulse - dt);
    // near interact
    G.nearInteract = findInteract();
    // 레벨업·성배 조각 → 잔불의 축복 3택 카드
    if (G.blessingQueue.length && G.state === 'playing') { E.openBlessingCard(); if (G.state !== 'playing') return; }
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
    // 미세한 카메라 선행(look-ahead): 바라보는/움직이는 방향으로 살짝 앞당김
    G.cam.laX = G.cam.laX || 0; G.cam.laY = G.cam.laY || 0;
    const tlaX = (p.moving ? p.aimX : 0) * 16, tlaY = (p.moving ? p.aimY : 0) * 10;
    const lk = snap ? 1 : 1 - Math.pow(0.05, dt);
    G.cam.laX += (tlaX - G.cam.laX) * lk; G.cam.laY += (tlaY - G.cam.laY) * lk;
    let tx = p.x + G.cam.laX - v.w / 2, ty = p.y + G.cam.laY - 12 - v.h / 2;
    tx = clamp(tx, 0, Math.max(0, area.tw - v.w)); ty = clamp(ty, 0, Math.max(0, area.th - v.h));
    if (snap) { G.cam.x = tx; G.cam.y = ty; }
    else { const k = 1 - Math.pow(0.001, dt); G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k; }
    if (G.cam.shake > 0.1) { G.cam.sx = rand(-1, 1) * G.cam.shake; G.cam.sy = rand(-1, 1) * G.cam.shake; } else { G.cam.sx = 0; G.cam.sy = 0; }
    G.cam.x = clamp(G.cam.x, 0, Math.max(0, area.tw - v.w)); G.cam.y = clamp(G.cam.y, 0, Math.max(0, area.th - v.h));
  }

  /* ---------- 루미(잔불 정령) 업데이트 ---------- */
  function updateLumi(dt) {
    const L = G.lumi, p = G.player, area = G.area;
    if (!L || !p || !area) return;
    L.t += dt;
    if (L.sayT > 0) L.sayT = Math.max(0, L.sayT - dt);
    if (L.pend) { L.pend.t -= dt; if (L.pend.t <= 0) { lumiSay(L.pend.text, 2.8); L.pend = null; } }
    // 흥미 대상 탐색: 미해독 비석 > 안 연 상자 > 꺼진 룬 횃불 > 다음 목적지
    let target = null, bestD = 240;
    for (const o of area.objects) {
      if (o.kind === 'lorestone' && !G.flags.lore[o.id]) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bestD) { bestD = d; target = { x: o.x, y: o.y - 26, kind: 'lore', obj: o }; } }
      else if (o.kind === 'chest' && !o.hidden && !o.opened && !G.flags.chests[o.id]) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bestD * 0.95) { bestD = d; target = { x: o.x, y: o.y - 18, kind: 'chest', obj: o }; } }
      else if (o.kind === 'runeswitch' && !o.activated) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bestD * 1.05) { bestD = d; target = { x: o.x, y: o.y - 28, kind: 'rune', obj: o }; } }
    }
    L.target = target;
    // 목표에 다가가 살짝 그쪽으로 날아가 반짝임 / 평소엔 플레이어 뒤를 부드럽게 따라다님
    let desX, desY;
    if (target) {
      const dx = target.x - p.x, dy = target.y - p.y, dd = Math.hypot(dx, dy) || 1;
      const pull = Math.min(0.72, 24 / dd);
      desX = p.x + dx * pull + Math.cos(L.t * 1.7) * 6; desY = p.y - 30 + dy * pull * 0.7 + Math.sin(L.t * 2.3) * 4;
    } else {
      const back = -14, side = 16;
      desX = p.x + (p.dir === 'left' ? side : p.dir === 'right' ? -side : -back) + Math.cos(L.t * 1.4) * 5;
      desY = p.y - 31 + Math.sin(L.t * 2.0) * 4;
    }
    const k = 1 - Math.pow(0.0009, dt);
    L.x += (desX - L.x) * k; L.y += (desY - L.y) * k;
    // 반짝임 파티클
    if (Math.random() < (target ? 0.5 : 0.16)) {
      const col = target ? (target.kind === 'lore' ? '#8fe6ff' : target.kind === 'rune' ? '#d0b0ff' : '#ffe08a') : (Math.random() < 0.5 ? '#ffe08a' : '#8fe6da');
      addParticle({ x: L.x + rand(-5, 5), y: L.y + rand(-4, 4) + 4, vx: rand(-10, 10), vy: rand(-24, -8), life: rand(0.4, 0.9), size: rand(1.4, 2.4), color: col, glow: true, shape: 'circ' });
      if (target && Math.random() < 0.4) addParticle({ x: target.x + rand(-8, 8), y: target.y + rand(-6, 6), vy: -16, life: 0.7, size: 1.8, color: col, glow: true, shape: 'circ' });
    }
    // 미해독 비석 근처 첫 힌트 말풍선
    if (target && target.kind === 'lore' && !L.hinted[target.obj.id] && Math.hypot(target.x - p.x, target.y - p.y) < 96 && L.sayT <= 0) {
      L.hinted[target.obj.id] = true;
      lumiSay('저 비석에 룬이 새겨져 있어. 가까이 가서 (E)로 읽어 봐!', 2.4);
    }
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
    // 지면 데칼(광장 룬 문양 석판 등)
    for (const dcl of area.decals) {
      if (dcl.x < cam.x - 120 || dcl.x > cam.x + cw + 120 || dcl.y < cam.y - 120 || dcl.y > cam.y + ch + 120) continue;
      const pulse = 0.74 + 0.26 * Math.sin(G.time * 1.5 + dcl.x * 0.01);
      ctx.save(); ctx.globalAlpha = pulse;
      ctx.drawImage(dcl.sprite, Math.round(dcl.x - dcl.sprite.width / 2 - cam.x), Math.round(dcl.y - dcl.sprite.height / 2 - cam.y));
      ctx.restore();
    }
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
    for (const ef of G.effects) if (ef.type === 'ring' || ef.type === 'oath' || ef.type === 'spawn' || ef.type === 'nova' || ef.type === 'smite' || ef.type === 'dustPuff') drawEffect(ctx, ef, cam);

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
    for (const dc of area.decor) {
      if (dc.type === 'soulfire' || dc.type === 'floatdebris') continue;
      if (dc.x < cam.x - 90 || dc.x > cam.x + cw + 90 || dc.y < cam.y - 120 || dc.y > cam.y + ch + 120) continue;
      list.push({ sortY: dc.sortY, kind: 'decor', d: dc });
    }
    for (const k of G.pickups) list.push({ sortY: k.y + 2000, kind: 'pickup', k: k });
    if (p) list.push({ sortY: p.y, kind: 'player' });
    list.sort((a, b) => a.sortY - b.sortY);
    for (const it of list) {
      if (it.kind === 'spr') ctx.drawImage(it.c, Math.round(it.x - it.ax - cam.x), Math.round(it.y - it.ay - cam.y));
      else if (it.kind === 'obj') drawObject(ctx, it.o, cam);
      else if (it.kind === 'decor') drawDecor(ctx, it.d, cam);
      else if (it.kind === 'portal') drawPortal(ctx, it.o, cam);
      else if (it.kind === 'torch') drawTorch(ctx, it.o, cam);
      else if (it.kind === 'enemy') drawEnemy(ctx, it.e, cam);
      else if (it.kind === 'pickup') drawPickup(ctx, it.k, cam);
      else if (it.kind === 'player') drawPlayer(ctx, p, cam);
    }
    // 떠다니는 파편 · 혼불 (Y정렬 바깥의 부유물)
    for (const dc of area.decor) {
      if (dc.x < cam.x - 90 || dc.x > cam.x + cw + 90 || dc.y < cam.y - 120 || dc.y > cam.y + ch + 120) continue;
      if (dc.type === 'floatdebris') drawDecor(ctx, dc, cam);
      else if (dc.type === 'soulfire') { ctx.drawImage(dc.sprite, Math.round(dc.x - dc.sprite.width / 2 - cam.x), Math.round(dc.y - dc.sprite.height + 2 - cam.y)); drawFlame(ctx, dc.x - cam.x, dc.y - 8 - cam.y, G.realTime + dc.seed * 5, 0.7, '#4fa8e8', '#c8f2ff'); }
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
    // 지역별 플레이어 발광 색조: 석묘는 고요한 푸른 기운, 숲은 청록, 성채는 은은한 잔열
    if (p && area.theme === 'catacombs') extra.push({ x: p.x, y: p.y - 14, r: 150, color: [110, 150, 255], a: 0.52, flicker: false });
    else if (p && area.theme === 'forest') extra.push({ x: p.x, y: p.y - 14, r: 130, color: [90, 200, 170], a: 0.20, flicker: false });
    extra.push({ x: G.lumi.x, y: G.lumi.y, r: 64, color: [255, 220, 130], a: 0.85, flicker: true, phase: 0.5 });
    W.drawLighting(ctx, area, cam, cw, ch, G.time, extra);
    // 지역별 빛줄기·안개·열기 (조명 위 가산 레이어)
    drawAtmosphere(ctx, cam, cw, ch);
    // ambient weather (above lighting)
    drawAmbient(ctx, cam);
    // 루미 · 촌장 빛기둥 · 월드 텍스트
    drawLumi(ctx, cam);
    drawBeacon(ctx, cam);
    drawFloatText(ctx, cam);
    // enemy windup telegraphs (arc / aim lines)
    for (const e of G.enemies) if (!e.dead && e.state === 'windup') drawEnemyTelegraph(ctx, e, cam);
    // 색조 그레이딩 · 은은한 비네팅 · 소프트 블룸
    drawPostFX(cw, ch, area, cam);
    // 오프닝 유성 훅 (화면 좌표)
    if (G.hook) drawHook(ctx, cw, ch);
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
    // 대기 중 호흡(2프레임) / 이동 중 걷기 4프레임
    let spr, frames;
    if (p.moving && p.rollT <= 0) { frames = set[p.dir]; spr = frames[(Math.floor(p.animT) % 4 + 4) % 4]; }
    else { const idf = set.idle[p.dir] || set[p.dir]; spr = idf[Math.floor(G.realTime * 2.2 + p.x * 0.02) % idf.length]; }
    // 부드러운 접지 그림자
    shadow(c, sx, sy + 1, 13 + Math.sin(G.time * 3 + p.x) * 0.6, 5.2);
    c.save();
    if (p.iframeT > 0 && p.iframeT < 0.5) c.globalAlpha = 0.55 + 0.45 * Math.sin(p.iframeT * 70);
    if (p.buffs.oath > 0) {
      c.strokeStyle = 'rgba(255,224,138,' + (0.55 + 0.3 * Math.sin(G.time * 8)) + ')'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(sx, sy - 2, 20, 10, 0, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(255,224,138,0.10)'; c.beginPath(); c.ellipse(sx, sy - 16, 20, 24, 0, 0, TAU); c.fill();
    }
    if (p.justDodgeT > 0) {
      c.strokeStyle = 'rgba(255,224,138,' + (0.45 + 0.3 * Math.sin(G.time * 14)) + ')'; c.lineWidth = 1.6;
      c.beginPath(); c.ellipse(sx, sy - 1, 17, 8, 0, 0, TAU); c.stroke();
    }
    // 걷기 바운스 · 스쿼시/스트레치, 구르기 압축
    let offY = 0, scX = 1, scY = 1;
    if (p.rollT > 0) {
      const k = 1 - Math.abs(p.rollT / 0.34 - 0.5) * 2;
      scX = 1 + 0.16 * k; scY = 1 - 0.26 * k; offY = 1;
    } else if (p.moving) {
      const f = (Math.floor(p.animT) % 4 + 4) % 4;
      offY = (f === 1 || f === 3) ? -1.6 : 0.4;
      scY = (f === 1 || f === 3) ? 1.045 : 0.975; scX = (f === 1 || f === 3) ? 0.98 : 1.02;
    } else {
      const br = Math.sin(G.realTime * 2.2 + p.x * 0.02);
      scY = 1 + br * 0.018; scX = 1 - br * 0.012; offY = br * 0.4;
    }
    if (p.attackAnim > 0) { offY -= 1.2; scX += 0.05; }
    c.translate(sx, sy); c.scale(scX, scY); c.translate(-sx, -sy);
    const bobOff = offY;
    // 황금 잔상(저스트 회피 직후)
    if (p.justDodgeT > 1.2) {
      c.save(); c.globalAlpha = (p.justDodgeT - 1.2) * 1.2; c.globalCompositeOperation = 'lighter';
      c.drawImage(spr, sx - Math.floor(spr.width / 2) - 6, sy - spr.height + 3 + bobOff);
      c.drawImage(spr, sx - Math.floor(spr.width / 2) + 6, sy - spr.height + 3 + bobOff);
      c.restore();
    }
    c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 3 + bobOff);
    c.restore();
    if (p.hurtFlash > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(0.55, p.hurtFlash * 2); c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 3); c.restore(); }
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
    if (e.slowT > 0) {
      // 서리 둔화: 발밑 서리 고리 + 은은한 차가운 입김 (몸 전체를 덮는 판때기 오버레이 제거)
      c.save(); c.strokeStyle = 'rgba(150,222,255,' + (0.42 + 0.18 * Math.sin(G.time * 6)) + ')'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(sx, sy, r + 8, (r + 8) * 0.42, 0, 0, TAU); c.stroke();
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.13; c.fillStyle = '#7fd8ff';
      c.beginPath(); c.ellipse(sx, sy - spr.height * 0.45, r * 0.85, spr.height * 0.4, 0, 0, TAU); c.fill();
      c.restore();
    }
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
      const idf = set.idle.down;
      const spr = idf[Math.floor(G.realTime * 2.0 + o.x * 0.03) % idf.length];
      shadow(c, sx, sy + 1, 12, 5);
      c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 3);
      // 살아 숨 쉬는 머리 위 마커: ! (새 의뢰) / ? (보고) / ✦ (일상)
      let mark = '✦', mcol = '#ffe6a0', urgent = false;
      if (o.id === 'elder') {
        if (!G.flags.talked.elder) { mark = '!'; mcol = '#ffe08a'; urgent = true; }
        else if (G.quests.main.active && E.getMainStep() < 4) { mark = '✦'; }
      } else if (o.id === 'boren' || o.id === 'liana') {
        const q = G.quests[o.id === 'boren' ? 'goblin' : 'herb'];
        if (q.state === 'none') { mark = '!'; mcol = '#ffe08a'; urgent = true; }
        else if (q.state === 'ready') { mark = '?'; mcol = '#9cffb4'; urgent = true; }
      }
      const bob = Math.sin(G.realTime * 3.2 + o.x * 0.05) * 2.2;
      const my = sy - spr.height - 12 + bob;
      c.save();
      const pulse = 0.75 + 0.25 * Math.sin(G.realTime * 4 + o.x);
      const bgG = c.createRadialGradient(sx, my, 1, sx, my, 16); bgG.addColorStop(0, 'rgba(255,215,130,' + (0.34 * pulse) + ')'); bgG.addColorStop(1, 'rgba(255,215,130,0)');
      c.fillStyle = bgG; c.beginPath(); c.arc(sx, my, 16, 0, TAU); c.fill();
      c.fillStyle = 'rgba(18,14,30,0.9)'; c.beginPath(); c.arc(sx, my, 7.5, 0, TAU); c.fill();
      c.strokeStyle = mcol; c.lineWidth = 1.3; c.beginPath(); c.arc(sx, my, 7.5, 0, TAU); c.stroke();
      c.fillStyle = mcol; c.font = 'bold 10px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(mark, sx, my + 0.5);
      c.restore();
      return;
    }
    if (o.kind === 'chest') {
      if (o.hidden) return;
      const opened = (o.opened || G.flags.chests[o.id]);
      const spr = opened ? S.obj.chestOpen : S.obj.chestClosed;
      let offY = 0, alpha = 1;
      if (o.revealT > 0) { o.revealT = Math.max(0, o.revealT - 0.016); alpha = Math.min(1, 1 - o.revealT / 0.9); offY = -o.revealT * 10; }
      shadow(c, sx, sy, 15, 5.4);
      c.save(); c.globalAlpha = alpha;
      c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2 + offY);
      if (!opened) { const g2 = c.createRadialGradient(sx, sy - 12, 1, sx, sy - 12, 22); g2.addColorStop(0, 'rgba(255,220,130,' + (0.2 + 0.12 * Math.sin(G.realTime * 2.5 + o.x)) + ')'); g2.addColorStop(1, 'rgba(255,220,130,0)'); c.fillStyle = g2; c.beginPath(); c.arc(sx, sy - 12, 22, 0, TAU); c.fill(); }
      c.restore();
      return;
    }
    if (o.kind === 'lorestone') {
      const read = !!G.flags.lore[o.id] || o.read;
      const spr = read ? S.obj.lorestoneRead : S.obj.lorestone;
      shadow(c, sx, sy + 1, 13, 4.4);
      c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2 + (read ? 0 : Math.sin(G.realTime * 1.8 + o.x) * 0.8));
      if (!read) {
        const g2 = c.createRadialGradient(sx, sy - 24, 2, sx, sy - 24, 26);
        const pl = 0.5 + 0.3 * Math.sin(G.realTime * 2.4 + o.x * 0.02);
        g2.addColorStop(0, 'rgba(140,225,255,' + (0.22 * pl) + ')'); g2.addColorStop(1, 'rgba(140,225,255,0)');
        c.fillStyle = g2; c.beginPath(); c.arc(sx, sy - 24, 26, 0, TAU); c.fill();
        for (let i = 0; i < 2; i++) { const t = G.realTime * 0.9 + i * 1.7; const px = sx + Math.sin(t * 1.3 + i * 2) * 9, py = sy - 20 - ((t * 12) % 22); c.fillStyle = 'rgba(190,245,255,' + (0.7 - (t % 2) * 0.25) + ')'; c.fillRect(px, py, 1.6, 1.6); }
      }
      return;
    }
    if (o.kind === 'runeswitch') {
      const on = !!o.activated;
      const spr = on ? S.obj.runeswitchOn : S.obj.runeswitchOff;
      shadow(c, sx, sy + 1, 12, 4);
      c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2);
      if (on) drawFlame(c, sx, sy - 31, G.realTime + o.x, 0.62, '#ffb04a', '#fff3c4');
      else { const pl = 0.4 + 0.3 * Math.sin(G.realTime * 2 + o.x * 0.02); c.fillStyle = 'rgba(160,140,240,' + pl + ')'; c.beginPath(); c.arc(sx, sy - 32, 2.2, 0, TAU); c.fill(); }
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

  /* ---------- 데코 랜드마크 그리기 ---------- */
  function drawDecor(c, dc, cam) {
    const sx = Math.round(dc.x - cam.x), sy = Math.round(dc.y - cam.y);
    const spr = dc.sprite; if (!spr) return;
    if (dc.type === 'floatdebris') {
      const fy = Math.sin(G.realTime * 1.3 + dc.seed * 9) * 5;
      shadow(c, sx, sy + 2, 12, 4);
      c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height - 22 + fy);
      return;
    }
    if (dc.type === 'flag') {
      const sway = Math.sin(G.realTime * 2.2 + dc.seed * 6) * 1.2;
      c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2 + sway);
      return;
    }
    c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - spr.height + 2);
    if (dc.flame) {
      if (dc.flame.kind === 'soul') drawFlame(c, sx, sy - 24, G.realTime + dc.seed * 5, 0.72, '#4fa8e8', '#c8f2ff');
      else drawFlame(c, sx, sy - 25, G.realTime + dc.seed * 4, 0.78, '#ff9a3d', dc.flame.kind === 'red' ? '#ffd0a0' : '#ffe08a');
    }
    if (dc.type === 'crystal') {
      const pl = 0.5 + 0.3 * Math.sin(G.realTime * 2 + dc.seed * 5);
      const g2 = c.createRadialGradient(sx, sy - 20, 2, sx, sy - 20, 22);
      g2.addColorStop(0, 'rgba(160,240,235,' + (0.2 * pl) + ')'); g2.addColorStop(1, 'rgba(160,240,235,0)');
      c.fillStyle = g2; c.beginPath(); c.arc(sx, sy - 20, 22, 0, TAU); c.fill();
    }
  }

  /* ---------- 루미 (잔불 정령) ---------- */
  function drawLumi(c, cam) {
    const L = G.lumi, p = G.player;
    if (!L || !L.init || !p) return;
    if (G.state !== 'playing' && G.state !== 'dead' && G.state !== 'dialog' && G.state !== 'blessing') return;
    const frames = S.obj.lumi; if (!frames) return;
    const sx = Math.round(L.x - cam.x), sy = Math.round(L.y - cam.y);
    const fi = Math.floor(G.realTime * 7) % 4;
    const spr = frames[fi];
    c.save();
    // 빛무리
    c.globalCompositeOperation = 'lighter';
    const g2 = c.createRadialGradient(sx, sy, 1, sx, sy, 24);
    g2.addColorStop(0, 'rgba(255,225,140,' + (L.target ? 0.50 : 0.34) + ')'); g2.addColorStop(0.5, 'rgba(120,230,210,0.16)'); g2.addColorStop(1, 'rgba(120,230,210,0)');
    c.fillStyle = g2; c.beginPath(); c.arc(sx, sy, 24, 0, TAU); c.fill();
    c.restore();
    c.drawImage(spr, sx - Math.floor(spr.width / 2), sy - Math.floor(spr.height / 2) + Math.sin(L.t * 2.3) * 1.5);
    // 목표가 있으면 점선 힌트 아주 은은히
    if (L.target && L.sayT <= 0) {
      const tx = L.target.x - cam.x, ty = L.target.y - cam.y;
      const d = Math.hypot(tx - sx, ty - sy);
      if (d > 24 && d < 170) {
        c.save(); c.globalAlpha = 0.18 + 0.1 * Math.sin(G.realTime * 4); c.strokeStyle = L.target.kind === 'lore' ? '#8fe6ff' : L.target.kind === 'rune' ? '#d0b0ff' : '#ffe08a';
        c.lineWidth = 1.2; c.setLineDash([2, 5]); c.lineDashOffset = -G.realTime * 16;
        c.beginPath(); c.moveTo(sx, sy); c.lineTo(tx, ty); c.stroke(); c.restore();
      }
    }
    // 말풍선 (보스 배너 중에는 숨김 · 상호작용 프롬프트가 뜨면 위로 비켜서 표시)
    const bnEl = document.getElementById('banner');
    const bannerOn = bnEl && !bnEl.classList.contains('hidden');
    if (L.sayT > 0 && L.say && !bannerOn) {
      const k = L.sayT / L.sayDur;
      const alpha = k > 0.85 ? (1 - k) / 0.15 : (k < 0.2 ? k / 0.2 : 1);
      const fs = 8.5;
      c.save(); c.font = 'bold ' + fs + 'px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      const maxW = 168; const words = L.say.split(' '); const lines = []; let cur = '';
      for (const w of words) { const test = cur ? cur + ' ' + w : w; if (c.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test; }
      if (cur) lines.push(cur);
      const lh = fs + 3.4; const tw = Math.min(maxW, Math.max(...lines.map(l => c.measureText(l).width)));
      const bw = tw + 14, bh = lines.length * lh + 9;
      let bx = sx - bw / 2, by = sy - 26 - bh - (G.nearInteract ? 30 : 0);
      bx = clamp(bx, 4, G.view.w - bw - 4); by = Math.max(4, by);
      c.globalAlpha = alpha * 0.94;
      c.fillStyle = 'rgba(18,16,30,0.92)'; c.strokeStyle = 'rgba(232,193,90,0.7)'; c.lineWidth = 1;
      roundRectPath(c, bx, by, bw, bh, 5); c.fill(); c.stroke();
      // 꼬리
      c.fillStyle = 'rgba(18,16,30,0.92)'; c.beginPath(); c.moveTo(sx - 4, by + bh - 0.5); c.lineTo(sx + 4, by + bh - 0.5); c.lineTo(clamp(sx, bx + 8, bx + bw - 8), by + bh + 6); c.closePath(); c.fill();
      c.globalAlpha = alpha; c.fillStyle = '#f6eeda'; c.textAlign = 'left'; c.textBaseline = 'middle';
      lines.forEach((ln, i) => c.fillText(ln, bx + 7, by + 6 + lh * (i + 0.5)));
      c.restore();
    }
  }
  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }

  /* ---------- 촌장 엘드린 유도 빛기둥 (첫 대화 전) ---------- */
  function drawBeacon(c, cam) {
    if (!G.area || G.area.id !== 'village') return;
    const elder = G.area.objects.find(o => o.kind === 'npc' && o.id === 'elder');
    if (!elder) return;
    if (G.flags.talked.elder) {
      // 메인 퀘스트 진행 중이면 희미한 나침반 빛만
      return;
    }
    const sx = elder.x - cam.x, sy = elder.y - cam.y;
    const t = G.realTime;
    c.save(); c.globalCompositeOperation = 'lighter';
    // 엘드린 머리 위에서만 옅게 피어오르는 빛기둥 (스프라이트가 타지 않도록 부드럽게)
    const w = 17 + Math.sin(t * 2.4) * 3;
    const g2 = c.createLinearGradient(sx - w, 0, sx + w, 0);
    g2.addColorStop(0, 'rgba(255,220,130,0)'); g2.addColorStop(0.5, 'rgba(255,225,150,' + (0.13 + 0.05 * Math.sin(t * 3)) + ')'); g2.addColorStop(1, 'rgba(255,220,130,0)');
    c.fillStyle = g2; c.fillRect(sx - w, sy - 185, w * 2, 130);
    const rg = c.createRadialGradient(sx, sy + 2, 2, sx, sy + 2, 34);
    rg.addColorStop(0, 'rgba(255,225,150,' + (0.12 + 0.05 * Math.sin(t * 3.2)) + ')'); rg.addColorStop(1, 'rgba(255,225,150,0)');
    c.fillStyle = rg; c.beginPath(); c.ellipse(sx, sy + 2, 34, 15, 0, 0, TAU); c.fill();
    // 위로 떠오르는 불씨
    for (let i = 0; i < 3; i++) { const ph = (t * 0.5 + i / 3) % 1; c.globalAlpha = (1 - ph) * 0.7; c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(sx + Math.sin(t * 2 + i * 2) * 10, sy - 58 - ph * 70, 1.4, 0, TAU); c.fill(); }
    c.restore();
  }

  /* ---------- 오프닝 훅: 성배의 잔불 유성 ---------- */
  function drawHook(c, cw, ch) {
    const H = G.hook, k = clamp(H.t / H.dur, 0, 1);
    c.save();
    const e = 1 - Math.pow(1 - k, 1.7);
    // 하늘을 가로지르는 성배의 잔불 유성 (플레이어 위를 피해 상공을 스침)
    const x0 = -cw * 0.06, y0 = ch * 0.05, x1 = cw * 0.62, y1 = ch * 0.40;
    const hx = x0 + (x1 - x0) * e, hy = y0 + (y1 - y0) * e;
    const tail = 190 * (0.5 + 0.5 * Math.min(1, k * 2.2));
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const tx = hx - Math.cos(ang) * tail, ty = hy - Math.sin(ang) * tail;
    c.globalCompositeOperation = 'lighter';
    const fade = 1 - Math.max(0, k - 0.72) / 0.28;
    c.lineCap = 'round';
    // 바깥 잔광
    const grad0 = c.createLinearGradient(tx, ty, hx, hy);
    grad0.addColorStop(0, 'rgba(255,160,70,0)'); grad0.addColorStop(0.5, 'rgba(255,170,80,' + (0.28 * fade) + ')'); grad0.addColorStop(1, 'rgba(255,210,130,' + (0.55 * fade) + ')');
    c.strokeStyle = grad0; c.lineWidth = 9; c.beginPath(); c.moveTo(tx, ty); c.lineTo(hx, hy); c.stroke();
    // 중심 섬광
    const grad = c.createLinearGradient(tx, ty, hx, hy);
    grad.addColorStop(0, 'rgba(255,200,110,0)'); grad.addColorStop(0.6, 'rgba(255,224,140,' + (0.55 * fade) + ')'); grad.addColorStop(1, 'rgba(255,250,225,' + (0.92 * fade) + ')');
    c.strokeStyle = grad; c.lineWidth = 2.6; c.beginPath(); c.moveTo(tx, ty); c.lineTo(hx, hy); c.stroke();
    const rg = c.createRadialGradient(hx, hy, 1, hx, hy, 30);
    rg.addColorStop(0, 'rgba(255,250,225,' + (0.92 * fade) + ')'); rg.addColorStop(0.28, 'rgba(255,200,100,' + (0.5 * fade) + ')'); rg.addColorStop(1, 'rgba(255,150,60,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(hx, hy, 30, 0, TAU); c.fill();
    // 흩어지는 불티 (꼬리를 따라)
    for (let i = 0; i < 14; i++) { const pk = (k * 1.5 + i * 0.071) % 1; const px = tx + (hx - tx) * pk + Math.sin(i * 7.3 + G.time * 4) * 9, py = ty + (hy - ty) * pk + Math.cos(i * 3.1 + G.time * 3) * 7 - pk * 12; c.globalAlpha = (1 - pk) * 0.7 * fade; c.fillStyle = i % 2 ? '#ffe08a' : '#fff3c4'; c.beginPath(); c.arc(px, py, 1.4, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    // 하늘이 은은히 황금빛으로 물드는 플래시
    const fl = Math.sin(Math.min(1, k * 1.2) * Math.PI) * 0.09;
    if (fl > 0) { const flg = c.createRadialGradient(cw * 0.45, ch * 0.24, 4, cw * 0.45, ch * 0.24, cw * 0.6); flg.addColorStop(0, 'rgba(255,215,130,' + fl + ')'); flg.addColorStop(1, 'rgba(255,215,130,0)'); c.fillStyle = flg; c.fillRect(0, 0, cw, ch); }
    c.restore();
  }

  /* ---------- 지역별 빛줄기·안개·열기 ---------- */
  function drawAtmosphere(c, cam, cw, ch) {
    const area = G.area, theme = area.theme, t = G.time;
    c.save();
    if (theme === 'forest') {
      // 나뭇잎 사이로 쏟아지는 빛줄기(god rays)
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const bx = ((i * 197 + 80) % (area.tw)) - cam.x + Math.sin(t * 0.4 + i) * 8;
        const bw = 26 + (i % 3) * 12;
        const a = 0.05 + 0.035 * Math.sin(t * 0.7 + i * 1.9);
        const g2 = c.createLinearGradient(bx, 0, bx - 90, ch);
        g2.addColorStop(0, 'rgba(190,255,205,' + a + ')'); g2.addColorStop(0.6, 'rgba(150,230,190,' + (a * 0.5) + ')'); g2.addColorStop(1, 'rgba(150,230,190,0)');
        c.fillStyle = g2; c.beginPath(); c.moveTo(bx - bw / 2, 0); c.lineTo(bx + bw / 2, 0); c.lineTo(bx - 70 + bw, ch); c.lineTo(bx - 70 - bw, ch); c.closePath(); c.fill();
      }
      // 흐르는 안개
      c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 4; i++) {
        const fx = ((t * (6 + i * 2) + i * 260) % (cw + 260)) - 130;
        const fy = ch * (0.42 + i * 0.14) + Math.sin(t * 0.5 + i) * 8;
        const fg = c.createRadialGradient(fx, fy, 4, fx, fy, 110); fg.addColorStop(0, 'rgba(150,220,200,0.055)'); fg.addColorStop(1, 'rgba(150,220,200,0)');
        c.fillStyle = fg; c.beginPath(); c.ellipse(fx, fy, 120, 30, 0, 0, TAU); c.fill();
      }
    } else if (theme === 'catacombs') {
      // 스테인드글라스 창에서 내려오는 색빛 기둥
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const wx = ((i * 161 + 60) % area.tw) - cam.x;
        if (wx < -60 || wx > cw + 60) continue;
        const cols = ['rgba(120,170,255,', 'rgba(200,140,255,', 'rgba(110,220,210,', 'rgba(255,190,120,'];
        const a = 0.045 + 0.03 * Math.sin(t * 0.9 + i * 1.4);
        const g2 = c.createLinearGradient(wx, 0, wx - 30, ch); g2.addColorStop(0, cols[i] + a + ')'); g2.addColorStop(1, cols[i] + '0)');
        c.fillStyle = g2; c.beginPath(); c.moveTo(wx - 16, 0); c.lineTo(wx + 16, 0); c.lineTo(wx - 12 + 30, ch); c.lineTo(wx - 44, ch); c.closePath(); c.fill();
      }
    } else if (theme === 'village') {
      // 황금 노을 안개
      c.globalCompositeOperation = 'lighter';
      const g2 = c.createLinearGradient(0, 0, 0, ch * 0.5);
      g2.addColorStop(0, 'rgba(255,180,90,' + (0.10 + 0.03 * Math.sin(t * 0.6)) + ')'); g2.addColorStop(1, 'rgba(255,180,90,0)');
      c.fillStyle = g2; c.fillRect(0, 0, cw, ch * 0.5);
      for (let i = 0; i < 3; i++) { const fx = ((t * (5 + i * 2) + i * 300) % (cw + 260)) - 130, fy = ch * (0.5 + i * 0.12); const fg = c.createRadialGradient(fx, fy, 4, fx, fy, 100); fg.addColorStop(0, 'rgba(255,210,150,0.05)'); fg.addColorStop(1, 'rgba(255,210,150,0)'); c.fillStyle = fg; c.beginPath(); c.ellipse(fx, fy, 110, 26, 0, 0, TAU); c.fill(); }
    } else if (theme === 'citadel') {
      // 열기 아지랑이 + 아래쪽 용암 반사광
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const fx = ((t * (9 + i * 3) + i * 220) % (cw + 260)) - 130, fy = ch * (0.62 + i * 0.1) + Math.sin(t * 1.3 + i) * 10; const fg = c.createRadialGradient(fx, fy, 4, fx, fy, 110); fg.addColorStop(0, 'rgba(255,110,60,0.055)'); fg.addColorStop(1, 'rgba(255,110,60,0)'); c.fillStyle = fg; c.beginPath(); c.ellipse(fx, fy, 120, 28, 0, 0, TAU); c.fill(); }
      const g2 = c.createLinearGradient(0, ch * 0.72, 0, ch); g2.addColorStop(0, 'rgba(255,90,40,0)'); g2.addColorStop(1, 'rgba(255,90,40,' + (0.07 + 0.03 * Math.sin(t * 1.8)) + ')'); c.fillStyle = g2; c.fillRect(0, ch * 0.72, cw, ch * 0.28);
    }
    c.restore();
  }

  /* ---------- 후처리: 색조 그레이딩 · 소프트 블룸 · 은은한 비네팅 ---------- */
  const GRADE = {
    village: { tint: 'rgba(255,170,90,0.085)', mul: '#ffcf9a', vig: 0.28 },
    forest: { tint: 'rgba(48,150,128,0.10)', mul: '#9fe6d2', vig: 0.36 },
    catacombs: { tint: 'rgba(56,84,150,0.10)', mul: '#9fb6e8', vig: 0.44 },
    citadel: { tint: 'rgba(190,50,60,0.085)', mul: '#ff9a8a', vig: 0.40 }
  };
  let bloomCv = null, bloomCtx = null;
  function drawPostFX(cw, ch, area, cam) {
    const g = GRADE[area.theme] || GRADE.village;
    // 블룸: 축소본을 블러해 가산합성
    if (!bloomCv) { bloomCv = document.createElement('canvas'); bloomCtx = bloomCv.getContext('2d'); }
    const bw = Math.max(60, Math.floor(cw / 4)), bh = Math.max(40, Math.floor(ch / 4));
    if (bloomCv.width !== bw || bloomCv.height !== bh) { bloomCv.width = bw; bloomCv.height = bh; }
    bloomCtx.imageSmoothingEnabled = true;
    bloomCtx.clearRect(0, 0, bw, bh);
    bloomCtx.drawImage(ctx.canvas, 0, 0, cw, ch, 0, 0, bw, bh);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'lighter';
    if ('filter' in ctx) ctx.filter = 'blur(3px)';
    ctx.globalAlpha = 0.24;
    ctx.drawImage(bloomCv, 0, 0, bw, bh, -2, -2, cw + 4, ch + 4);
    if ('filter' in ctx) ctx.filter = 'none';
    ctx.restore();
    ctx.imageSmoothingEnabled = false;
    // 색조 그레이딩 (부드러운 합성)
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = g.tint; ctx.fillRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.045 + 0.015 * Math.sin(G.time * 0.8);
    ctx.fillStyle = g.mul; ctx.fillRect(0, 0, cw, ch);
    ctx.restore();
    // 은은한 비네팅
    drawVignette(cw, ch, g.vig);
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
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = (1 - k) * 0.95;
      const r = ef.r * (0.72 + 0.28 * k);
      const a0 = ef.ang - ef.arc / 2 + ef.arc * 0.25 * k, a1 = ef.ang + ef.arc / 2 - ef.arc * 0.25 * k;
      c.strokeStyle = ef.color; c.lineWidth = ef.heavy ? 9 : 5.5; c.lineCap = 'round';
      c.beginPath(); c.ellipse(sx, sy, r, r * 0.8, 0, a0, a1); c.stroke();
      c.strokeStyle = '#ffffff'; c.lineWidth = ef.heavy ? 3 : 2; c.globalAlpha = (1 - k) * 0.9;
      c.beginPath(); c.ellipse(sx, sy, r - 3, (r - 3) * 0.8, 0, a0 + 0.08, a1 - 0.08); c.stroke();
    } else if (ef.type === 'slashTrail') {
      // 호(arc)를 그리는 반투명 검기 잔상 — 뒤늦게 번지며 사라짐
      c.globalCompositeOperation = 'lighter';
      const grow = ef.r * (0.86 + 0.26 * Math.pow(k, 0.6));
      const a0 = ef.ang - ef.arc / 2 * (0.8 - 0.25 * k), a1 = ef.ang + ef.arc / 2 * (0.8 - 0.25 * k);
      c.globalAlpha = (1 - k) * (ef.heavy ? 0.42 : 0.30);
      c.strokeStyle = ef.color; c.lineWidth = ef.heavy ? 12 : 8; c.lineCap = 'round';
      c.beginPath(); c.ellipse(sx, sy, grow, grow * 0.8, 0, a0, a1); c.stroke();
      c.globalAlpha = (1 - k) * 0.55; c.strokeStyle = '#ffffff'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(sx, sy, grow - 2, (grow - 2) * 0.8, 0, a0 + 0.1, a1 - 0.1); c.stroke();
      // 입자 잔영
      for (let i = 0; i < 4; i++) { const a = ef.ang - ef.arc / 2 + ef.arc * (i / 3); const rr = grow * (0.75 + 0.1 * ((k * 3 + i) % 1)); c.globalAlpha = (1 - k) * 0.7; c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr * 0.8, 1.6, 0, TAU); c.fill(); }
    } else if (ef.type === 'justDodge') {
      // 황금 잔상 — 좌우로 퍼지는 잔불의 겹침
      c.globalCompositeOperation = 'lighter';
      const rad = 16 + 26 * k;
      c.globalAlpha = (1 - k) * 0.75; c.strokeStyle = '#ffe08a'; c.lineWidth = 2.4;
      c.beginPath(); c.ellipse(sx, sy + 6, rad, rad * 0.5, 0, 0, TAU); c.stroke();
      c.globalAlpha = (1 - k) * 0.5; c.strokeStyle = '#8fe6da'; c.lineWidth = 1.6;
      c.beginPath(); c.ellipse(sx, sy - 6, rad * 0.7, rad * 0.62, 0, 0, TAU); c.stroke();
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k * 1.4; const rr = 10 + 30 * k; c.globalAlpha = (1 - k) * 0.85; c.fillStyle = i % 2 ? '#ffe08a' : '#fff6dc'; c.beginPath(); c.arc(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr * 0.6 - 4, 2.2 * (1 - k * 0.5), 0, TAU); c.fill(); }
    } else if (ef.type === 'chainArc') {
      // 번개 연쇄: 두 점 사이 지그재그 전호
      c.globalCompositeOperation = 'lighter';
      const x2 = ef.x2 - cam.x, y2 = ef.y2 - cam.y;
      c.globalAlpha = (1 - k) * 0.95; c.strokeStyle = '#d8ecff'; c.lineWidth = 3.2; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(sx, sy);
      const n = 5; for (let i = 1; i < n; i++) { const tt = i / n; c.lineTo(sx + (x2 - sx) * tt + rand(-6, 6), sy + (y2 - sy) * tt + rand(-6, 6)); }
      c.lineTo(x2, y2); c.stroke();
      c.strokeStyle = '#7fb8ff'; c.lineWidth = 1.6; c.globalAlpha = (1 - k) * 0.8; c.stroke();
      c.fillStyle = '#eaf4ff'; c.globalAlpha = (1 - k) * 0.9; c.beginPath(); c.arc(x2, y2, 5 * (1 - k * 0.4), 0, TAU); c.fill();
    } else if (ef.type === 'dustPuff') {
      // 구를 때 퍼지는 먼지 퍼프
      const rad = 8 + ef.r * k;
      c.globalAlpha = (1 - k) * 0.42; c.fillStyle = '#d8cdb8';
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.5; c.beginPath(); c.arc(sx + Math.cos(a) * rad * 0.7, sy + Math.sin(a) * rad * 0.35, 5 * (1 - k * 0.5), 0, TAU); c.fill(); }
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
    for (let i = 0; i < 170; i++) T.stars.push({ x: hash(i, 1, 11), y: hash(i, 2, 23) * 0.60, r: 0.6 + hash(i, 3, 31) * 1.4, tw: hash(i, 4, 7) * 6.28, sp: 0.6 + hash(i, 5, 3) * 2.2, big: hash(i, 6, 17) > 0.86 });
    T.embers = [];
    T.shooting = [];
    T.isles = [];
    T.isles.push({ x: 0.455, y: 0.20, s: 0.48, sp: 0.4, ph: 1.2 }, { x: 0.295, y: 0.33, s: 0.68, sp: 0.55, ph: 3.1 }, { x: 0.095, y: 0.40, s: 0.92, sp: 0.7, ph: 5.0 });
    // 필름 그레인 노이즈 (정적 타일)
    if (!T.grain) {
      const gc = document.createElement('canvas'); gc.width = 96; gc.height = 96;
      const gx2 = gc.getContext('2d'); const id = gx2.createImageData(96, 96);
      for (let i = 0; i < id.data.length; i += 4) { const v = 180 + Math.floor(hash(i, 3, 71) * 75); id.data[i] = v; id.data[i + 1] = v; id.data[i + 2] = v; id.data[i + 3] = 16; }
      gx2.putImageData(id, 0, 0); T.grain = gc;
    }
  }
  function updateTitle(dt) {
    const T = G.title; T.t += dt;
    if (T.embers.length < 80 && Math.random() < 0.9) {
      T.embers.push({ x: 0.19 + rand(-0.025, 0.025), y: 0.82 + rand(-0.01, 0.01), vx: rand(-0.012, 0.03), vy: rand(-0.10, -0.045), life: rand(1.8, 3.8), t: 0, size: rand(0.8, 2.2), ph: rand(0, 6.28) });
    }
    for (let i = T.embers.length - 1; i >= 0; i--) {
      const e = T.embers[i]; e.t += dt;
      e.x += (e.vx + Math.sin(T.t * 2.2 + e.ph) * 0.012) * dt; e.y += e.vy * dt; e.vy *= Math.pow(0.5, dt);
      if (e.t > e.life) T.embers.splice(i, 1);
    }
    if (Math.random() < 0.014 && T.shooting.length < 2) T.shooting.push({ x: rand(0.15, 0.85), y: rand(0.03, 0.26), vx: rand(-0.5, -0.28), vy: rand(0.16, 0.28), t: 0, life: 0.9 });
    for (let i = T.shooting.length - 1; i >= 0; i--) { const s = T.shooting[i]; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.t > s.life) T.shooting.splice(i, 1); }
  }

  /* ---------- 타이틀 키아트: 일식 · 룬 마법진 · 첨탑 성채 · 부유석 · 망토의 영웅 ---------- */
  function drawRuneGlyph(c, x, y, s, seed) {
    c.save(); c.translate(x, y); c.lineWidth = Math.max(1, s * 0.16); c.strokeStyle = 'rgba(255,224,150,0.85)';
    c.beginPath();
    const k = seed % 5;
    if (k === 0) { c.moveTo(-s * 0.5, s * 0.5); c.lineTo(0, -s * 0.6); c.lineTo(s * 0.5, s * 0.5); c.moveTo(-s * 0.25, 0); c.lineTo(s * 0.25, 0); }
    else if (k === 1) { c.moveTo(0, -s * 0.6); c.lineTo(0, s * 0.6); c.moveTo(-s * 0.45, -s * 0.1); c.lineTo(s * 0.45, -s * 0.35); }
    else if (k === 2) { c.arc(0, 0, s * 0.42, 0, Math.PI * 1.6); c.moveTo(s * 0.3, s * 0.3); c.lineTo(s * 0.55, s * 0.55); }
    else if (k === 3) { c.moveTo(-s * 0.45, -s * 0.5); c.lineTo(0, 0); c.lineTo(-s * 0.45, s * 0.5); c.moveTo(0, 0); c.lineTo(s * 0.5, 0); }
    else { c.moveTo(-s * 0.4, -s * 0.55); c.lineTo(s * 0.4, -s * 0.55); c.lineTo(-s * 0.4, s * 0.55); c.lineTo(s * 0.4, s * 0.55); }
    c.stroke(); c.restore();
  }

  function drawMagicCircle(c, mx, my, r, t) {
    c.save(); c.translate(mx, my); c.scale(1, 0.94); c.globalCompositeOperation = 'lighter';
    // 외곽 이중 링
    c.strokeStyle = 'rgba(255,206,120,0.42)'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,180,90,0.25)'; c.lineWidth = 0.8; c.beginPath(); c.arc(0, 0, r * 0.93, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,220,150,0.34)'; c.lineWidth = 0.9; c.beginPath(); c.arc(0, 0, r * 0.70, 0, TAU); c.stroke();
    // 회전하는 룬 눈금 링
    c.save(); c.rotate(t * 0.10);
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU;
      c.save(); c.rotate(a); c.translate(0, -r * 0.965);
      if (i % 2 === 0) drawRuneGlyph(c, 0, 0, r * 0.052, i); else { c.strokeStyle = 'rgba(255,220,150,0.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -r * 0.02); c.lineTo(0, r * 0.02); c.stroke(); }
      c.restore();
    }
    c.restore();
    // 역회전 내접 별(팔각) · 삼각
    c.save(); c.rotate(-t * 0.06);
    c.strokeStyle = 'rgba(255,210,130,0.36)'; c.lineWidth = 1;
    for (let k = 0; k < 2; k++) {
      c.beginPath();
      for (let i = 0; i < 4; i++) { const a = k * Math.PI / 4 + i * Math.PI / 2; const px = Math.cos(a) * r * 0.70, py = Math.sin(a) * r * 0.70; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); }
      c.closePath(); c.stroke();
    }
    // 노드 빛점
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.fillStyle = 'rgba(255,236,180,0.85)'; c.beginPath(); c.arc(Math.cos(a) * r * 0.70, Math.sin(a) * r * 0.70, 1.4 + 0.7 * Math.sin(t * 3 + i), 0, TAU); c.fill(); }
    c.restore();
    // 중심부에서 퍼지는 은은한 빛
    const g = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.05);
    g.addColorStop(0, 'rgba(255,180,90,0.16)'); g.addColorStop(0.55, 'rgba(255,150,70,0.05)'); g.addColorStop(1, 'rgba(255,150,70,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.restore();
  }

  function drawEclipse(c, mx, my, r, t) {
    c.save();
    // 코로나 광휘
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(mx, my, r * 0.9, mx, my, r * 3.6);
    halo.addColorStop(0, 'rgba(255,200,110,0.55)'); halo.addColorStop(0.25, 'rgba(255,140,70,0.26)'); halo.addColorStop(0.6, 'rgba(190,60,80,0.10)'); halo.addColorStop(1, 'rgba(120,30,90,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(mx, my, r * 3.6, 0, TAU); c.fill();
    // 회전하는 코로나 광선
    c.save(); c.translate(mx, my); c.rotate(t * 0.04);
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * TAU, len = r * (1.35 + 0.5 * Math.abs(Math.sin(t * 0.7 + i * 1.9)) + (i % 3 === 0 ? 0.45 : 0));
      const g = c.createLinearGradient(Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * len, Math.sin(a) * len);
      g.addColorStop(0, 'rgba(255,210,130,0.36)'); g.addColorStop(1, 'rgba(255,150,80,0)');
      c.strokeStyle = g; c.lineWidth = i % 4 === 0 ? 3 : 1.6;
      c.beginPath(); c.moveTo(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02); c.lineTo(Math.cos(a) * len, Math.sin(a) * len); c.stroke();
    }
    c.restore();
    // 달 원반 (다크 문 + 금빛 테두리)
    const disc = c.createRadialGradient(mx - r * 0.18, my - r * 0.18, r * 0.1, mx, my, r);
    disc.addColorStop(0, '#1c0e22'); disc.addColorStop(0.72, '#120818'); disc.addColorStop(0.93, '#3a1618'); disc.addColorStop(1, '#e8963e');
    c.fillStyle = disc; c.beginPath(); c.arc(mx, my, r, 0, TAU); c.fill();
    // 황금 림
    c.strokeStyle = 'rgba(255,226,150,0.95)'; c.lineWidth = Math.max(1.6, r * 0.07); c.beginPath(); c.arc(mx, my, r, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(255,150,70,0.5)'; c.lineWidth = Math.max(2.6, r * 0.14); c.beginPath(); c.arc(mx, my, r * 1.02, 0, TAU); c.stroke();
    // 표면의 잔불 균열
    c.save(); c.beginPath(); c.arc(mx, my, r * 0.96, 0, TAU); c.clip();
    c.strokeStyle = 'rgba(255,120,60,' + (0.35 + 0.2 * Math.sin(t * 1.8)) + ')'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(mx - r * 0.55, my + r * 0.1); c.lineTo(mx - r * 0.2, my - r * 0.12); c.lineTo(mx - r * 0.05, my + r * 0.16); c.lineTo(mx + r * 0.3, my - r * 0.02); c.lineTo(mx + r * 0.5, my + r * 0.28); c.stroke();
    c.restore();
    c.restore();
  }

  function drawFloatingIsle(c, cx, cy, s, t, ph) {
    const y = cy + Math.sin(t * 0.5 + ph) * 3;
    c.save(); c.translate(cx, y); c.scale(s, s); c.globalAlpha = 0.95;
    // 하부 암반 (층층이 쪼개진 절벽)
    c.fillStyle = '#1e1840';
    c.beginPath(); c.moveTo(-40, 0); c.lineTo(40, 0); c.lineTo(31, 8); c.lineTo(21, 10); c.lineTo(14, 23); c.lineTo(6, 20); c.lineTo(1, 42); c.lineTo(-5, 25); c.lineTo(-14, 29); c.lineTo(-20, 15); c.lineTo(-31, 12); c.closePath(); c.fill();
    c.fillStyle = '#2c2458';
    c.beginPath(); c.moveTo(-40, 0); c.lineTo(-10, 0); c.lineTo(-14, 29); c.lineTo(-20, 15); c.lineTo(-31, 12); c.closePath(); c.fill();
    // 암반 갈라진 면
    c.strokeStyle = 'rgba(12,8,30,0.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-4, 2); c.lineTo(-8, 16); c.lineTo(-4, 30); c.stroke();
    c.beginPath(); c.moveTo(12, 2); c.lineTo(9, 12); c.stroke();
    // 일식빛 림라이트
    c.strokeStyle = 'rgba(255,190,120,0.4)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-40, 0); c.lineTo(-31, 12); c.lineTo(-20, 15); c.stroke();
    // 상판 잔디
    c.fillStyle = '#27435e'; c.beginPath(); c.ellipse(0, 0, 41, 6.4, 0, 0, TAU); c.fill();
    c.fillStyle = '#3a6b84'; c.beginPath(); c.ellipse(-2, -1.4, 36, 4.2, 0, 0, TAU); c.fill();
    // 소나무 군락
    c.fillStyle = '#141030';
    [[-26, 15], [-17, 11], [22, 13]].forEach(([tx, th]) => { c.fillRect(tx - 1, -th, 2, th); c.beginPath(); c.moveTo(tx - th * 0.42, -th * 0.35); c.lineTo(tx, -th * 1.5); c.lineTo(tx + th * 0.42, -th * 0.35); c.closePath(); c.fill(); });
    // 작은 첨탑 (빛나는 창)
    c.fillStyle = '#181230'; c.fillRect(-5, -34, 10, 34); c.beginPath(); c.moveTo(-8, -34); c.lineTo(0, -52); c.lineTo(8, -34); c.closePath(); c.fill();
    c.fillStyle = '#c9a45e'; c.fillRect(-7, -34, 1.4, 34);
    c.fillRect(0.2, -49, 1.4, 49);
    c.fillStyle = 'rgba(255,180,95,' + (0.55 + 0.35 * Math.sin(t * 2 + ph)) + ')'; c.fillRect(-1.8, -26, 3.6, 5.4);
    // 아래로 떨어지는 빛의 폭포
    const wg = c.createLinearGradient(0, 12, 0, 66); wg.addColorStop(0, 'rgba(150,215,255,0.34)'); wg.addColorStop(0.5, 'rgba(150,215,255,0.14)'); wg.addColorStop(1, 'rgba(150,215,255,0)');
    c.fillStyle = wg; c.beginPath(); c.moveTo(-2, 10); c.lineTo(2, 10); c.lineTo(6, 64); c.lineTo(-6, 64); c.closePath(); c.fill();
    c.restore();
  }

  function drawCitadel(c, cx, baseY, t, narrow) {
    const sc = narrow ? 0.62 : 1;
    c.save(); c.translate(cx, baseY); c.scale(sc, sc);
    // 암반 절벽
    c.fillStyle = '#0e0a22';
    c.beginPath(); c.moveTo(-120, 140); c.lineTo(-100, 40); c.lineTo(-70, 20); c.lineTo(-46, 4); c.lineTo(60, 4); c.lineTo(86, 18); c.lineTo(112, 46); c.lineTo(130, 140); c.closePath(); c.fill();
    // 절벽 림라이트 (일식 쪽 = 왼쪽)
    c.strokeStyle = 'rgba(255,160,100,0.22)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-100, 40); c.lineTo(-70, 20); c.lineTo(-46, 4); c.stroke();
    // 용암 맥
    c.strokeStyle = 'rgba(255,110,50,' + (0.5 + 0.25 * Math.sin(t * 1.7)) + ')'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-60, 90); c.lineTo(-40, 70); c.lineTo(-46, 52); c.lineTo(-22, 40); c.stroke();
    c.beginPath(); c.moveTo(40, 100); c.lineTo(30, 78); c.lineTo(52, 60); c.stroke();
    // 성채 실루엣 (다층 첨탑)
    const body = '#150f2c', bodyL = '#221840', rim = 'rgba(255,170,110,0.5)';
    const towers = [
      [-64, 60, 20], [-42, 104, 24], [-12, 150, 30], [26, 112, 24], [54, 76, 20], [76, 48, 16]
    ];
    towers.forEach(([ox, hgt, wd], i) => {
      // 탑 몸통
      c.fillStyle = body; c.fillRect(ox, -hgt + 4, wd, hgt + 8);
      // 왼쪽 림라이트
      c.fillStyle = bodyL; c.fillRect(ox, -hgt + 4, 3, hgt + 8);
      // 첨탑 지붕 (뾰족한 고딕)
      c.fillStyle = body;
      c.beginPath(); c.moveTo(ox - 4, -hgt + 4); c.lineTo(ox + wd / 2, -hgt - wd * 1.35); c.lineTo(ox + wd + 4, -hgt + 4); c.closePath(); c.fill();
      c.strokeStyle = rim; c.lineWidth = 1.2; c.beginPath(); c.moveTo(ox - 4, -hgt + 4); c.lineTo(ox + wd / 2, -hgt - wd * 1.35); c.stroke();
      // 첨탑 장식 핀
      c.fillStyle = '#1c1438'; c.fillRect(ox + wd / 2 - 1, -hgt - wd * 1.35 - 9, 2, 10);
      // 깃발 펄럭임
      const fl = Math.sin(t * 4 + i * 1.4) * 3;
      c.fillStyle = i % 2 ? 'rgba(150,30,44,0.9)' : 'rgba(40,60,130,0.85)';
      c.beginPath(); c.moveTo(ox + wd / 2 + 1, -hgt - wd * 1.35 - 8); c.quadraticCurveTo(ox + wd / 2 + 10, -hgt - wd * 1.35 - 9 + fl, ox + wd / 2 + 18, -hgt - wd * 1.35 - 5 + fl * 1.4); c.lineTo(ox + wd / 2 + 17, -hgt - wd * 1.35 + 3 + fl * 1.4); c.quadraticCurveTo(ox + wd / 2 + 9, -hgt - wd * 1.35 + 1 + fl, ox + wd / 2 + 1, -hgt - wd * 1.35 - 1); c.closePath(); c.fill();
      // 아치 창문 불빛
      for (let wy = 0; wy < Math.floor(hgt / 15); wy++) for (let wx2 = 0; wx2 < 2; wx2++) {
        const fl2 = 0.45 + 0.4 * Math.sin(t * (1.6 + i * 0.3) + wy * 1.7 + wx2 * 1.1);
        if (fl2 > 0.42) {
          const lx = ox + 5 + wx2 * (wd - 13), ly = -hgt + 12 + wy * 15;
          c.fillStyle = 'rgba(255,160,80,' + (0.35 + 0.5 * fl2) + ')'; c.beginPath(); c.moveTo(lx, ly + 7); c.lineTo(lx, ly + 2); c.quadraticCurveTo(lx + 2.5, ly - 1, lx + 5, ly + 2); c.lineTo(lx + 5, ly + 7); c.closePath(); c.fill();
        }
      }
    });
    // 성벽 + 아치 다리
    c.fillStyle = body; c.fillRect(-82, -22, 176, 26);
    c.fillStyle = bodyL; c.fillRect(-82, -22, 176, 2.4);
    for (let i = 0; i < 12; i++) { c.fillStyle = body; c.fillRect(-82 + i * 15, -28, 8, 7); }
    // 대문 아치 (붉은 빛)
    c.fillStyle = '#080512'; c.beginPath(); c.moveTo(-8, 4); c.lineTo(-8, -12); c.quadraticCurveTo(4, -22, 16, -12); c.lineTo(16, 4); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,110,50,' + (0.5 + 0.25 * Math.sin(t * 2.4)) + ')'; c.beginPath(); c.moveTo(-4, 4); c.lineTo(-4, -10); c.quadraticCurveTo(4, -17, 12, -10); c.lineTo(12, 4); c.closePath(); c.fill();
    // 성채 뒤 잔불 연기/불빛
    c.globalCompositeOperation = 'lighter';
    const lg = c.createRadialGradient(6, -30, 4, 6, -30, 130); lg.addColorStop(0, 'rgba(255,110,50,0.30)'); lg.addColorStop(0.5, 'rgba(220,60,60,0.10)'); lg.addColorStop(1, 'rgba(120,30,90,0)');
    c.fillStyle = lg; c.fillRect(-120, -160, 260, 220);
    c.restore();
  }

  function drawHeroAndFire(c, fx, fy, t, narrow, Wv) {
    // 모닥불 불빛
    c.save(); c.globalCompositeOperation = 'lighter';
    const warm = c.createRadialGradient(fx, fy - 8, 3, fx, fy - 8, 150);
    warm.addColorStop(0, 'rgba(255,170,80,0.5)'); warm.addColorStop(0.4, 'rgba(255,120,50,0.18)'); warm.addColorStop(1, 'rgba(255,120,50,0)');
    c.fillStyle = warm; c.fillRect(fx - 160, fy - 160, 320, 220);
    c.restore();
    c.fillStyle = 'rgba(255,150,70,0.18)'; c.beginPath(); c.ellipse(fx + 10, fy + 8, 74, 15, 0, 0, TAU); c.fill();
    // 통나무
    c.fillStyle = '#2a1a12'; c.fillRect(fx - 18, fy - 3, 34, 6); c.fillStyle = '#42291a'; c.fillRect(fx - 14, fy - 7, 26, 5);
    // 돌 테두리
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI + 0.2; c.fillStyle = i % 2 ? '#3a2c34' : '#2c2230'; c.beginPath(); c.ellipse(fx + Math.cos(a) * 23, fy + 5 + Math.sin(a) * 4, 4.4, 2.8, 0, 0, TAU); c.fill(); }
    // ---------- 영웅 실루엣 (망토 찰랑임) ----------
    const hx = fx + 44, hy = fy + 6, s = (narrow ? 0.86 : 1.0) * 1.05;
    const sw = Math.sin(t * 2.0) * 2.8 + Math.sin(t * 3.3 + 1) * 1.2;
    c.save(); c.translate(hx, hy); c.scale(s, s);
    const sil = '#0b0916', sil2 = '#17112a';
    // 뒤 망토 (바람에 길게 펄럭이는 자락)
    c.fillStyle = '#1a1024';
    c.beginPath(); c.moveTo(-2, -66); c.bezierCurveTo(14 + sw * 0.5, -62, 28 + sw, -46, 36 + sw * 1.6, -18);
    c.bezierCurveTo(40 + sw * 1.9, -6, 42 + sw * 2.2, 0, 45 + sw * 2.4, 6);
    c.bezierCurveTo(34 + sw * 1.6, 4, 26 + sw, 1, 20 + sw * 0.5, -2);
    c.bezierCurveTo(14, -6, 8, -8, 2, -8); c.closePath(); c.fill();
    // 망토 안쪽 결 (보랏빛 · 잔불 하이라이트)
    c.strokeStyle = 'rgba(120,70,120,0.5)'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(4, -54); c.bezierCurveTo(18 + sw * 0.7, -40, 30 + sw * 1.2, -18, 38 + sw * 1.8, 4); c.stroke();
    c.strokeStyle = 'rgba(255,150,80,0.38)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(2, -60); c.bezierCurveTo(16 + sw * 0.5, -52, 27 + sw, -34, 36 + sw * 1.6, -10); c.stroke();
    // 다리
    c.fillStyle = sil; c.beginPath(); c.moveTo(-12, -28); c.lineTo(-3, -28); c.lineTo(-5, 0); c.lineTo(-15, 0); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(1, -28); c.lineTo(10, -28); c.lineTo(8, 0); c.lineTo(-1, 0); c.closePath(); c.fill();
    // 부츠
    c.fillStyle = sil2; c.beginPath(); c.moveTo(-16, -7); c.lineTo(-4, -7); c.lineTo(-3, 0); c.lineTo(-17, 0); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(0, -7); c.lineTo(11, -7); c.lineTo(11, 0); c.lineTo(-1, 0); c.closePath(); c.fill();
    // 몸통 갑옷 · 허리띠
    c.fillStyle = sil; c.beginPath(); c.moveTo(-13, -30); c.lineTo(12, -30); c.lineTo(14, -62); c.lineTo(-14, -62); c.closePath(); c.fill();
    c.fillStyle = '#1f1633'; c.fillRect(-13, -34, 25, 5);
    c.fillStyle = '#d9b45e'; c.fillRect(-2, -35, 5, 6);
    // 가슴 문장 (은은한 금빛)
    c.fillStyle = 'rgba(255,205,120,0.55)'; c.beginPath(); c.moveTo(0, -57); c.lineTo(3.2, -51); c.lineTo(0, -45); c.lineTo(-3.2, -51); c.closePath(); c.fill();
    // 어깨갑옷
    c.fillStyle = sil2; c.beginPath(); c.ellipse(-13, -61, 8, 6, -0.35, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(13, -61, 7.5, 5.6, 0.35, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,150,80,0.7)'; c.lineWidth = 1.4; c.beginPath(); c.ellipse(-13, -61, 8, 6, -0.35, Math.PI * 0.7, Math.PI * 1.6); c.stroke();
    // 목 · 두건 머리
    c.fillStyle = sil; c.fillRect(-7, -69, 14, 8);
    c.beginPath(); c.arc(0, -74, 8.6, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-8.5, -74); c.quadraticCurveTo(-12, -86, -1, -91); c.quadraticCurveTo(9, -86, 8.5, -74); c.quadraticCurveTo(0, -80, -8.5, -74); c.closePath(); c.fill();
    // 투구 깃털(붉은 술) — 바람에 날림
    c.fillStyle = '#8a1f2e'; c.beginPath(); c.moveTo(-1, -84); c.quadraticCurveTo(10 + sw * 0.5, -98, 24 + sw, -86);
    c.quadraticCurveTo(16 + sw * 0.6, -88, 8, -81); c.quadraticCurveTo(3, -80, -1, -84); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,120,90,0.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -85); c.quadraticCurveTo(11 + sw * 0.5, -94, 21 + sw, -87); c.stroke();
    // 대검 (땅에 꽂고 손잡이를 가슴 높이에 얹은 자세)
    c.save(); c.translate(24, -50); c.rotate(0.05);
    c.fillStyle = '#231a36'; c.fillRect(-2.6, -8, 5.2, 62);
    c.fillStyle = '#3c2e5c'; c.fillRect(-2.6, -8, 1.8, 62);
    c.fillStyle = '#e8c878'; c.fillRect(-2.6, -8, 1, 62);
    c.fillStyle = '#c9933a'; c.fillRect(-10, -11, 20, 4);
    c.fillStyle = '#2c1e18'; c.fillRect(-2.2, -22, 4.4, 11);
    c.fillStyle = '#e8b455'; c.beginPath(); c.arc(0, -25, 3.4, 0, TAU); c.fill();
    c.restore();
    // 팔 (검 손잡이로 뻗은 자세)
    c.fillStyle = sil; c.beginPath(); c.moveTo(7, -56); c.lineTo(20, -62); c.lineTo(23, -57); c.lineTo(10, -50); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-8, -57); c.lineTo(13, -72); c.lineTo(18, -67); c.lineTo(-3, -48); c.closePath(); c.fill();
    // 왼쪽 모닥불 림라이트 · 오른쪽 일식 림라이트
    c.strokeStyle = 'rgba(255,150,70,0.8)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-14, -61); c.lineTo(-13, -30); c.lineTo(-15, -4); c.stroke();
    c.beginPath(); c.moveTo(-8.5, -73); c.arc(0, -74, 8.6, Math.PI * 0.82, Math.PI * 1.5); c.stroke();
    c.strokeStyle = 'rgba(255,205,140,0.55)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(14, -62); c.lineTo(12, -32); c.stroke();
    c.restore();
    c.restore();
    // 모닥불 불꽃
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const w = (17 - i * 3.4), h = (28 - i * 5.4) + Math.sin(t * 9 + i * 1.3) * 4.4;
      const ox = Math.sin(t * 6.5 + i * 2) * 2.2;
      c.fillStyle = i === 0 ? '#ff6a2a' : i === 1 ? '#ff9a3d' : i === 2 ? '#ffd05a' : '#fff3c4';
      c.globalAlpha = 0.9;
      c.beginPath(); c.moveTo(fx + ox - w / 2, fy - 2); c.quadraticCurveTo(fx + ox - w / 2, fy - h * 0.6, fx + ox, fy - h); c.quadraticCurveTo(fx + ox + w / 2, fy - h * 0.6, fx + ox + w / 2, fy - 2); c.closePath(); c.fill();
    }
    // 불티
    for (const e of G.title.embers) {
      const k = e.t / e.life;
      c.globalAlpha = (1 - k) * 0.9; c.fillStyle = k < 0.4 ? '#ffe08a' : '#ff8a3d';
      const sx = e.x * Wv, sy = e.y * 360 - k * 34;
      c.fillRect(sx, sy, e.size, e.size);
    }
    c.restore(); c.globalAlpha = 1;
  }

  function drawTitleScene() {
    const v = G.view, cw = v.w, ch = v.h;
    ctx.imageSmoothingEnabled = false;
    const scale = ch / 360;
    const Wv = cw / scale;
    ctx.save(); ctx.scale(scale, scale);
    const T = G.title, t = T.t;
    const narrow = Wv < 300;

    // ---------- 하늘 그라디언트 (밤 → 자줏빛 → 잔불의 지평선) ----------
    const sky = ctx.createLinearGradient(0, 0, 0, 280);
    sky.addColorStop(0, '#050714'); sky.addColorStop(0.28, '#0d1030'); sky.addColorStop(0.52, '#1d163e'); sky.addColorStop(0.72, '#3a1c3e'); sky.addColorStop(0.88, '#6e2c30'); sky.addColorStop(1, '#a8482a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, Wv, 360);

    // ---------- 별 ----------
    for (const s of T.stars) {
      const sx = s.x * Wv, sy = s.y * 230;
      const a = (0.35 + 0.6 * Math.abs(Math.sin(t * s.sp + s.tw))) * (1 - sy / 260);
      ctx.fillStyle = 'rgba(255,244,222,' + Math.max(0.08, a).toFixed(2) + ')';
      const sz = s.big ? 1.6 : 1;
      ctx.fillRect(Math.round(sx), Math.round(sy), sz, sz);
      if (s.big) { ctx.fillStyle = 'rgba(200,220,255,' + (a * 0.35).toFixed(2) + ')'; ctx.fillRect(Math.round(sx) - 2, Math.round(sy), 5, 1); ctx.fillRect(Math.round(sx), Math.round(sy) - 2, 1, 5); }
    }
    // 별똥별
    for (const s of T.shooting) {
      const sx = s.x * Wv, sy = s.y * 230, k = s.t / s.life;
      const g = ctx.createLinearGradient(sx, sy, sx - s.vx * 46, sy - s.vy * 46);
      g.addColorStop(0, 'rgba(255,250,230,' + (1 - k) + ')'); g.addColorStop(1, 'rgba(255,250,230,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - s.vx * 46, sy - s.vy * 46); ctx.stroke();
    }

    // ---------- 붉은/황금 일식 + 룬 마법진 ----------
    const mx = Wv * (narrow ? 0.845 : 0.82), my = narrow ? 30 : 74, mr = narrow ? 8 : 21;
    drawMagicCircle(ctx, mx, my, mr * (narrow ? 2.5 : 2.3), t);
    drawEclipse(ctx, mx, my, mr, t);

    // ---------- 원경 구름/안개 띠 ----------
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 170 + t * (3 + i * 1.5)) % (Wv + 300)) - 150, cy = 96 + i * 16;
      const cg = ctx.createRadialGradient(cx, cy, 6, cx, cy, 90);
      cg.addColorStop(0, 'rgba(44,26,74,' + (0.32 - i * 0.03) + ')'); cg.addColorStop(1, 'rgba(44,26,74,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(cx, cy, 96, 10, 0, 0, TAU); ctx.fill();
    }

    // ---------- 부유석 섬 (원경) ----------
    for (const I of T.isles) drawFloatingIsle(ctx, I.x * Wv + Math.sin(t * 0.2 + I.ph) * 4, 150 + I.y * 120, I.s * (narrow ? 0.5 : 1), t, I.ph);

    // ---------- 겹겹의 산맥 (대기 원근) ----------
    const layers = [
      { y: 246, amp: 20, f: 0.018, col: '#2a1c48', seed: 0.5 },
      { y: 262, amp: 16, f: 0.026, col: '#1e1438', seed: 1.7 },
      { y: 280, amp: 12, f: 0.035, col: '#140e2a', seed: 3.1 }
    ];
    layers.forEach((L, li) => {
      ctx.fillStyle = L.col; ctx.beginPath(); ctx.moveTo(0, 360);
      for (let x = 0; x <= Wv + 8; x += 8) {
        const y = L.y - Math.abs(Math.sin(x * L.f + L.seed)) * L.amp - Math.sin(x * L.f * 2.3 + L.seed * 2) * L.amp * 0.4;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(Wv, 360); ctx.closePath(); ctx.fill();
      // 안개 띠 (산 사이)
      const mg = ctx.createLinearGradient(0, L.y - 6, 0, L.y + 26);
      mg.addColorStop(0, 'rgba(120,90,160,0)'); mg.addColorStop(0.5, 'rgba(120,90,160,' + (0.16 - li * 0.04) + ')'); mg.addColorStop(1, 'rgba(120,90,160,0)');
      ctx.fillStyle = mg; ctx.fillRect(0, L.y - 6, Wv, 32);
    });

    // ---------- 첨탑 고딕 성채 ----------
    drawCitadel(ctx, Wv * (narrow ? 0.80 : 0.865), narrow ? 276 : 268, t, narrow);

    // ---------- 중경 숲 실루엣 ----------
    ctx.fillStyle = '#100b24';
    ctx.beginPath(); ctx.moveTo(0, 360); ctx.lineTo(0, 290);
    for (let x = 0; x <= Wv; x += 12) ctx.lineTo(x, 286 + Math.sin(x * 0.03) * 7 + Math.sin(x * 0.011) * 9);
    ctx.lineTo(Wv, 360); ctx.fill();
    for (let i = 0; i < 18; i++) {
      const tx = (i * 53 + 14) % Wv, base = 290 + Math.sin(tx * 0.03) * 7;
      if (tx > Wv * 0.70 && tx < Wv * 0.97) continue;
      const th = 24 + (i % 3) * 9;
      ctx.fillStyle = '#0c081e';
      ctx.fillRect(tx - 2, base - th * 0.4, 4, th * 0.5);
      ctx.beginPath(); ctx.moveTo(tx - th * 0.34, base - th * 0.34); ctx.lineTo(tx, base - th * 1.25); ctx.lineTo(tx + th * 0.34, base - th * 0.34); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(tx - th * 0.42, base - th * 0.08); ctx.lineTo(tx, base - th * 0.95); ctx.lineTo(tx + th * 0.42, base - th * 0.08); ctx.closePath(); ctx.fill();
    }

    // ---------- 전경 절벽 ----------
    const gg = ctx.createLinearGradient(0, 286, 0, 360); gg.addColorStop(0, '#0c0a1e'); gg.addColorStop(1, '#05040d');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(0, 360); ctx.lineTo(0, 298);
    for (let x = 0; x <= Wv; x += 18) ctx.lineTo(x, 294 + Math.sin(x * 0.025 + 1) * 6 + (x < Wv * 0.34 ? -6 : 0));
    ctx.lineTo(Wv, 360); ctx.closePath(); ctx.fill();
    // 절벽 윗면의 풀결 하이라이트
    ctx.strokeStyle = 'rgba(80,70,130,0.35)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let x = 0; x <= Wv * 0.4; x += 14) { const y = 293 + Math.sin(x * 0.025 + 1) * 6 - 6; if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();

    // ---------- 영웅과 모닥불 ----------
    drawHeroAndFire(ctx, Wv * 0.185, 300, t, narrow, Wv);

    // ---------- 하늘 위로 솟는 황금 잔불 · 부유 먼지 ----------
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const ex = ((i * 97 + t * (7 + i % 4)) % (Wv + 40)) - 20, prog = ((t * (10 + (i % 5) * 4) + i * 37) % 300) / 300;
      const ey = 330 - prog * 300;
      ctx.globalAlpha = (0.3 + 0.3 * Math.sin(t * 3 + i)) * (1 - prog * 0.5); ctx.fillStyle = i % 3 ? '#ffb04a' : '#ffe6a0';
      ctx.beginPath(); ctx.arc(ex, ey, 1.2 + (i % 3) * 0.5, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // ---------- 아래쪽 은은한 안개 ----------
    for (let i = 0; i < 3; i++) {
      const fx = ((t * (6 + i * 3) + i * 230) % (Wv + 300)) - 150;
      const fg = ctx.createRadialGradient(fx, 322 + i * 8, 4, fx, 322 + i * 8, 130);
      fg.addColorStop(0, 'rgba(60,40,90,0.22)'); fg.addColorStop(1, 'rgba(60,40,90,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(fx, 322 + i * 8, 140, 20, 0, 0, TAU); ctx.fill();
    }

    // ---------- 비네팅 + 필름 그레인 ----------
    const vg = ctx.createRadialGradient(Wv / 2, 176, 120, Wv / 2, 180, Math.max(Wv, 360) * 0.66);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.72, 'rgba(3,2,10,0.30)'); vg.addColorStop(1, 'rgba(2,1,8,0.78)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, Wv, 360);
    if (T.grain) {
      ctx.save(); ctx.globalAlpha = 0.5;
      const pat = ctx.createPattern(T.grain, 'repeat');
      ctx.fillStyle = pat; ctx.fillRect(0, 0, Wv, 360);
      ctx.restore();
    }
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
    grantBlessing(id, lv) { if (!RPG.BLESSING_BY_ID[id]) return false; G.flags.blessings[id] = Math.min(RPG.BLESSING_BY_ID[id].maxLv, lv || ((G.flags.blessings[id] || 0) + 1)); return true; },
    forceLevelUp() { addXP(E.xpNeeded(G.player.level)); },
    queueBlessing(reason) { queueBlessing(reason || 'levelup'); },
    spawnProjectileToPlayer(kind, speed) {
      const p = G.player, a = rand(0, TAU), sp = speed || 60;
      return spawnProjectile({ x: p.x + Math.cos(a) * 46, y: p.y - 10 + Math.sin(a) * 46, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, r: 8, dmg: 8, team: 'enemy', kind: kind || 'orb_dark', ang: a + Math.PI, life: 1.6, knock: 60 });
    },
    resetCooldowns() { G.player.rollCd = 0; G.player.justDodgeCd = 0; G.player.iframT = 0; G.player.iframeT = 0; G.player.rollT = 0; G.player.stam = 100; },
    setCombo(n) { G.combo.count = n; G.combo.t = 2.4; G.combo.best = Math.max(G.combo.best || 0, n); G.stats.maxCombo = Math.max(G.stats.maxCombo || 0, n); },
    lumiSay(text, dur) { lumiSay(text, dur); },
    toScene(cls, areaId, tx, ty) { /* for screenshots */ }
  };

  window.addEventListener('DOMContentLoaded', () => { RPG.boot.queue.push(E.boot); });
})();
