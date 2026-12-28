/* =====================================================================
 * 에테리아 연대기: 잔불의 성배 — ui.js
 * 타이틀 · 클래스 선택 · HUD · 대화 · 상점 · 인벤토리 · 미니맵/지도 · 모바일 패드
 * ===================================================================== */
(function () {
  const RPG = window.RPG;
  RPG.boot = RPG.boot || { queue: [] };
  const UI = {};
  RPG.UI = UI;
  const $ = (id) => document.getElementById(id);
  const S = RPG.Sprites;
  let E = null, G = null;

  let dialogState = { full: '', shown: 0, speed: 80, typing: false };
  const els = {};
  let bannerT = null;
  let shopMsgT = null;
  let minimapBase = null, minimapBaseArea = null;
  let lastTrackerSig = '';
  let lastInvSig = '';
  let minimapT = 0;
  let mapBaseCache = {};
  let autoAttack = false;
  let touchMode = false;

  /* =====================================================================
   * 초기화
   * ===================================================================== */
  UI.init = function () {
    E = RPG.Engine; G = RPG.Game;
    touchMode = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 0 && 'ontouchstart' in window);
    if (touchMode) document.body.classList.add('touch');

    // 타이틀
    $('btn-new').addEventListener('click', () => E.newGame());
    $('btn-continue').addEventListener('click', () => E.continueGame());
    // 클래스 선택
    $('btn-class-back').addEventListener('click', () => E.showTitle());
    buildClassCards();
    // 프롤로그
    $('btn-intro-start').addEventListener('click', () => E.beginAdventure());
    // HUD 버튼
    $('btn-map').addEventListener('click', () => { if (G.state === 'playing') E.openMap(); });
    $('btn-journal').addEventListener('click', () => { if (G.state === 'playing') E.openJournal(); });
    $('btn-sound').addEventListener('click', () => E.toggleMute());
    // 인벤토리 탭 (장비 / 모험 수첩)
    document.querySelectorAll('#inv-tabs .inv-tab').forEach(b => b.addEventListener('click', () => switchInvTab(b.getAttribute('data-tab'))));
    // 축복 카드 선택
    $('blessing-cards').addEventListener('click', (ev) => {
      const card = ev.target.closest('.bless-card');
      if (card && !card.disabled) E.chooseBlessing(parseInt(card.getAttribute('data-idx'), 10));
    });
    $('btn-menu').addEventListener('click', () => { if (G.state === 'playing') E.openPause(); else if (['shop', 'inventory', 'map', 'pause'].includes(G.state)) E.closeOverlay(); });
    // 스킬바 클릭
    $('slot-k').addEventListener('click', () => { if (G.state === 'playing') G.input.kQueued = true; });
    $('slot-l').addEventListener('click', () => { if (G.state === 'playing') G.input.lQueued = true; });
    $('slot-p1').addEventListener('click', () => { if (G.state === 'playing') E.usePotion('hp'); });
    $('slot-p2').addEventListener('click', () => { if (G.state === 'playing') E.usePotion('mp'); });
    $('slot-dodge').addEventListener('click', () => { if (G.state === 'playing') G.input.dodgeQueued = true; });
    // 오버레이 닫기
    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => E.closeOverlay()));
    $('pause-resume').addEventListener('click', () => E.closeOverlay());
    $('pause-save').addEventListener('click', () => { E.saveGame(false); });
    $('pause-title').addEventListener('click', () => { E.saveGame(true); E.toTitle(); });
    $('inv-close').addEventListener('click', () => E.closeOverlay());
    $('inv-save').addEventListener('click', () => { E.saveGame(false); });
    $('btn-respawn').addEventListener('click', () => E.respawnPlayer());
    $('btn-death-title').addEventListener('click', () => E.toTitle());
    $('btn-continue-explore').addEventListener('click', () => E.continueExploring());
    $('btn-victory-title').addEventListener('click', () => E.toTitle());
    // 상점 / 인벤토리 위임 클릭
    $('shop-list').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-buy]');
      if (b && !b.disabled) E.buyItem(b.getAttribute('data-buy'));
    });
    $('inv-items').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-equip]');
      if (b && !b.disabled) E.equipItem(b.getAttribute('data-equip'));
    });
    $('inv-potions').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-use]');
      if (b && !b.disabled) { E.usePotion(b.getAttribute('data-use')); renderInventory(); }
    });
    // 대화창 클릭 → 타이핑 스킵
    $('dialog-text').addEventListener('click', () => { if (dialogState.typing) { dialogState.shown = dialogState.full.length; dialogState.typing = false; } });
    // 모바일 컨트롤
    bindMobileControls();
    UI.setMuted(false);
  };

  /* =====================================================================
   * 상태 전환
   * ===================================================================== */
  const HUD_STATES = ['playing', 'dialog', 'shop', 'inventory', 'map', 'pause', 'dead', 'blessing'];
  UI.onStateChange = function (state) {
    $('hud').classList.toggle('hidden', !HUD_STATES.includes(state));
    $('title-screen').classList.toggle('hidden', state !== 'title');
    $('class-screen').classList.toggle('hidden', state !== 'classSelect');
    $('intro-screen').classList.toggle('hidden', state !== 'intro');
    $('dialog-layer').classList.toggle('hidden', state !== 'dialog');
    $('shop-layer').classList.toggle('hidden', state !== 'shop');
    $('inventory-layer').classList.toggle('hidden', state !== 'inventory');
    $('map-layer').classList.toggle('hidden', state !== 'map');
    $('pause-layer').classList.toggle('hidden', state !== 'pause');
    $('death-layer').classList.toggle('hidden', state !== 'dead');
    $('victory-layer').classList.toggle('hidden', state !== 'victory');
    if (state !== 'blessing') { $('blessing-layer').classList.add('hidden'); }
    if (state === 'map') drawMapOverlay();
    if (state === 'inventory') { switchInvTab(G.invTab || 'gear'); renderInventory(); }
    if (state === 'shop') renderShop();
    if (state === 'title') UI.showTitle(E.hasSave());
    if (state === 'playing') { autoAttack = false; $('btn-atk').classList.remove('on'); }
  };

  /* ---------- 인벤토리 탭 / 모험 수첩 ---------- */
  function switchInvTab(tab) {
    G.invTab = tab === 'journal' ? 'journal' : 'gear';
    document.querySelectorAll('#inv-tabs .inv-tab').forEach(b => b.classList.toggle('active', b.getAttribute('data-tab') === G.invTab));
    $('inv-body').classList.toggle('hidden', G.invTab !== 'gear');
    $('journal-body').classList.toggle('hidden', G.invTab !== 'journal');
    $('inv-title').textContent = G.invTab === 'journal' ? '모험 수첩' : '인벤토리 · 장비';
    if (G.invTab === 'journal') renderJournal(); else renderInventory();
  }
  UI.openInventory = function (tab) { switchInvTab(tab || G.invTab || 'gear'); renderInventory(); };
  function renderJournal() {
    const J = E.getJournal();
    const el = $('journal-body'); if (!el) return;
    // 고대 비석
    const loreHtml = J.lore.map((l, i) => {
      if (!l.found) return '<div class="j-lore locked"><div class="j-lore-head"><span class="j-idx">' + (i + 1) + '</span><span class="j-lore-title">미해독 비석</span><span class="j-area">' + l.area + '</span></div><div class="j-lore-text">아직 읽지 않은 고대의 기록이다.</div></div>';
      return '<div class="j-lore"><div class="j-lore-head"><span class="j-idx">' + (i + 1) + '</span><span class="j-lore-title">' + escapeHtml(l.title) + '</span><span class="j-area">' + l.area + '</span></div><div class="j-lore-text">' + escapeHtml(l.text) + '</div></div>';
    }).join('');
    // 몬스터 도감
    const monHtml = J.monsters.map(m => m.unlocked
      ? '<div class="j-mon' + (m.boss ? ' boss' : '') + '"><div class="j-mon-sil"><b>' + escapeHtml(m.name.slice(0, 1)) + '</b></div><div class="j-mon-info"><div class="j-mon-name">' + escapeHtml(m.name) + (m.boss ? ' <span class="j-tag">보스</span>' : '') + '<span class="j-kills">처치 ' + m.kills + '</span></div><div class="j-mon-desc">' + escapeHtml(m.desc) + '</div></div></div>'
      : '<div class="j-mon locked"><div class="j-mon-sil">?</div><div class="j-mon-info"><div class="j-mon-name">???</div><div class="j-mon-desc">' + (m.boss ? '강력한 존재의 기운이 느껴진다…' : '아직 마주치지 못한 몬스터.') + '</div></div></div>').join('');
    // 업적
    const achHtml = J.achievements.map(a => '<div class="j-ach' + (a.unlocked ? ' on' : '') + '"><span class="j-ach-ico">' + (a.unlocked ? a.icon : '·') + '</span><span class="j-ach-txt"><b>' + escapeHtml(a.name) + '</b><small>' + escapeHtml(a.desc) + '</small></span></div>').join('');
    // 축복
    const blHtml = J.blessings.filter(b => b.lv > 0).map(b => '<div class="j-bless" style="--bc:' + b.color + '"><img src="' + S.icons['bless_' + b.id] + '" alt=""><div><b>' + escapeHtml(b.name) + ' <span>Lv.' + b.lv + '/' + b.maxLv + '</span></b><small>' + escapeHtml(b.desc) + '</small></div></div>').join('') || '<div class="j-empty">아직 받은 축복이 없다. 레벨업하거나 성배 조각을 얻으면 잔불의 축복을 선택할 수 있다.</div>';
    el.innerHTML =
      '<div class="j-stats">' +
        '<div><b>' + J.loreFound + '</b><span>고대 비석</span></div>' +
        '<div><b>' + J.achCount + '/' + J.achievements.length + '</b><span>업적</span></div>' +
        '<div><b>' + J.monsters.filter(m => m.unlocked).length + '/' + J.monsters.length + '</b><span>도감</span></div>' +
        '<div><b>' + J.stats.justDodges + '</b><span>저스트 회피</span></div>' +
        '<div><b>' + J.stats.maxCombo + '</b><span>최고 콤보</span></div>' +
      '</div>' +
      '<div class="j-sec-title"><span>고대 룬 비석</span><em>' + J.loreFound + ' / ' + J.loreTotal + '</em></div><div class="j-lore-list">' + loreHtml + '</div>' +
      '<div class="j-sec-title"><span>몬스터 도감</span><em>' + J.monsters.filter(m => m.unlocked).length + ' / ' + J.monsters.length + '</em></div><div class="j-mon-grid">' + monHtml + '</div>' +
      '<div class="j-sec-title"><span>업적 배지</span><em>' + J.achCount + ' / ' + J.achievements.length + '</em></div><div class="j-ach-grid">' + achHtml + '</div>' +
      '<div class="j-sec-title"><span>잔불의 축복</span><em>' + J.blessings.reduce((s, b) => s + b.lv, 0) + '회</em></div><div class="j-bless-list">' + blHtml + '</div>';
  }

  /* ---------- 잔불의 축복 3택 카드 ---------- */
  UI.openBlessing = function (choices, reason) {
    $('blessing-layer').classList.remove('hidden');
    $('blessing-sub').textContent = reason && reason.reason === 'shard' ? '성배 조각의 빛이 축복이 되어 내린다 — 하나를 선택하세요' : '레벨업의 잔불이 타오른다 — 하나를 선택하세요';
    const wrap = $('blessing-cards'); wrap.innerHTML = '';
    (choices || []).forEach((b, i) => {
      const cur = (G.flags.blessings && G.flags.blessings[b.id]) || 0;
      const next = Math.min(b.maxLv, cur + 1);
      const card = document.createElement('button');
      card.className = 'bless-card' + (cur > 0 ? ' upgrade' : '');
      card.setAttribute('data-idx', i);
      card.setAttribute('data-bless', b.id);
      card.style.setProperty('--bc', b.color);
      card.innerHTML =
        '<span class="bless-key">' + (i + 1) + '</span>' +
        '<span class="bless-emblem"><img src="' + S.icons['bless_' + b.id] + '" alt=""></span>' +
        '<span class="bless-en">' + escapeHtml(b.en) + '</span>' +
        '<span class="bless-name">' + escapeHtml(b.name) + '</span>' +
        '<span class="bless-lv">' + (cur > 0 ? 'Lv.' + cur + ' → <b>Lv.' + next + '</b>' : '새로운 축복 · Lv.1') + '</span>' +
        '<span class="bless-rule"></span>' +
        '<span class="bless-desc">' + escapeHtml(b.desc(next)) + '</span>' +
        '<span class="bless-foot">선택 ( ' + (i + 1) + ' )</span>';
      wrap.appendChild(card);
    });
  };
  UI.closeBlessing = function () { $('blessing-layer').classList.add('hidden'); }; 

  /* =====================================================================
   * 타이틀 / 클래스 선택 / 프롤로그
   * ===================================================================== */
  UI.showTitle = function (hasSave) {
    $('title-screen').classList.remove('hidden');
    $('btn-continue').disabled = !hasSave;
    const info = $('title-save-info');
    if (hasSave) {
      const d = E.readSave();
      const cls = d && RPG.CLASSES[d.cls] ? RPG.CLASSES[d.cls].name : '';
      const area = d && RPG.MAPS[d.area] ? RPG.MAPS[d.area].name : '';
      const t = d && d.stats && d.stats.playTime ? fmtTime(d.stats.playTime) : '0:00';
      info.textContent = '저장된 모험 — ' + cls + ' Lv.' + (d.level || 1) + ' · ' + area + ' · 플레이 ' + t;
    } else info.textContent = '';
  };

  const STAT_ROWS = [
    ['hp', '체력', 130], ['mp', '마나', 110], ['atk', '공격력', 14], ['def', '방어력', 7], ['spd', '이동속도', 136]
  ];
  function buildClassCards() {
    const wrap = $('class-cards'); wrap.innerHTML = '';
    RPG.CLASS_LIST.forEach((cid, idx) => {
      const C = RPG.CLASSES[cid];
      const card = document.createElement('div');
      card.className = 'class-card'; card.setAttribute('data-cls', cid);
      card.style.setProperty('--cc', C.colors.main);
      const stats = STAT_ROWS.map(([k, label, max]) => '<div class="cc-stat"><span>' + label + '</span><div class="track"><i style="width:' + Math.round(Math.min(1, C[k] / max) * 100) + '%"></i></div><b>' + C[k] + '</b></div>').join('');
      const skillHtml = (key) => {
        const sk = C.skills[key];
        return '<div class="cc-skill"><img src="' + S.icons['skill_' + sk.id] + '" alt=""><div><b><span class="kbd">' + key.toUpperCase() + '</span>' + sk.name + ' <span style="color:#a8d0ff;font-weight:600">MP ' + sk.mp + ' · ' + sk.cd + '초</span></b>' + sk.desc + '</div></div>';
      };
      card.innerHTML =
        '<div class="cc-key">' + (idx + 1) + '</div>' +
        '<img class="emblem" src="' + S.icons['emblem_' + cid] + '" alt="' + C.name + '">' +
        '<div class="cc-name">' + C.name + '</div>' +
        '<div class="cc-epithet">' + C.en + ' · ' + C.epithet + '</div>' +
        '<div class="cc-desc">' + C.desc + '</div>' +
        '<div class="cc-stats">' + stats + '</div>' +
        '<div class="cc-skills">' +
          '<div class="cc-skill"><div style="padding:0 3px"><b>기본 공격 — ' + C.basic.name + '</b>' + (C.basic.type === 'melee' ? '전방 부채꼴 3연 검격. 3타는 강한 넉백.' : C.basic.type === 'arrow' ? '빠른 화살 발사. 관통·치명타에 강함.' : '화염구 발사. 명중 시 폭발하며 불태운다.') + '</div></div>' +
          skillHtml('k') + skillHtml('l') +
        '</div>' +
        '<button class="cc-pick">이 클래스로 시작</button>';
      card.addEventListener('click', () => E.chooseClass(cid));
      wrap.appendChild(card);
    });
  }

  UI.showClassSelect = function () { $('class-screen').classList.remove('hidden'); };
  UI.showIntro = function (cls) {
    const C = RPG.CLASSES[cls];
    const txt =
      '<b>에테리아의 하늘에 잔불이 흔들린다.</b>\n\n' +
      '오래전, 태초의 불꽃을 담아 신들이 빚어낸 성배 <b>「잔불의 성배」</b>가 부서졌다.\n' +
      '왕국의 성기사단장 <b>말라카이</b>는 성배의 힘을 탐내 스스로 성배를 부수고, 그 파편의 힘으로 <b>흑요석 성채</b>에 올라 어둠의 군주가 되었다.\n\n' +
      '성배는 세 조각으로 나뉘어 흩어졌다.\n' +
      '  ✦ 속삭임의 숲 — 뒤틀린 고목, 숲의 수호자\n' +
      '  ✦ 가라앉은 지하묘지 — 고대의 돌, 묘지의 골렘\n' +
      '  ✦ 흑요석 성채 — 옥좌 앞 제단에 잠든 마지막 조각\n\n' +
      '그리고 오늘, 여명의 마을에 마지막 잔불 곁으로 한 떠돌이 모험가가 도착했다.\n\n' +
      '<b>— ' + C.name + ', ' + C.epithet + ' —</b>\n' + C.desc;
    $('intro-text').innerHTML = txt;
  };
  UI.hideStartScreens = function () {
    $('title-screen').classList.add('hidden');
    $('class-screen').classList.add('hidden');
    $('intro-screen').classList.add('hidden');
  };
  UI.hideOverlays = function () {
    $('dialog-layer').classList.add('hidden');
    $('shop-layer').classList.add('hidden');
    $('inventory-layer').classList.add('hidden');
    $('map-layer').classList.add('hidden');
    $('pause-layer').classList.add('hidden');
    $('death-layer').classList.add('hidden');
    $('victory-layer').classList.add('hidden');
  };
  UI.closeOverlays = UI.hideOverlays;
  UI.closeDialog = function () { $('dialog-layer').classList.add('hidden'); };
  UI.closeShop = function () { $('shop-layer').classList.add('hidden'); };

  /* =====================================================================
   * 배너 / 토스트
   * ===================================================================== */
  UI.showBanner = function (title, sub, opts) {
    opts = opts || {};
    const b = $('banner');
    $('banner-title').textContent = title || '';
    $('banner-sub').textContent = sub || '';
    b.className = 'hidden';
    void b.offsetWidth;
    b.className = '';
    b.classList.toggle('boss', !!opts.boss);
    b.classList.toggle('soft', !!opts.soft);
    const bars = $('cine-bars');
    if (opts.boss) {
      bars.classList.remove('hidden');
      if (bannerT) clearTimeout(bannerT);
      bannerT = setTimeout(() => { b.classList.add('hidden'); bars.classList.add('hidden'); }, 3200);
    } else {
      bars.classList.add('hidden');
      if (bannerT) clearTimeout(bannerT);
      bannerT = setTimeout(() => { b.classList.add('hidden'); }, 3200);
    }
  }; 
  UI.toast = function (msg, kind) {
    if (!msg) return;
    const wrap = $('toast-wrap');
    while (wrap.children.length >= 4) wrap.removeChild(wrap.firstChild);
    const d = document.createElement('div');
    d.className = 'toast ' + (kind || 'info');
    d.textContent = msg;
    wrap.appendChild(d);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 3600);
  };

  /* =====================================================================
   * 대화
   * ===================================================================== */
  UI.openDialog = function (node) {
    $('dialog-layer').classList.remove('hidden');
    $('dialog-name').textContent = node.name || '';
    $('dialog-title').textContent = node.title || '';
    // portrait
    const box = $('dialog-portrait'), cv = $('dialog-portrait-canvas');
    if (node.sprite && S.char[node.sprite]) {
      box.classList.remove('empty');
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, cv.width, cv.height);
      const g = c.createRadialGradient(cv.width / 2, cv.height * 0.42, 6, cv.width / 2, cv.height * 0.42, cv.width * 0.7);
      g.addColorStop(0, 'rgba(90,70,160,0.55)'); g.addColorStop(1, 'rgba(18,14,38,0)');
      c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
      const spr = (S.char[node.sprite].idle && S.char[node.sprite].idle.down[0]) || S.char[node.sprite].down[0];
      const sc = 2.8;
      c.drawImage(spr, Math.round(cv.width / 2 - spr.width * sc / 2), Math.round(cv.height - spr.height * sc + 6), Math.round(spr.width * sc), Math.round(spr.height * sc));
    } else box.classList.add('empty');
    // text typewriter
    const full = node.text || '';
    dialogState = { full: full, shown: 0, speed: 85, typing: true };
    $('dialog-text').textContent = '';
    // choices
    const ch = $('dialog-choices'); ch.innerHTML = '';
    (node.choices || []).forEach((choice, i) => {
      const b = document.createElement('button');
      b.className = 'dlg-choice';
      b.innerHTML = '<span class="num">' + (i + 1) + '</span><span>' + escapeHtml(choice.label) + '</span>';
      b.addEventListener('click', () => E.chooseDialog(i));
      ch.appendChild(b);
    });
  };

  /* =====================================================================
   * 상점
   * ===================================================================== */
  function slotTag(it) {
    if (it.slot === 'weapon') return it.cls ? RPG.CLASSES[it.cls].name + ' 무기' : '무기';
    if (it.slot === 'armor') return '방어구';
    if (it.slot === 'relic') return '유물';
    return '포션';
  }
  function statSummary(it) {
    const st = it.stats || {}; const arr = [];
    if (st.atk) arr.push('공격력 +' + st.atk);
    if (st.def) arr.push('방어력 +' + st.def);
    if (st.hp) arr.push('최대 HP +' + st.hp);
    if (st.mp) arr.push('최대 MP +' + st.mp);
    if (st.crit) arr.push('치명타 +' + Math.round(st.crit * 100) + '%');
    if (st.aspd) arr.push('공격속도 +' + Math.round(st.aspd * 100) + '%');
    if (st.cdr) arr.push('쿨다운 −' + Math.round(st.cdr * 100) + '%');
    if (st.spdPct) arr.push('이동속도 +' + Math.round(st.spdPct * 100) + '%');
    if (st.staRegenPct) arr.push('스태미나 회복 +' + Math.round(st.staRegenPct * 100) + '%');
    if (st.skillPower) arr.push('스킬 위력 +' + Math.round(st.skillPower * 100) + '%');
    if (st.lifeOnKill) arr.push('처치 시 HP +' + st.lifeOnKill);
    return arr.join(', ');
  }
  UI.openShop = function (shopId) {
    renderShop();
    if (shopMsgT) clearTimeout(shopMsgT);
    $('shop-msg').textContent = '';
  };
  UI.shopMessage = function (msg, bad) {
    const el = $('shop-msg'); if (!el) return;
    el.textContent = msg || ''; el.classList.toggle('bad', !!bad);
    if (shopMsgT) clearTimeout(shopMsgT);
    shopMsgT = setTimeout(() => { el.textContent = ''; }, 2600);
  };
  UI.refreshShop = function () { renderShop(); };
  function renderShop() {
    if (!G.shop) return;
    const p = G.player;
    const isBoren = G.shop === 'boren';
    $('shop-title').textContent = isBoren ? '대장간 — 대장장이 보른' : '치유사의 오두막 — 포션 상점';
    $('shop-desc').textContent = isBoren
      ? '대장장이 보른이 벼려낸 장비를 판매합니다. 구매한 장비는 즉시 장착됩니다. (성배 조각 1개 이상 보유 시 고급 장비 해금)'
      : '치유사 리아나가 정성껏 빚은 포션을 판매합니다. 포션은 인벤토리나 단축키(1/2)로 사용할 수 있습니다.';
    $('shop-gold').textContent = p.gold + ' G';
    $('shop-gold').style.color = '#ffd86a';
    const wrap = $('shop-list'); wrap.innerHTML = '';
    for (const id of RPG.SHOPS[G.shop]) {
      const it = RPG.ITEMS[id]; if (!it) continue;
      if (it.cls && it.cls !== p.cls) continue;
      const st = E.shopItemState(id);
      const owned = st.owned;
      const row = document.createElement('div');
      row.className = 'shop-row' + (owned ? ' owned' : '') + (st.reason && !st.can && !owned ? ' locked' : '');
      const desc = (statSummary(it) ? '<b style="color:#ffe08a">' + statSummary(it) + '</b> · ' : '') + (it.desc || '');
      let btn;
      if (owned) btn = '<button class="shop-buy owned" disabled>보유 중</button>';
      else if (st.can) btn = '<button class="shop-buy" data-buy="' + id + '">구매<span class="price">' + it.price + ' G</span></button>';
      else btn = '<button class="shop-buy" disabled>' + (st.reason || '구매 불가') + '<span class="price">' + it.price + ' G</span></button>';
      row.innerHTML = '<img src="' + S.icons['item_' + id] + '" alt="">' +
        '<div class="shop-info"><div class="shop-name">' + it.name + '<span class="tag">' + slotTag(it) + '</span>' + (it.slot === 'potion' ? '<span class="tag">보유 ' + (p.potions[id === 'pot_hp' ? 'hp' : 'mp'] || 0) + '개</span>' : '') + '</div>' +
        '<div class="shop-desc-line">' + desc + '</div></div>' + btn;
      wrap.appendChild(row);
    }
  }

  /* =====================================================================
   * 인벤토리
   * ===================================================================== */
  UI.openInventory = function () { renderInventory(); };
  UI.refreshInventory = function () { if (G.state === 'inventory') renderInventory(); };
  function renderInventory() {
    const p = G.player; if (!p) return;
    const st = E.getStats(p);
    $('inv-gold').textContent = p.gold + ' G';
    // equip
    const slots = [['weapon', '무기'], ['armor', '방어구'], ['relic', '유물']];
    $('inv-equip').innerHTML = slots.map(([slot, label]) => {
      const id = p.equipment[slot]; const it = id ? RPG.ITEMS[id] : null;
      return '<div class="equip-slot' + (it ? '' : ' empty') + '"><img src="' + (it ? S.icons['item_' + id] : S.icons['item_rel_1']) + '" alt="" style="' + (it ? '' : 'opacity:0.25;filter:grayscale(1)') + '"><div><div class="slot-label">' + label + '</div><div class="slot-item">' + (it ? it.name : '없음') + '</div><div class="slot-label" style="color:#e8c15a">' + (it && statSummary(it) ? statSummary(it) : '') + '</div></div></div>';
    }).join('');
    // stats
    const rows = [
      ['최대 HP', st.maxHp], ['최대 MP', st.maxMp], ['공격력', st.atk], ['방어력', st.def],
      ['이동속도', st.spd], ['치명타 확률', Math.round(st.crit * 100) + '%'], ['MP 재생', st.mpRegen.toFixed(1) + '/s'], ['쿨다운 감소', Math.round(st.cdr * 100) + '%']
    ];
    if (st.aspd) rows.push(['공격속도', '+' + Math.round(st.aspd * 100) + '%']);
    if (st.skillPower) rows.push(['스킬 위력', '+' + Math.round(st.skillPower * 100) + '%']);
    if (st.lifeOnKill) rows.push(['처치 시 회복', '+' + st.lifeOnKill]);
    $('inv-stats').innerHTML = rows.map(([k, v]) => '<div class="stat-row"><span>' + k + '</span><span>' + v + '</span></div>').join('');
    // items
    const order = { weapon: 0, armor: 1, relic: 2 };
    const owned = Object.keys(p.owned).filter(id => RPG.ITEMS[id] && RPG.ITEMS[id].slot !== 'potion' && (!RPG.ITEMS[id].cls || RPG.ITEMS[id].cls === p.cls))
      .sort((a, b) => order[RPG.ITEMS[a].slot] - order[RPG.ITEMS[b].slot] || (RPG.ITEMS[a].tier || 0) - (RPG.ITEMS[b].tier || 0));
    $('inv-items').innerHTML = owned.map(id => {
      const it = RPG.ITEMS[id], eq = p.equipment[it.slot] === id;
      return '<div class="inv-item' + (eq ? ' equipped' : '') + '"><img src="' + S.icons['item_' + id] + '" alt=""><div class="info"><div class="nm">' + it.name + ' <span class="shop-name" style="display:inline"><span class="tag">' + slotTag(it) + '</span></span></div><div class="ds">' + (statSummary(it) || it.desc) + '</div></div>' +
        (eq ? '<button class="mini-btn eq" disabled>장착 중</button>' : '<button class="mini-btn" data-equip="' + id + '">장착</button>') + '</div>';
    }).join('') || '<div style="font-size:12px;color:#9084b0">보유 장비 없음</div>';
    // potions
    $('inv-potions').innerHTML = [['hp', 'pot_hp', '체력 포션'], ['mp', 'pot_mp', '마나 포션']].map(([k, id, nm]) =>
      '<div class="potion-row"><img src="' + S.icons['item_' + id] + '" alt=""><div><b>' + nm + '</b> ×' + (p.potions[k] || 0) + '</div><button class="mini-btn" data-use="' + k + '" ' + ((p.potions[k] || 0) > 0 ? '' : 'disabled') + '>사용</button></div>'
    ).join('');
  }

  /* =====================================================================
   * 승리 / 사망 화면 데이터
   * ===================================================================== */
  UI.showDeath = function () { $('death-layer').classList.remove('hidden'); };
  UI.showVictory = function () {
    const p = G.player, C = RPG.CLASSES[p.cls];
    $('victory-text').textContent =
      '말라카이의 검은 재가 되어 흩어지고, 마지막 성배 조각이 빛을 되찾았다.\n' +
      '세 조각이 하나로 봉합되어 「잔불의 성배」가 다시 타오른다.\n' +
      '흑요석 성채의 검은 구름이 걷히고, 에테리아의 하늘 위로 진짜 새벽이 밝아온다.\n' +
      '여명의 마을 사람들이 이름을 부르며 당신을 맞이한다 — ' + C.name + ', 성배의 계승자여.';
    const stats = [
      ['클래스', C.name + ' — ' + C.epithet],
      ['레벨', 'Lv.' + p.level],
      ['플레이 시간', fmtTime(p.playTime)],
      ['처치한 적', G.stats.kills + '마리'],
      ['보유 골드', p.gold + ' G'],
      ['성배 조각', E.shardCount() + ' / 3'],
      ['고대 비석', E.getJournal().loreFound + ' / ' + E.getJournal().loreTotal],
      ['업적', E.getJournal().achCount + ' / ' + E.getJournal().achievements.length]
    ];
    $('victory-stats').innerHTML = stats.map(([k, v]) => '<div class="stat-row"><span>' + k + '</span><span>' + v + '</span></div>').join('');
    $('victory-layer').classList.remove('hidden');
  };

  /* =====================================================================
   * 지도 / 미니맵
   * ===================================================================== */
  UI.openPause = function () { /* 상태 전환 시 표시 */ };
  UI.openMap = function () { /* drawMapOverlay는 상태 전환 시 호출 */ };
  UI.openInventory = function () { renderInventory(); };
  UI.openShop = UI.openShop || function () { renderShop(); };
  UI.toggleMute = function () {};
  function buildMapBase(areaId) {
    if (mapBaseCache[areaId]) return mapBaseCache[areaId];
    const m = RPG.MAPS[areaId], theme = m.theme;
    const c = document.createElement('canvas'); c.width = m.w; c.height = m.h;
    const x = c.getContext('2d');
    const pal = {
      village: { '.': '#2f5a2c', ',': '#35622f', '=': '#8a7448', '#': '#14261a', 'T': '#1d4a2a', 'r': '#6a6a78', 'g': '#3d7a3a', 'f': '#4a8440', 'W': '#2a6fa8', 'B': '#8a6a40', 's': '#6b7a5a', 'x': '#5a6a50', 'p': '#7a7a88', 'L': '#a33a1a' },
      forest: { '.': '#1f4028', ',': '#24462c', '=': '#5f5a3a', '#': '#0d2016', 'T': '#173a24', 'r': '#465250', 'g': '#2f6a3a', 'f': '#3a7a52', 'W': '#1c476e', 'B': '#735030', 's': '#5a6a5c', 'x': '#4a5a50', 'p': '#6a7a70', 'L': '#a33a1a' },
      catacombs: { 's': '#3a4154', 'x': '#343a4c', ',': '#3e4558', 'f': '#4a5a68', '#': '#141824', 'p': '#6a7088', 'r': '#5a6078', 'T': '#141824', 'L': '#a33a1a', '.': '#343a4c', '=': '#343a4c', 'W': '#1c476e' },
      citadel: { 's': '#33293e', ',': '#3a2f46', 'f': '#5a3040', '#': '#0f0b16', 'p': '#6a4a70', 'L': '#d8561f', 'T': '#0f0b16', 'r': '#3a3046', '.': '#33293e', '=': '#33293e', 'W': '#1c476e', 'g': '#33293e' }
    }[theme];
    for (let y = 0; y < m.h; y++) for (let xx = 0; xx < m.w; xx++) {
      const ch = m.rows[y][xx];
      x.fillStyle = pal[ch] || '#222';
      x.fillRect(xx, y, 1, 1);
    }
    mapBaseCache[areaId] = c;
    return c;
  }
  UI.setArea = function (areaId) {
    const m = RPG.MAPS[areaId];
    $('area-name').textContent = m.name;
    $('area-en').textContent = m.en;
    minimapBaseArea = areaId;
    if (G.area) {
      // draw portal labels & arena marker directly onto a slightly decorated base? keep raw
    }
  };
  function drawDots(x, area, scale, ox, oy, detailed) {
    const p = G.player, def = area.def;
    const dot = (tx, ty, col, r) => { x.fillStyle = col; x.beginPath(); x.arc(ox + tx * scale, oy + ty * scale, r, 0, Math.PI * 2); x.fill(); };
    // NPCs
    for (const o of area.objects) {
      if (o.kind === 'npc') dot(o.x / 32, o.y / 32, '#ffd24a', detailed ? 5 : 2.5);
      else if (o.kind === 'chest' && !G.flags.chests[o.id] && !o.opened) { x.fillStyle = '#ffb04a'; const s = detailed ? 6 : 3; x.fillRect(ox + (o.x / 32) * scale - s / 2, oy + (o.y / 32) * scale - s / 2, s, s); }
      else if (o.kind === 'spring' || o.kind === 'shrine') dot(o.x / 32, o.y / 32, '#7fd8ff', detailed ? 4 : 2);
    }
    for (const pt of area.portals) {
      dot(pt.x / 32, pt.y / 32, '#b48bff', detailed ? 5.5 : 3);
      if (detailed) {
        x.fillStyle = '#e8dcff'; x.font = 'bold 13px "Malgun Gothic", sans-serif'; x.textAlign = 'center';
        const px = ox + (pt.x / 32) * scale, py = oy + (pt.y / 32) * scale;
        x.fillText('→ ' + pt.label, px + (pt.dir === 'right' ? 46 : pt.dir === 'left' ? -46 : 0), py + (pt.dir === 'left' || pt.dir === 'right' ? 4 : -14));
      }
    }
    if (def.boss && !G.flags.defeated[def.boss.id]) {
      const b = def.boss; dot(b.x, b.y, G.boss ? '#ff2a2a' : '#ff6a5a', detailed ? 7 : 3.6);
      if (G.boss) { x.strokeStyle = '#ff8a6a'; x.lineWidth = 2; x.beginPath(); x.arc(ox + b.x * scale, oy + b.y * scale, (detailed ? 11 : 6) + Math.sin(G.realTime * 6) * 2, 0, Math.PI * 2); x.stroke(); }
    }
    for (const e of G.enemies) { if (e.dead) continue; dot(e.x / 32, e.y / 32, e.isMinion ? '#ff9a8a' : '#ff5a4a', detailed ? (e.isBoss ? 6 : 4) : 2); }
    // player
    if (p) {
      const px = ox + (p.x / 32) * scale, py = oy + (p.y / 32) * scale;
      x.fillStyle = '#6fd18a'; x.beginPath(); x.arc(px, py, (detailed ? 8 : 5), 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(px, py, (detailed ? 5 : 3), 0, Math.PI * 2); x.fill();
    }
  }
  function drawMinimap() {
    const area = G.area; if (!area) return;
    const cv = $('minimap'), x = cv.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.fillStyle = '#0b0816'; x.fillRect(0, 0, cv.width, cv.height);
    const base = buildMapBase(area.id);
    const pad = 6;
    const sc = Math.min((cv.width - pad * 2) / area.w, (cv.height - pad * 2) / area.h);
    const ox = (cv.width - area.w * sc) / 2, oy = (cv.height - area.h * sc) / 2;
    x.drawImage(base, ox, oy, area.w * sc, area.h * sc);
    x.strokeStyle = 'rgba(232,193,90,0.35)'; x.lineWidth = 1; x.strokeRect(ox - 0.5, oy - 0.5, area.w * sc + 1, area.h * sc + 1);
    drawDots(x, area, sc, ox, oy, false);
  }
  function drawMapOverlay() {
    const area = G.area; if (!area) return;
    const cv = $('map-canvas'), x = cv.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.fillStyle = '#0b0816'; x.fillRect(0, 0, cv.width, cv.height);
    const base = buildMapBase(area.id);
    const pad = 24;
    const sc = Math.min((cv.width - pad * 2) / area.w, (cv.height - pad * 2) / area.h);
    const ox = (cv.width - area.w * sc) / 2, oy = (cv.height - area.h * sc) / 2;
    x.drawImage(base, ox, oy, area.w * sc, area.h * sc);
    x.strokeStyle = 'rgba(232,193,90,0.45)'; x.lineWidth = 2; x.strokeRect(ox - 1, oy - 1, area.w * sc + 2, area.h * sc + 2);
    drawDots(x, area, sc, ox, oy, true);
    $('map-title').textContent = area.def.name + ' — ' + area.def.en;
  }

  /* =====================================================================
   * 모바일 컨트롤
   * ===================================================================== */
  function bindMobileControls() {
    const zone = $('joystick-zone'), base = $('joystick-base'), knob = $('joystick-knob');
    const R = 46; let pid = null, cx = 0, cy = 0;
    function home() {
      const w = zone.clientWidth || 200, h = zone.clientHeight || 220;
      cx = Math.min(78, w / 2); cy = h - Math.min(84, h / 2.2);
      base.style.transform = 'translate(' + (cx - 56) + 'px,' + (cy - 56) + 'px)';
      knob.style.transform = 'translate(0px,0px)';
    }
    home();
    window.addEventListener('resize', () => { if (!pid) home(); });
    zone.addEventListener('pointerdown', (e) => {
      if (G.state !== 'playing') return;
      pid = e.pointerId; try { zone.setPointerCapture(pid); } catch (err) {}
      const r = zone.getBoundingClientRect();
      cx = e.clientX - r.left; cy = e.clientY - r.top;
      cx = Math.max(56, Math.min(zone.clientWidth - 56, cx)); cy = Math.max(56, Math.min(zone.clientHeight - 56, cy));
      base.style.transform = 'translate(' + (cx - 56) + 'px,' + (cy - 56) + 'px)';
      knob.style.transform = 'translate(0px,0px)';
      G.input.joystick.active = true; G.input.joystick.x = 0; G.input.joystick.y = 0;
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (pid !== e.pointerId) return;
      const r = zone.getBoundingClientRect();
      let dx = (e.clientX - r.left) - cx, dy = (e.clientY - r.top) - cy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = dx / len * R; dy = dy / len * R; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      G.input.joystick.x = dx / R; G.input.joystick.y = dy / R; G.input.joystick.active = true;
      e.preventDefault();
    });
    function end(e) {
      if (pid !== e.pointerId) return;
      pid = null; G.input.joystick.active = false; G.input.joystick.x = 0; G.input.joystick.y = 0;
      knob.style.transform = 'translate(0px,0px)'; home();
    }
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', () => { pid = null; G.input.joystick.active = false; G.input.joystick.x = 0; G.input.joystick.y = 0; knob.style.transform = 'translate(0px,0px)'; home(); });

    const tapBtn = (id, fn) => {
      const b = $(id);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.state !== 'playing') return; fn(); });
    };
    tapBtn('btn-k', () => { G.input.kQueued = true; });
    tapBtn('btn-l', () => { G.input.lQueued = true; });
    tapBtn('btn-dodge', () => { G.input.dodgeQueued = true; });
    tapBtn('btn-interact', () => { G.input.interactQueued = true; });
    tapBtn('btn-potion', () => {
      const p = G.player, st = E.getStats(p);
      if (!p) return;
      if (p.hp / st.maxHp < 0.62 && p.potions.hp > 0) E.usePotion('hp');
      else if (p.mp / st.maxMp < 0.5 && p.potions.mp > 0) E.usePotion('mp');
      else if (p.potions.hp > 0) E.usePotion('hp');
      else if (p.potions.mp > 0) E.usePotion('mp');
      else E.usePotion('hp');
    });
    const atkBtn = $('btn-atk');
    atkBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.state !== 'playing') return; autoAttack = true; atkBtn.classList.add('on'); G.input.attackQueued = true; });
    const stopAtk = () => { autoAttack = false; atkBtn.classList.remove('on'); };
    atkBtn.addEventListener('pointerup', stopAtk); atkBtn.addEventListener('pointercancel', stopAtk); atkBtn.addEventListener('pointerleave', stopAtk);

    // 데스크톱에서도 모바일 모드일 때 버튼 라벨용 아이콘 설정은 tick에서 처리
  }

  /* =====================================================================
   * HUD 갱신 (매 프레임)
   * ===================================================================== */
  UI.setMuted = function (m) {
    $('btn-sound').textContent = m ? '🔇' : '소리';
    $('btn-sound').style.opacity = m ? '0.65' : '1';
  };

  UI.tick = function (dt) {
    // 대화 타이핑
    if (G.state === 'dialog' && dialogState.typing) {
      dialogState.shown = Math.min(dialogState.full.length, dialogState.shown + dialogState.speed * dt);
      $('dialog-text').textContent = dialogState.full.slice(0, Math.floor(dialogState.shown));
      if (dialogState.shown >= dialogState.full.length) dialogState.typing = false;
    }
    if (UI.healCool > 0) UI.healCool = Math.max(0, UI.healCool - dt);
    if (!HUD_STATES.includes(G.state) || !G.player) return;
    const p = G.player, st = E.getStats(p);

    // ---- 파티 프레임 ----
    const C = RPG.CLASSES[p.cls];
    if (els.clsSeen !== p.cls) {
      els.clsSeen = p.cls;
      $('class-portrait-img').src = S.icons['emblem_' + p.cls];
      $('player-class').textContent = C.name;
      $('slot-k-img').src = S.icons['skill_' + C.skills.k.id];
      $('slot-l-img').src = S.icons['skill_' + C.skills.l.id];
      $('slot-k-name').textContent = C.skills.k.name;
      $('slot-l-name').textContent = C.skills.l.name;
      $('slot-k-mp').textContent = 'MP ' + C.skills.k.mp;
      $('slot-l-mp').textContent = 'MP ' + C.skills.l.mp;
      $('slot-p1-img').src = S.icons['item_pot_hp'];
      $('slot-p2-img').src = S.icons['item_pot_mp'];
      const bk = $('btn-k'), bl = $('btn-l');
      $('btn-k-img').src = S.icons['skill_' + C.skills.k.id];
      $('btn-l-img').src = S.icons['skill_' + C.skills.l.id];
      bk.querySelector('span').textContent = C.skills.k.name.replace(/\s+/g, '');
      bl.querySelector('span').textContent = C.skills.l.name.replace(/\s+/g, '');
    }
    $('player-level').textContent = 'Lv.' + p.level;
    const hpPct = Math.max(0, Math.min(1, p.hp / st.maxHp)), mpPct = Math.max(0, Math.min(1, p.mp / st.maxMp));
    $('bar-hp-fill').style.width = (hpPct * 100).toFixed(1) + '%';
    $('bar-hp-text').textContent = Math.ceil(p.hp) + ' / ' + st.maxHp;
    $('bar-mp-fill').style.width = (mpPct * 100).toFixed(1) + '%';
    $('bar-mp-text').textContent = Math.floor(p.mp) + ' / ' + st.maxMp;
    $('bar-stam-fill').style.width = Math.max(0, Math.min(100, p.stam)) + '%';
    const need = E.xpNeeded(p.level);
    $('bar-xp-fill').style.width = (p.level >= 12 ? 100 : Math.min(100, p.xp / need * 100)) + '%';
    $('bar-xp-text').textContent = p.level >= 12 ? 'MAX' : 'XP ' + Math.floor(p.xp) + ' / ' + need;
    $('bar-hp-fill').style.background = hpPct < 0.3 ? 'linear-gradient(180deg,#ffb0a0,#ff3a3a 45%,#9a1010 100%)' : '';

    // ---- 칩 ----
    $('chip-gold').textContent = p.gold;
    $('chip-shards').textContent = E.shardCount() + '/3';
    if (G.state === 'shop' && els.shopGold !== p.gold) { els.shopGold = p.gold; renderShop(); }

    // ---- 스킬바 ----
    for (const which of ['k', 'l']) {
      const sk = C.skills[which], cdMax = sk.cd * (1 - st.cdr);
      const cd = p.skillCd[which];
      const el = $('slot-' + which);
      el.style.setProperty('--cd', cd > 0.02 ? Math.min(100, cd / cdMax * 100).toFixed(1) + '%' : '0%');
      $('slot-' + which + '-cdt').textContent = cd > 0.05 ? (cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)) : '';
      el.classList.toggle('disabled', p.mp < sk.mp);
    }
    $('slot-p1-count').textContent = p.potions.hp || 0;
    $('slot-p2-count').textContent = p.potions.mp || 0;
    $('slot-p1').classList.toggle('disabled', (p.potions.hp || 0) <= 0);
    $('slot-p2').classList.toggle('disabled', (p.potions.mp || 0) <= 0);

    // ---- 퀘스트 트래커 ----
    const tracker = E.getTracker();
    const sig = JSON.stringify(tracker) + '|' + p.gold;
    if (sig !== lastTrackerSig) {
      lastTrackerSig = sig;
      $('quest-tracker').innerHTML = tracker.map(q => {
        if (q.type === 'main') {
          const stars = '✦'.repeat(q.shards) + '✧'.repeat(3 - q.shards);
          return '<div class="quest-card main' + (q.inactive ? ' inactive' : '') + '"><div class="quest-title"><span>◆ ' + q.title + '</span><span class="quest-shards">' + stars + '</span></div><div class="quest-text">' + q.text + '</div></div>';
        }
        let bar = '';
        if (q.count) { bar = '<div class="quest-bar"><div style="width:' + Math.round(q.progress / q.count * 100) + '%"></div></div>'; }
        return '<div class="quest-card side' + (q.ready ? ' ready' : '') + '"><div class="quest-title"><span>◇ ' + q.title + '</span>' + (q.ready ? '<span style="color:#7dff9a">달성!</span>' : '') + '</div><div class="quest-text">' + q.text + '</div>' + bar + '</div>';
      }).join('');
    }

    // ---- 보스 바 ----
    if (G.boss) {
      const b = G.boss, pk = Math.max(0, b.hp / b.maxHp);
      $('boss-name').textContent = b.def.name;
      $('boss-title').textContent = b.def.title || '';
      $('boss-phase').textContent = b.def.pattern === 'malachai' ? ('페이즈 ' + b.phase) : '미니보스';
      $('boss-hp-fill').style.width = (pk * 100).toFixed(1) + '%';
      $('boss-hp-lag').style.width = (pk * 100).toFixed(1) + '%';
      $('boss-hp-text').textContent = Math.ceil(Math.max(0, b.hp)) + ' / ' + b.maxHp;
      $('boss-bar').classList.toggle('phase2', b.phase >= 2);
    }

    // ---- 콤보 카운터 ----
    const cc = $('combo-counter');
    if (G.combo && G.combo.count >= 3 && (G.state === 'playing' || G.state === 'blessing' || G.state === 'dialog')) {
      cc.classList.remove('hidden');
      $('combo-num').textContent = 'x' + G.combo.count + '!';
      cc.classList.toggle('hot', G.combo.count >= 10);
      cc.classList.toggle('pulse', G.combo.pulse > 0);
    } else cc.classList.add('hidden');

    // ---- 모바일 상호작용 버튼 ----
    const inter = $('btn-interact');
    if (G.state === 'playing' && G.nearInteract) { inter.classList.remove('hidden'); inter.textContent = 'E'; }
    else inter.classList.add('hidden');
    if (autoAttack && G.state === 'playing') G.input.attackQueued = true;

    // ---- 미니맵 (10Hz) ----
    minimapT += dt;
    if (minimapT > 0.1) { minimapT = 0; drawMinimap(); }
  };

  UI.showBoss = function (e) {
    $('boss-bar').classList.remove('hidden');
    $('boss-bar').classList.remove('phase2');
    $('boss-name').textContent = e.def.name;
    $('boss-title').textContent = e.def.title || '';
    $('boss-phase').textContent = e.def.pattern === 'malachai' ? '페이즈 1' : '미니보스';
    $('boss-hp-fill').style.width = '100%'; $('boss-hp-lag').style.width = '100%';
  };
  UI.updateBoss = function () { /* tick에서 자동 갱신 */ };
  UI.hideBoss = function () { $('boss-bar').classList.add('hidden'); };

  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  window.addEventListener('DOMContentLoaded', () => {
    RPG.boot.queue.forEach(fn => fn());
  });
})();
