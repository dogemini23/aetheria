/* =====================================================================
 * 에테리아 연대기: 잔불의 성배 — data.js
 * 클래스 · 스킬 · 아이템 · 몬스터 · 보스 · 퀘스트 · NPC · 상점 · 4개 지역 타일맵
 * ===================================================================== */
window.RPG = window.RPG || {};

RPG.TILE = 32;
RPG.SOLID_CHARS = { '#': 1, 'T': 1, 'r': 1, 'W': 1, 'p': 1, 'L': 1 };
RPG.WALK_CHARS = { '.': 1, ',': 1, '=': 1, 'g': 1, 'f': 1, 'x': 1, 's': 1, 'B': 1 };
RPG.SAVE_KEY = 'aetheria_save_v1';
RPG.VERSION = '2.0.0';

/* ---------------------------------------------------------------
 * 클래스 3종
 * --------------------------------------------------------------- */
RPG.CLASS_LIST = ['paladin', 'ranger', 'mage'];
RPG.CLASSES = {
  paladin: {
    id: 'paladin', name: '성기사', en: 'Paladin', epithet: '성스러운 방패',
    colors: { main: '#e8c15a', dark: '#8a5a1f', glow: '#ffe9a8' },
    desc: '굳건한 방패와 신성한 검으로 최전선을 지킨다. 높은 체력과 방어력, 강력한 근접 콤보가 무기다.',
    hp: 128, mp: 55, atk: 13, def: 7, spd: 112, crit: 0.06, critMult: 1.6, mpRegen: 2.4,
    weapon: 'w_pal_1',
    basic: { type: 'melee', name: '3연 검격', mult: [1.0, 1.0, 1.35], range: 58, range3: 68, arc: 2.0, cd: 0.36, knock: 150, knock3: 320 },
    skills: {
      k: { id: 'smite', name: '신성 강타', en: 'Holy Smite', mp: 14, cd: 4.5, desc: '땅을 내려쳐 반경 78px에 2.3×ATK 신성 폭발. 적을 강하게 넉백하고 0.45초 기절시킨다.' },
      l: { id: 'oath', name: '수호의 맹세', en: 'Oath of the Guardian', mp: 22, cd: 12, desc: '5초간 황금 성역을 펼친다. 받는 피해 50% 감소, 넉백 면역, 초당 최대 HP 2% 회복, 공격력 +25%.' }
    }
  },
  ranger: {
    id: 'ranger', name: '레인저', en: 'Ranger', epithet: '바람의 사냥꾼',
    colors: { main: '#6fd18a', dark: '#1f5a3a', glow: '#c6ffd6' },
    desc: '빠른 발놀림과 정확한 활솜씨로 적을 멀리서 몰아붙인다. 최고의 이동속도와 기동성을 갖췄다.',
    hp: 92, mp: 65, atk: 11, def: 3, spd: 136, crit: 0.13, critMult: 1.65, mpRegen: 2.8,
    weapon: 'w_rng_1',
    basic: { type: 'arrow', name: '정밀 사격', mult: 0.95, cd: 0.30, speed: 470, pierce: 0 },
    skills: {
      k: { id: 'volley', name: '다중 사격', en: 'Volley', mp: 12, cd: 3.5, desc: '부채꼴 56°로 화살 5발을 동시에 발사한다. 각 0.85×ATK, 관통 1.' },
      l: { id: 'snare', name: '속박 덫', en: 'Snare Trap', mp: 16, cd: 8, desc: '전방 최대 150px 지점에 덫 설치(최대 2개). 밟은 적을 2.2초 속박하고 1.6초 중독시킨다.' }
    }
  },
  mage: {
    id: 'mage', name: '마법사', en: 'Mage', epithet: '잔불의 계승자',
    colors: { main: '#a48bff', dark: '#3a2a7a', glow: '#e0d4ff' },
    desc: '화염·번개·서리를 다루는 원소 술사. 낮은 체력 대신 광역 폭딜과 상태이상으로 전장을 지배한다.',
    hp: 76, mp: 110, atk: 14, def: 2, spd: 122, crit: 0.09, critMult: 1.6, mpRegen: 4.2,
    weapon: 'w_mag_1',
    basic: { type: 'fireball', name: '화염구', mult: 1.1, cd: 0.52, speed: 315, splash: 34 },
    skills: {
      k: { id: 'storm', name: '번개 폭풍', en: 'Lightning Storm', mp: 20, cd: 5, desc: '1.2초에 걸쳐 가까운 적 최대 5곳에 벼락을 떨어뜨린다. 각 1.25×ATK + 0.25초 경직.' },
      l: { id: 'nova', name: '서리 파동', en: 'Frost Nova', mp: 16, cd: 6, desc: '반경 108px 냉기 폭발. 1.4×ATK 피해와 함께 3초간 이동속도를 55% 둔화시킨다.' }
    }
  }
};

/* ---------------------------------------------------------------
 * 아이템
 * --------------------------------------------------------------- */
RPG.ITEMS = {
  // ── 성기사 무기
  w_pal_1: { name: '청동 장검', slot: 'weapon', cls: 'paladin', tier: 1, price: 0, stats: {}, desc: '여명의 마을 신병에게 지급되는 청동 장검.' },
  w_pal_2: { name: '강철 성기사 검', slot: 'weapon', cls: 'paladin', tier: 2, price: 120, stats: { atk: 6 }, desc: '대장간에서 단련한 강철 성검.' },
  w_pal_3: { name: '성화의 대검', slot: 'weapon', cls: 'paladin', tier: 3, price: 320, reqShards: 1, stats: { atk: 13, crit: 0.05 }, desc: '성배의 불꽃이 깃든 성화의 대검.' },
  // ── 레인저 무기
  w_rng_1: { name: '수련용 단궁', slot: 'weapon', cls: 'ranger', tier: 1, price: 0, stats: {}, desc: '가볍고 다루기 쉬운 단궁.' },
  w_rng_2: { name: '강철 장궁', slot: 'weapon', cls: 'ranger', tier: 2, price: 110, stats: { atk: 5, crit: 0.05 }, desc: '대장장이 보른이 손수 튕겨낸 강철 장궁.' },
  w_rng_3: { name: '폭풍의 장궁', slot: 'weapon', cls: 'ranger', tier: 3, price: 300, reqShards: 1, stats: { atk: 11, crit: 0.08, aspd: 0.10 }, desc: '바람을 다루는 폭풍의 장궁.' },
  // ── 마법사 무기
  w_mag_1: { name: '초심자 지팡이', slot: 'weapon', cls: 'mage', tier: 1, price: 0, stats: {}, desc: '잔불의 불씨를 품은 나무 지팡이.' },
  w_mag_2: { name: '수정 지팡이', slot: 'weapon', cls: 'mage', tier: 2, price: 120, stats: { atk: 6, mp: 15 }, desc: '수정 조각을 깎아 만든 지팡이.' },
  w_mag_3: { name: '대현자의 지팡이', slot: 'weapon', cls: 'mage', tier: 3, price: 320, reqShards: 1, stats: { atk: 13, mp: 25, skillPower: 0.10 }, desc: '대현자가 남긴 지팡이.' },
  // ── 방어구
  a_1: { name: '여행자 튜닉', slot: 'armor', tier: 1, price: 0, stats: {}, desc: '가볍지만 든든한 여행자 옷.' },
  a_2: { name: '가죽 갑옷', slot: 'armor', tier: 2, price: 90, stats: { def: 4, hp: 15 }, desc: '무두질한 가죽으로 지은 가벼운 갑옷.' },
  a_3: { name: '사슬 갑옷', slot: 'armor', tier: 3, price: 220, stats: { def: 8, hp: 35 }, desc: '촘촘한 사슬로 엮은 튼튼한 갑옷.' },
  a_4: { name: '미스릴 판금', slot: 'armor', tier: 4, price: 420, reqShards: 1, stats: { def: 13, hp: 60 }, desc: '전설의 미스릴로 벼려낸 판금 갑옷.' },
  // ── 유물
  rel_1: { name: '잔불의 부적', slot: 'relic', tier: 2, price: 150, stats: { atk: 4 }, desc: '꺼지지 않는 잔불을 머금은 부적.' },
  rel_2: { name: '바람의 깃털', slot: 'relic', tier: 2, price: 160, stats: { spdPct: 0.12, staRegenPct: 0.30 }, desc: '가벼운 바람의 기운이 감도는 깃털.' },
  rel_3: { name: '생명의 수정', slot: 'relic', tier: 3, price: 240, reqShards: 1, stats: { hp: 50, lifeOnKill: 4 }, desc: '푸른 생명의 기운이 흐르는 수정.' },
  rel_4: { name: '현명한 눈', slot: 'relic', tier: 3, price: 200, reqShards: 1, stats: { mp: 30, cdr: 0.15 }, desc: '모든 것을 꿰뚫어 보는 현명한 눈.' },
  rel_rune: { name: '고대 룬의 인장', slot: 'relic', tier: 4, price: 0, stats: { atk: 5, def: 3, mp: 20 }, desc: '잊혀진 룬 언어가 새겨진 봉인 인장. 비밀의 문 뒤에서 빛을 낸다.' },
  rel_soul: { name: '혼불의 등불', slot: 'relic', tier: 4, price: 0, stats: { mp: 25, cdr: 0.10, skillPower: 0.08 }, desc: '지하묘지의 푸른 혼불을 담은 등불. 스킬의 흐름이 빨라진다.' },
  // ── 포션
  pot_hp: { name: '체력 포션', slot: 'potion', price: 25, stats: {}, desc: 'HP를 45 + 최대 HP의 25% 회복한다.' },
  pot_mp: { name: '마나 포션', slot: 'potion', price: 30, stats: {}, desc: 'MP를 최대 MP의 45% 회복한다.' }
};

RPG.SHOPS = {
  boren: ['w_pal_2', 'w_pal_3', 'w_rng_2', 'w_rng_3', 'w_mag_2', 'w_mag_3', 'a_2', 'a_3', 'a_4', 'rel_1', 'rel_2', 'rel_3', 'rel_4'],
  liana: ['pot_hp', 'pot_mp']
};

/* ---------------------------------------------------------------
 * 몬스터 (일반)
 * --------------------------------------------------------------- */
RPG.ENEMIES = {
  slime: { id: 'slime', name: '숲 슬라임', sprite: 'slime', hp: 32, atk: 6, def: 0, spd: 46, xp: 12, gold: [2, 5], r: 11, behavior: 'hopper', range: 36, windup: 0.35, cd: 1.15, kbRes: 0.15, lore: '달빛을 머금어 젤리처럼 부푼 숲의 작은 파수꾼. 뛰어들어 무게로 짓누른다.' },
  goblin: { id: 'goblin', name: '숲 고블린', sprite: 'goblin', hp: 46, atk: 9, def: 1, spd: 82, xp: 18, gold: [4, 9], r: 10, behavior: 'melee', range: 36, windup: 0.42, cd: 1.2, kbRes: 0.4, lore: '뒤틀린 숲에 둥지를 튼 약탈자. 낡은 단검을 들고 때를 노린다.' },
  forest_spirit: { id: 'forest_spirit', name: '숲의 정령', sprite: 'forest_spirit', hp: 38, atk: 10, def: 1, spd: 60, xp: 22, gold: [5, 10], r: 11, behavior: 'ranged', range: 200, keep: 140, windup: 0.55, cd: 1.9, proj: 'spirit_bolt', kbRes: 1, lore: '성배가 부서진 뒤 성난 숲의 의지가 형체를 얻었다. 청록빛 마탄을 쏘고 순간이동한다.' },
  skeleton: { id: 'skeleton', name: '해골 검사', sprite: 'skeleton', hp: 60, atk: 12, def: 3, spd: 74, xp: 28, gold: [6, 12], r: 11, behavior: 'melee', range: 40, windup: 0.45, cd: 1.3, kbRes: 0.5, lore: '가라앉은 묘역의 옛 수문병. 주인의 명령만 남은 뼈가 녹슨 검을 휘두른다.' },
  skeleton_archer: { id: 'skeleton_archer', name: '해골 궁수', sprite: 'skeleton_archer', hp: 42, atk: 11, def: 1, spd: 62, xp: 30, gold: [7, 13], r: 11, behavior: 'ranged', range: 240, keep: 170, windup: 0.7, cd: 2.0, proj: 'arrow_e', kbRes: 1, lore: '무덤의 어둠 속에서 시위를 당긴다. 붉게 빛나는 예고선을 보고 피해야 한다.' },
  necromancer: { id: 'necromancer', name: '네크로맨서', sprite: 'necromancer', hp: 78, atk: 13, def: 2, spd: 54, xp: 44, gold: [12, 18], r: 11, behavior: 'summoner', range: 220, keep: 160, windup: 0.6, cd: 2.6, proj: 'curse_orb', summon: 'skeleton', maxMinions: 2, kbRes: 1, lore: '성배의 파편에 닿아 타락한 방랑 술사. 저주 구체를 던지고 해골을 불러낸다.' },
  black_knight: { id: 'black_knight', name: '흑기사', sprite: 'black_knight', hp: 132, atk: 18, def: 6, spd: 70, xp: 58, gold: [15, 25], r: 13, behavior: 'melee', range: 44, windup: 0.52, cd: 1.5, dashAttack: true, kbRes: 0.2, lore: '말라카이의 성채를 지키는 흑요석 갑옷 기사. 멀리서 돌진해 대검을 내리친다.' },
  fire_imp: { id: 'fire_imp', name: '화염 임프', sprite: 'fire_imp', hp: 48, atk: 13, def: 2, spd: 106, xp: 36, gold: [8, 14], r: 10, behavior: 'ranged', range: 180, keep: 115, windup: 0.45, cd: 1.8, proj: 'fire_triple', kbRes: 0.8, burn: true, lore: '용암 균열에서 태어난 장난꾸러기 불꽃. 세 갈래 화염탄을 부채꼴로 뿜는다.' }
};

/* ---------------------------------------------------------------
 * 보스
 * --------------------------------------------------------------- */
RPG.BOSSES = {
  forest_guardian: {
    id: 'forest_guardian', name: '숲의 수호자', title: '뒤틀린 고목의 주인', sprite: 'forest_guardian',
    hp: 340, atk: 16, def: 4, spd: 52, xp: 150, gold: [55, 70], r: 26, kbRes: 0, pattern: 'guardian', shard: 'forest',
    intro: '뒤틀린 고목이 뿌리를 뽑아 일어선다… 「…침입자… 성배는… 내 것이…」',
    death: '수호자의 몸에서 잔불의 빛이 흘러나와 성배 조각이 굴러떨어진다.',
    minions: ['slime', 'forest_spirit'],
    lore: '성배의 첫 조각을 삼킨 뒤 뒤틀려 버린 숲의 옛 파수목. 뿌리 강타와 가시 탄막으로 침입자를 몰아낸다.'
  },
  catacomb_golem: {
    id: 'catacomb_golem', name: '묘지의 골렘', title: '가라앉은 묘실의 파수꾼', sprite: 'catacomb_golem',
    hp: 520, atk: 20, def: 7, spd: 48, xp: 240, gold: [90, 110], r: 30, kbRes: 0, pattern: 'golem', shard: 'catacombs',
    intro: '고대의 돌이 삐걱거리며 깨어난다… 「…성배를… 노리는… 자여…」',
    death: '골렘의 몸이 무너지고, 뱃속에서 빛나는 성배 조각이 드러난다.',
    minions: ['skeleton'],
    lore: '왕가의 묘실을 지키도록 빚어진 고대 석상. 뱃속에 성배의 두 번째 조각을 품고 있다.'
  },
  malachai: {
    id: 'malachai', name: '타락한 군주 말라카이', title: '흑요석 성채의 지배자', sprite: 'malachai',
    hp: 780, atk: 24, def: 8, spd: 78, xp: 520, gold: [200, 200], r: 24, kbRes: 0, pattern: 'malachai', shard: 'citadel',
    intro: '옥좌에 앉아 있던 그림자가 천천히 일어선다… 「성배의 잔불을 다시 켜러 왔는가, 어리석은 자여.」',
    death: '말라카이의 검은 재가 되어 흩어지고, 마지막 성배 조각이 빛을 되찾는다.',
    phase2Line: '「…재미있군. 이번에는 내가 직접 나서지.」',
    minions: ['black_knight', 'fire_imp'],
    lore: '한때 에테리아를 지키던 성기사단장. 성배의 힘을 탐해 스스로 성배를 부수고 어둠의 군주가 되었다.'
  }
};

/* ---------------------------------------------------------------
 * 퀘스트
 * --------------------------------------------------------------- */
RPG.QUESTS = {
  main: {
    id: 'main', title: '잔불의 성배', type: 'main',
    steps: [
      { id: 'talk_elder', text: '여명의 마을 — 촌장 엘드린과 대화하기' },
      { id: 'shard_forest', text: '속삭임의 숲 — 숲의 수호자를 쓰러뜨리고 성배 조각 회수' },
      { id: 'shard_catacombs', text: '가라앉은 지하묘지 — 묘지의 골렘을 쓰러뜨리고 성배 조각 회수' },
      { id: 'shard_citadel', text: '흑요석 성채 — 제단에서 마지막 성배 조각 찾기' },
      { id: 'seal', text: '옥좌의 봉인 — 세 조각으로 봉인문 열기' },
      { id: 'malachai', text: '타락한 군주 말라카이 처치' }
    ]
  },
  goblin: { id: 'goblin', title: '보른의 부탁', type: 'side', giver: 'boren', desc: '속삭임의 숲의 고블린 5마리 처치', goal: { type: 'kill', enemy: 'goblin', count: 5 }, reward: { gold: 90, potions: { pot_hp: 2 } } },
  herb: { id: 'herb', title: '리아나의 약초', type: 'side', giver: 'liana', desc: '숲 슬라임 3마리 처치', goal: { type: 'kill', enemy: 'slime', count: 3 }, reward: { gold: 60, potions: { pot_mp: 2 } } }
};

/* ---------------------------------------------------------------
 * NPC
 * --------------------------------------------------------------- */
RPG.NPCS = {
  elder: { id: 'elder', name: '촌장 엘드린', title: '여명의 마을 촌장', sprite: 'npc_elder' },
  boren: { id: 'boren', name: '대장장이 보른', title: '대장간 주인', sprite: 'npc_boren' },
  liana: { id: 'liana', name: '치유사 리아나', title: '치유사의 오두막', sprite: 'npc_liana' }
};

/* ---------------------------------------------------------------
 * 지역 타일맵 (40x26, 48x36, 48x36, 44x36)
 *  '.' 바닥  ',' 바닥 변형  '=' 길/돌길  '#' 벽/수풀 경계  'T' 나무/거목(고체)
 *  'r' 바위/비석(고체)  'p' 기둥(고체)  'g' 덤불  'f' 꽃/버섯(장식)  's' 석판 바닥  'x' 균열 바닥
 *  'W' 물(고체)  'B' 다리  'L' 용암(고체)
 * --------------------------------------------------------------- */
RPG.MAPS = {
  /* ===================== 여명의 마을 ===================== */
  village: {
    id: 'village', name: '여명의 마을', en: 'Dawnveil Village', theme: 'village', music: 'village',
    darkness: 0.20, tint: '#160f2e', ambient: 'fireflies', vignette: 0.30,
    w: 40, h: 26,
    rows: [
      '########################################',
      '########################################',
      '##....g..........,,.gg................##',
      '##g..T..g....T.............T.......T..##',
      '##.T.......T.............Tg.,.........##',
      '##......g....g............g...........##',
      '##............g.....................T.##',
      '##............r....==............,....##',
      '##.............g.g.==................g##',
      '##........g...T....==.,...T...==.T..T.##',
      '##,T..==....T......==......T..==......##',
      '##....==...g...==========.....==......##',
      '##....====================..==========##',
      '##....====================..==========##',
      '##.Tr...g.g..,.==========.......g.....##',
      '##g....g...r..T==========.........T...##',
      '##.f..........,==========.r....,.r...r##',
      '##...........T....===....T........,...##',
      '##g...........g...===......WWWBBWWWW..##',
      '##................===.r....WWWBBWWWW..##',
      '##.T...==============......WWWBBWWWWT.##',
      '##..g..==============......WWWBBWWWWT.##',
      '##..........T.......==========,f......##',
      '##g...........f.......T...T.......T...##',
      '########################################',
      '########################################'
    ],
    spawns: { default: [19.5, 15.4], fromForest: [33.6, 13.5] },
    portals: [
      { id: 'to_forest', x: 36.5, y: 13.7, to: 'forest', spawn: 'fromVillage', label: '속삭임의 숲', dir: 'up' }
    ],
    buildings: [
      { id: 'house_elder', style: 'elder', tx: 16, ty: 3, tw: 8, th: 4 },
      { id: 'forge', style: 'forge', tx: 4, ty: 6, tw: 6, th: 4 },
      { id: 'hut_healer', style: 'healer', tx: 28, ty: 5, tw: 5, th: 4 },
      { id: 'inn', style: 'inn', tx: 4, ty: 16, tw: 7, th: 4, interact: { type: 'inn', x: 7.5, y: 20.4, label: '여관에서 휴식' } }
    ],
    decor: [
      { type: 'runeslab', x: 19.5, y: 13.2 },
      { type: 'flag', x: 16.8, y: 11.4, banner: '#7a2a3a' }, { type: 'flag', x: 22.2, y: 11.4, banner: '#2a4a7a' },
      { type: 'crystal', x: 29.2, y: 15.3 }, { type: 'crystal', x: 24.8, y: 9.8 },
      { type: 'brokestatue', x: 11.6, y: 14.5 }, { type: 'brazier', x: 17.2, y: 16.6 }, { type: 'brazier', x: 21.8, y: 16.6 }
    ],
    objects: [
      { type: 'npc', id: 'elder', x: 19.5, y: 8.3 },
      { type: 'npc', id: 'boren', x: 6.6, y: 10.5 },
      { type: 'npc', id: 'liana', x: 30.5, y: 9.6 },
      { type: 'spring', id: 'spring', x: 27.0, y: 13.5 },
      { type: 'campfire', id: 'campfire', x: 22.5, y: 14.3 },
      { type: 'lorestone', id: 'v_l1', x: 29.5, y: 16.6 },
      { type: 'lorestone', id: 'v_l2', x: 12.5, y: 19.2 },
      { type: 'chest', id: 'v_1', x: 15.5, y: 22.1, loot: { gold: 40, potions: { pot_hp: 1 } } },
      { type: 'lamp', x: 16.4, y: 11.5 }, { type: 'lamp', x: 23.6, y: 11.5 },
      { type: 'lamp', x: 16.4, y: 16.5 }, { type: 'lamp', x: 23.6, y: 16.5 },
      { type: 'lamp', x: 29.6, y: 14.0 }, { type: 'lamp', x: 33.6, y: 14.0 },
      { type: 'sign', x: 33.6, y: 14.7, text: '동쪽으로 이어지는 숲길 — 속삭임의 숲' },
      { type: 'barrel', x: 5.0, y: 11.2 }, { type: 'barrel', x: 8.4, y: 11.2 }
    ],
    enemies: [],
    boss: null
  },

  /* ===================== 속삭임의 숲 ===================== */
  forest: {
    id: 'forest', name: '속삭임의 숲', en: 'Whispering Forest', theme: 'forest', music: 'forest',
    darkness: 0.42, tint: '#06142a', ambient: 'leaves', vignette: 0.42,
    w: 48, h: 36,
    rows: [
      '################################################',
      '################################################',
      '##..T...T....r.T...T.......g...T....T..T.T.T..##',
      '##...........T..............f.....T...T.......##',
      '##.............T.....sssssss..T........T....Tg##',
      '##..................sssssssssf.....T...g.....T##',
      '##..===============sssssssssss,..Tr.....T.....##',
      '##..===============sssssssssss....r,T........T##',
      '##.................ssss==sssss......WW..g..T..##',
      '##.T......T.....T..ssss==sssss...T..WW........##',
      '##.......g..T..g....sss==ssss..T..T.WW........##',
      '##...T...T.T.........ss==sss..T..f..WW........##',
      '##........T....T.......==..g.T......WW.......T##',
      '##....Tg...............==...........WW....==..##',
      '##.T.T........T.==================..WWT...==.T##',
      '##T.....T..T....==================..WW....==..##',
      '##.gTf....T....====.............==..WWT...==..##',
      '##.....T.T.....====..T..........==.fWW.T..==..##',
      '##.........T...====..g,......T..==.TWWT...==..##',
      '##.....T....T...==....T..T...r..==..WW....==.g##',
      '##.T............==..........T.T.==..WW....==.T##',
      '##..............==...T........g.==..WW....==..##',
      '##..==============..T...T.....T.====BB======.T##',
      '##..==============.T...T.T...T..====BB======..##',
      '##.............=......T....T........WW........##',
      '##........T....=.T.....T.........T.TWW..g....T##',
      '##....fT.......=..............T.....WW........##',
      '##.T........g..=.T.......T.T.....T..WWT..g...T##',
      '##.............=....................WW..T...T.##',
      '##..T..........=============........WW..f.g..T##',
      '##Tr,T.........=============........WWg.......##',
      '##.r....T....g..............T.......WW...T....##',
      '##....T..........T....T...T....T....WW......T.##',
      '##..r..Tf...T........T...T.T........WW....T...##',
      '################################################',
      '################################################'
    ],
    spawns: { fromVillage: [6.6, 22.8], fromCatacombs: [7.0, 6.8] },
    portals: [
      { id: 'to_village', x: 4.6, y: 23.4, to: 'village', spawn: 'fromForest', label: '여명의 마을', dir: 'left' },
      { id: 'to_catacombs', x: 4.6, y: 7.4, to: 'catacombs', spawn: 'fromForest', label: '가라앉은 지하묘지', dir: 'left' }
    ],
    buildings: [],
    decor: [
      { type: 'crystal', x: 21.5, y: 16.6 }, { type: 'crystal', x: 38.6, y: 24.6 },
      { type: 'brokestatue', x: 8.6, y: 25.5 }, { type: 'flag', x: 29.4, y: 22.5, banner: '#2f6a4a' },
      { type: 'brazier', x: 22.6, y: 14.2 }
    ],
    objects: [
      { type: 'shrine', id: 'forest_shrine', x: 25.5, y: 16.9 },
      { type: 'lorestone', id: 'f_l1', x: 8.5, y: 21.4 },
      { type: 'lorestone', id: 'f_l2', x: 31.5, y: 17.4 },
      { type: 'lorestone', id: 'f_l3', x: 41.4, y: 11.5 },
      { type: 'runeswitch', id: 'forest_rune', x: 40.5, y: 30.5 },
      { type: 'chest', id: 'f_secret', x: 42.6, y: 30.5, secret: 'forest_rune', loot: { gold: 120, item: 'rel_rune' } },
      { type: 'chest', id: 'f_1', x: 9.5, y: 30.7, loot: { gold: 40, potions: { pot_hp: 1 } } },
      { type: 'chest', id: 'f_2', x: 32.5, y: 31.5, loot: { gold: 55, item: 'rel_2' } },
      { type: 'chest', id: 'f_3', x: 44.4, y: 10.9, loot: { gold: 70, potions: { pot_hp: 1, pot_mp: 1 } } },
      { type: 'barrel', x: 15.4, y: 15.0 }, { type: 'barrel', x: 33.6, y: 16.0 }
    ],
    enemies: [
      { type: 'slime', x: 10.5, y: 20.5 }, { type: 'slime', x: 20.5, y: 20.5 }, { type: 'slime', x: 13.5, y: 26.5 },
      { type: 'slime', x: 31.5, y: 28.5 }, { type: 'slime', x: 41.5, y: 18.5 },
      { type: 'goblin', x: 11.5, y: 17.5 }, { type: 'goblin', x: 22.5, y: 18.5 }, { type: 'goblin', x: 29.5, y: 13.5 }, { type: 'goblin', x: 20.5, y: 28.5 },
      { type: 'forest_spirit', x: 13.5, y: 31.5 }, { type: 'forest_spirit', x: 44.0, y: 13.5 }, { type: 'forest_spirit', x: 34.5, y: 29.5 }
    ],
    boss: { id: 'forest_guardian', x: 24.5, y: 8.2, trigger: { x: 19, y: 4, w: 11, h: 8 }, arena: { x: 16.5, y: 2.5, w: 15, h: 10.5 } }
  },

  /* ===================== 가라앉은 지하묘지 ===================== */
  catacombs: {
    id: 'catacombs', name: '가라앉은 지하묘지', en: 'Sunken Catacombs', theme: 'catacombs', music: 'catacombs',
    darkness: 0.88, tint: '#04040c', ambient: 'dust', vignette: 0.55, torches: true,
    w: 48, h: 36,
    rows: [
      '################################################',
      '################################################',
      '################################################',
      '################################################',
      '################################################',
      '################################################',
      '################################################',
      '################################################',
      '##################ssssssssssxssxsss#############',
      '#####xsssfxss#####xssssxssssssxssss#############',
      '#####srsrsrxs#####sspsssssssxxsspss#############',
      '#####ssssssss#####ssssxxsssssssssss#############',
      '#####ssssssxssssxssssxsssssssssxsss#############',
      '#####sssssssssxsfxssssssssxxxxsfssx#############',
      '#####ssssssss#####sxpsssxsxssssspxs#############',
      '#####ssssssxs#####sssssssxsssssxxxs#############',
      '#####srsxsrss#####ssxsssssssssssxss#############',
      '#####ssssssss############sss####################',
      '#####sssssxss############sss####################',
      '#########################xss####################',
      '#########################ssx####################',
      '#########################sss####################',
      '#########################sss####################',
      '#########################ssf####################',
      '####################ssssssfssss,ss####ssssxsssx#',
      '####################sxsssxsxssssxs####spxssspss#',
      '####################sspsxssssxspss####sssssssxx#',
      '####ssssxxss########ssxssssssxssxs####sssssssss#',
      '####ssssssfs########sssxssssssssssssssssxsssssx#',
      '####xssxssxs########ss,xsssssssssssssxssssssssx#',
      '####sssssssssxssssssssssssssssssxssssssssssssss#',
      '####ssssxssxssxssssssspssssfssspss####sssxsssss#',
      '####sxsssssx########sxsssssxssxsss####spxssspsx#',
      '####ssssssxs########sssssssssxsxss####sssxsssss#',
      '################################################',
      '################################################'
    ],
    spawns: { fromForest: [6.6, 30.8], fromCitadel: [43.2, 29.5] },
    portals: [
      { id: 'to_forest', x: 4.4, y: 31.4, to: 'forest', spawn: 'fromCatacombs', label: '속삭임의 숲', dir: 'left' },
      { id: 'to_citadel', x: 46.3, y: 29.9, to: 'citadel', spawn: 'fromCatacombs', label: '흑요석 성채', dir: 'right' }
    ],
    buildings: [],
    decor: [
      { type: 'sarcophagus', x: 6.4, y: 12.4 }, { type: 'sarcophagus', x: 28.6, y: 13.5 },
      { type: 'sarcophagus', x: 5.4, y: 31.5 }, { type: 'soulfire', x: 21.2, y: 24.4 }, { type: 'soulfire', x: 33.2, y: 24.4 },
      { type: 'brokestatue', x: 33.4, y: 11.4 }
    ],
    objects: [
      { type: 'shrine', id: 'catacomb_shrine', x: 6.0, y: 28.9 },
      { type: 'lorestone', id: 'c_l1', x: 9.5, y: 28.4 },
      { type: 'lorestone', id: 'c_l2', x: 8.5, y: 12.5 },
      { type: 'lorestone', id: 'c_l3', x: 31.5, y: 11.5 },
      { type: 'runeswitch', id: 'catacomb_rune', x: 10.5, y: 11.5 },
      { type: 'chest', id: 'c_secret', x: 9.5, y: 17.6, secret: 'catacomb_rune', loot: { gold: 150, item: 'rel_soul', blessing: 1 } },
      { type: 'chest', id: 'c_1', x: 33.5, y: 15.7, loot: { gold: 60, potions: { pot_mp: 2 } } },
      { type: 'chest', id: 'c_2', x: 6.5, y: 17.7, loot: { gold: 80, item: 'rel_4' } },
      { type: 'chest', id: 'c_3', x: 32.5, y: 32.7, loot: { gold: 90, potions: { pot_hp: 2 } } },
      { type: 'jar', id: 'jar_1', x: 21.5, y: 25.7 }, { type: 'jar', id: 'jar_2', x: 23.5, y: 25.7 },
      { type: 'jar', id: 'jar_3', x: 32.5, y: 25.7 }, { type: 'jar', id: 'jar_4', x: 30.5, y: 32.7 },
      { type: 'jar', id: 'jar_5', x: 21.5, y: 32.7 }, { type: 'jar', id: 'jar_6', x: 28.5, y: 25.7 },
      { type: 'jar', id: 'jar_7', x: 19.5, y: 9.7 }, { type: 'jar', id: 'jar_8', x: 33.5, y: 9.7 },
      { type: 'jar', id: 'jar_9', x: 26.5, y: 15.7 }, { type: 'jar', id: 'jar_10', x: 11.5, y: 17.7 }
    ],
    enemies: [
      { type: 'skeleton', x: 24.5, y: 28.5 }, { type: 'skeleton', x: 29.5, y: 31.5 }, { type: 'skeleton', x: 22.5, y: 12.5 },
      { type: 'skeleton', x: 30.5, y: 12.5 }, { type: 'skeleton', x: 10.5, y: 15.5 }, { type: 'skeleton', x: 7.5, y: 14.5 },
      { type: 'skeleton', x: 16.5, y: 30.6 },
      { type: 'skeleton_archer', x: 32.5, y: 26.5 }, { type: 'skeleton_archer', x: 24.5, y: 9.5 }, { type: 'skeleton_archer', x: 9.5, y: 12.5 },
      { type: 'necromancer', x: 27.5, y: 26.5 }, { type: 'necromancer', x: 31.5, y: 14.5 }
    ],
    boss: { id: 'catacomb_golem', x: 42.5, y: 29.5, trigger: { x: 38, y: 24, w: 9, h: 10 }, arena: { x: 37, y: 23, w: 11, h: 12 } }
  },

  /* ===================== 흑요석 성채 ===================== */
  citadel: {
    id: 'citadel', name: '흑요석 성채', en: 'Obsidian Citadel', theme: 'citadel', music: 'citadel',
    darkness: 0.74, tint: '#0a0308', ambient: 'embers', vignette: 0.5, torches: true,
    w: 44, h: 36,
    rows: [
      '############################################',
      '############################################',
      '############sssfsssssssssssssss,s###########',
      '############sLLsss,,sssssssss,LLs###########',
      '############sLLsssss,s,ssssfssLLs###########',
      '############,sss,p,ssssssssp,ssss###########',
      '############sLLss,sss,ssssssssLLs###########',
      '############sLLsssss,ssssss,ssLLs###########',
      '############,sssss,,sss,sssssss,,###########',
      '#####################sss####################',
      '#####################sss####################',
      '###########sss,ss,sssfsss,,sssss,s##########',
      '###########ssLLLsss,sssss,ssssss,s##########',
      '###########ssLLLssssssssss,sss,sss##########',
      '###########ssf,sspss,sssssspsssfss##########',
      '###########ssssssssssssssssssss,,s##########',
      '###########ssssssssss,ss,s,ssLLLss##########',
      '###########s,,sssss,sssssssssLLLss##########',
      '###########s,sssssssssssssss,sssss##########',
      '####################sss#####################',
      '####################sss#####################',
      '####################,ss#####################',
      '####################sss#####################',
      '####################sss#####################',
      '##########sssssssssssssssssssssssss#########',
      '##########,ssss,ssssssssLLsssssssss#########',
      '##########ssp,ssssss,ss,LL,ssssspss#########',
      '###,sssssssssssLLL,ssssss,ssss,ssss#########',
      '###s,sssssfssssLLLss,,ssss,sssss,ss#########',
      '###ssssssf,sssssssfss,sss,ssfssssss#########',
      '###,ssssssss,ssssssssss,ssLLLLsssss#########',
      '###,ss,,sssspsss,s,,ss,,ssLLLLsspss#########',
      '###sss,sssss,ssssssssssssssssssssss#########',
      '###ssssssssssssssssssssssssss,,,sss#########',
      '############################################',
      '############################################'
    ],
    spawns: { fromCatacombs: [6.6, 31.0] },
    portals: [
      { id: 'to_catacombs', x: 4.3, y: 31.4, to: 'catacombs', spawn: 'fromCitadel', label: '가라앉은 지하묘지', dir: 'left' }
    ],
    buildings: [],
    decor: [
      { type: 'brazier', x: 17.6, y: 12.8, hue: 'red' }, { type: 'brazier', x: 27.4, y: 12.8, hue: 'red' },
      { type: 'floatdebris', x: 18.5, y: 13.6 }, { type: 'floatdebris', x: 26.4, y: 15.4 }, { type: 'floatdebris', x: 20.5, y: 27.6 },
      { type: 'brokestatue', x: 30.5, y: 27.5 }, { type: 'flag', x: 20.5, y: 11.4, banner: '#7a1a2a' }, { type: 'flag', x: 24.6, y: 11.4, banner: '#7a1a2a' }
    ],
    objects: [
      { type: 'shrine', id: 'citadel_shrine', x: 6.2, y: 28.6 },
      { type: 'lorestone', id: 'k_l1', x: 16.5, y: 16.6 },
      { type: 'lorestone', id: 'k_l2', x: 30.4, y: 14.6 },
      { type: 'shard_altar', id: 'citadel_altar', x: 22.5, y: 12.9 },
      { type: 'seal', id: 'throne_seal', x: 22.5, y: 10.9 },
      { type: 'throne', id: 'throne', x: 22.5, y: 2.95 },
      { type: 'chest', id: 'k_1', x: 33.5, y: 25.7, loot: { gold: 120, potions: { pot_hp: 2, pot_mp: 1 } } },
      { type: 'chest', id: 'k_2', x: 12.5, y: 17.7, loot: { gold: 100, item: 'rel_3' } }
    ],
    enemies: [
      { type: 'black_knight', x: 15.5, y: 30.5 }, { type: 'black_knight', x: 27.5, y: 25.5 }, { type: 'black_knight', x: 31.5, y: 31.5 },
      { type: 'fire_imp', x: 13.5, y: 25.5 }, { type: 'fire_imp', x: 23.5, y: 31.5 }, { type: 'fire_imp', x: 30.5, y: 28.5 }, { type: 'fire_imp', x: 19.5, y: 25.5 },
      { type: 'fire_imp', x: 15.5, y: 15.5 }, { type: 'fire_imp', x: 29.5, y: 12.5 }, { type: 'fire_imp', x: 26.5, y: 16.5 }, { type: 'fire_imp', x: 19.5, y: 12.5 }
    ],
    boss: { id: 'malachai', x: 22.5, y: 5.4, trigger: { x: 12, y: 2, w: 21, h: 7 }, arena: { x: 11.5, y: 1.5, w: 22, h: 8 } }
  }
};

RPG.AREA_ORDER = ['village', 'forest', 'catacombs', 'citadel'];
RPG.AREA_SUBTITLE = {
  village: '잔불이 잠든 평화로운 초원 마을',
  forest: '달빛 아래 속삭이는 뒤틀린 숲',
  catacombs: '횃불만이 길을 밝히는 가라앉은 묘역',
  citadel: '용암이 솟는 흑요석의 요새'
};

/* ---------------------------------------------------------------
 * 고대 룬 비석 — 4개 지역 10개 (첫 해독 시 XP·골드·기록)
 * --------------------------------------------------------------- */
RPG.LORE = {
  v_l1: { id: 'v_l1', area: 'village', title: '잔불의 맹세', reward: { xp: 25, gold: 15 }, text: '「성배가 빛나던 시절, 여명의 마을 사람들은 매 저녁 첫 잔불 앞에 맹세를 새겼다.\n— 꺼지지 않는 불은 혼자 타지 않는다.」\n\n광장 한가운데의 룬 문양은 그 맹세가 남긴 가장 오래된 흔적이다. 잔불은 지금도 그 자리를 지키고 있다.' },
  v_l2: { id: 'v_l2', area: 'village', title: '잊힌 순례길', reward: { xp: 25, gold: 15 }, text: '「북쪽의 흑요석 성채가 세워지기 전, 이 길은 왕국의 순례자들이 성배를 뵙기 위해 걸었던 길이었다.」\n\n이제 성채에는 용암이 솟고, 순례길의 끝에는 어둠이 앉았다. 그러나 길은 아직 누군가의 발걸음을 기다린다.' },
  f_l1: { id: 'f_l1', area: 'forest', title: '속삭이는 나무들의 노래', reward: { xp: 35, gold: 20 }, text: '「맞잡은 두 손을 놓지 않는 한, 숲은 길을 잃은 이를 삼키지 않는다.」\n\n숲의 나무들은 성배가 부서진 날 밤부터 서로에게 속삭이기 시작했다. 잔불의 조각이 숲 깊은 곳에 떨어졌다는 이야기를 나누는 것이다.' },
  f_l2: { id: 'f_l2', area: 'forest', title: '숲의 수호자', reward: { xp: 35, gold: 20 }, text: '「뿌리 깊은 자가 성배의 조각을 삼켰다. 빛은 독이 되어 그를 뒤틀었고, 이제 그는 자신이 지키던 숲을 등지고 공터를 지킨다.」\n\n조각은 그를 타락시켰지만 아직 그의 몸속에서 맥동하고 있다. 그를 해방하는 것이 곧 조각을 되찾는 길이다.' },
  f_l3: { id: 'f_l3', area: 'forest', title: '뒤틀린 뿌리의 근원', reward: { xp: 35, gold: 20 }, text: '「성배의 잔불이 땅에 스민 곳마다 뿌리가 뒤집혔고, 그 그늘에서 슬라임과 정령이 태어났다.」\n\n동쪽 깊은 숲에 숨은 룬 횃불을 켜면, 잊혀진 봉인이 풀려 숨겨진 보물이 모습을 드러낸다고 전해진다.' },
  c_l1: { id: 'c_l1', area: 'catacombs', title: '가라앉은 왕가의 묘역', reward: { xp: 45, gold: 25 }, text: '「에테리아의 옛 왕들은 성배의 조각 곁에 잠들기를 원했다. 그러나 성배가 부서지자 땅이 내려앉아, 묘역은 통째로 어둠 아래로 가라앉았다.」\n\n횃불이 닿지 않는 곳에서는 푸른 혼불만이 길을 가리킨다. 그 빛을 따르는 자는 망자의 노래를 듣게 된다.' },
  c_l2: { id: 'c_l2', area: 'catacombs', title: '네크로맨서의 속삭임', reward: { xp: 45, gold: 25 }, text: '「성배의 파편에 닿은 술사는 죽은 이의 속삭임을 듣고, 그 말을 따르기 시작했다. 그들은 잠든 왕의 군대를 다시 일으키려 한다.」\n\n북서쪽 묘실에는 고대 룬의 소원을 듣는 돌 · 룬 횃불이 잠들어 있다. 불을 밝히면 봉인된 등불이 깨어난다.' },
  c_l3: { id: 'c_l3', area: 'catacombs', title: '묘지의 골렘', reward: { xp: 45, gold: 25 }, text: '「고대의 돌이 깨어날 때, 성배의 조각이 다시 세상에 모습을 드러낸다.」\n\n동쪽 묘실의 거상은 당대 최고의 석공이 왕명으로 빚은 파수꾼이다. 뱃속에 두 번째 조각을 품은 채, 오랜 세월 자신을 쓰러뜨리는 이가 나타나기를 기다린다.' },
  k_l1: { id: 'k_l1', area: 'citadel', title: '말라카이의 배신', reward: { xp: 60, gold: 35 }, text: '「성기사단장 말라카이는 왕국의 방패였다. 그러나 성배의 빛이 자신을 거부하자, 그는 빛을 부수어 스스로의 것으로 만들었다.」\n\n흑요석 성채의 옥좌는 그의 배신이 응고된 자리다. 그 뒤로 흐르는 용암은 어느 봄에도 식지 않는다.' },
  k_l2: { id: 'k_l2', area: 'citadel', title: '잔불의 성배, 그 너머', reward: { xp: 60, gold: 35 }, text: '「성배는 힘을 담는 그릇이 아니다. 세 조각이 하나가 될 때, 잔불은 다시 사람들의 곁으로 돌아온다.」\n\n세 조각이 모두 모이면 옥좌의 봉인이 풀릴 것이다. 그리고 그 너머에서 타락한 군주가 기다리고 있다.' }
};

/* ---------------------------------------------------------------
 * 잔불의 축복 — 레벨업·성배 조각 획득 시 3장 중 택 1 (중복 시 Lv.2/3 강화)
 * --------------------------------------------------------------- */
RPG.BLESSINGS = [
  { id: 'thunder', name: '번개 연쇄', en: 'Chain Thunder', color: '#8fb8ff', maxLv: 3, desc: (lv) => '공격 명중 시 ' + (20 + 12 * lv) + '% 확률로 번개가 튀어 근처 적에게 공격력의 ' + (50 * lv) + '% 피해를 준다.' },
  { id: 'ember_lifesteal', name: '잔불의 흡혈', en: 'Ember Leech', color: '#ff9a5a', maxLv: 3, desc: (lv) => '적 처치 시 최대 HP의 ' + (4 * lv) + '%를 회복하고, 가한 피해의 ' + (6 * lv) + '%를 흡수한다.' },
  { id: 'frost_armor', name: '서리 갑옷', en: 'Frost Mantle', color: '#9fe4ff', maxLv: 3, desc: (lv) => '받는 피해 ' + (8 * lv) + '% 감소. 피격 시 주위 적을 ' + (1 + 0.4 * lv).toFixed(1) + '초 둔화시킨다.' },
  { id: 'wind_step', name: '질풍의 발걸음', en: 'Gale Step', color: '#a8f0c8', maxLv: 3, desc: (lv) => '이동속도 +' + (8 * lv) + '%, 회피 구르기 재사용 대기 −' + (15 * lv) + '%.' },
  { id: 'sun_flash', name: '태양의 섬광', en: 'Solar Flash', color: '#ffe08a', maxLv: 3, desc: (lv) => '스킬 사용 시 ' + (20 * lv) + '% 확률로 주변에 황금 섬광이 터져 적을 기절시킨다.' },
  { id: 'deadly_strike', name: '치명적 일격', en: 'Killing Edge', color: '#ff6a7a', maxLv: 3, desc: (lv) => '치명타 확률 +' + (6 * lv) + '%, 치명타 피해 +' + (15 * lv) + '%.' },
  { id: 'aether_spring', name: '에테르 샘', en: 'Aether Spring', color: '#7fd0ff', maxLv: 3, desc: (lv) => '최대 MP +' + (15 * lv) + ', MP 재생 +' + (25 * lv) + '%.' },
  { id: 'guardian_aegis', name: '수호자의 가호', en: "Guardian's Aegis", color: '#e8c15a', maxLv: 3, desc: (lv) => '최대 HP +' + (20 * lv) + ', 방어력 +' + (3 * lv) + ', 피격 후 무적 시간이 길어진다.' },
  { id: 'storm_echo', name: '폭풍의 메아리', en: 'Storm Echo', color: '#c8b0ff', maxLv: 3, desc: (lv) => '스킬 사용 후 ' + (20 * lv) + '% 확률로 재사용 대기 시간의 60%를 되돌려받는다.' },
  { id: 'ember_aura', name: '잔불의 오라', en: 'Ember Aura', color: '#ffb04a', maxLv: 3, desc: (lv) => '주위 적에게 초당 공격력의 ' + (35 * lv) + '% 지속 피해를 입힌다.' },
  { id: 'star_of_fortune', name: '행운의 별', en: 'Star of Fortune', color: '#ffe9a8', maxLv: 3, desc: (lv) => '경험치와 골드 획득량 +' + (15 * lv) + '%.' },
  { id: 'battle_trance', name: '전투의 몰입', en: 'Battle Trance', color: '#ffd0a0', maxLv: 3, desc: (lv) => '콤보 5마다 공격력 +' + (3 * lv) + '% (최대 4중첩).' }
];
RPG.BLESSING_BY_ID = {};
for (const b of RPG.BLESSINGS) RPG.BLESSING_BY_ID[b.id] = b;

/* ---------------------------------------------------------------
 * 업적 배지
 * --------------------------------------------------------------- */
RPG.ACHIEVEMENTS = [
  { id: 'first_dodge', name: '바람을 가르는 자', desc: '저스트 회피 성공', icon: '✦' },
  { id: 'dodge_master', name: '간발의 춤', desc: '저스트 회피 10회 달성', icon: '✧' },
  { id: 'first_lore', name: '룬의 해독자', desc: '고대 룬 비석 첫 해독', icon: '◆' },
  { id: 'lore_5', name: '고대의 기록자', desc: '고대 룬 비석 5개 해독', icon: '❖' },
  { id: 'lore_all', name: '에테리아의 현자', desc: '고대 룬 비석 10개 모두 해독', icon: '☼' },
  { id: 'first_blessing', name: '잔불의 축복', desc: '축복 카드 첫 획득', icon: '✹' },
  { id: 'bless_5', name: '축복의 계승자', desc: '축복 5회 획득', icon: '✺' },
  { id: 'secret_forest', name: '숨겨진 불씨', desc: '속삭임의 숲의 비밀 발견', icon: '◇' },
  { id: 'secret_catacombs', name: '봉인된 등불', desc: '가라앉은 지하묘지의 비밀 발견', icon: '◈' },
  { id: 'boss_guardian', name: '숲의 해방자', desc: '숲의 수호자 처치', icon: '†' },
  { id: 'boss_golem', name: '묘지의 정화자', desc: '묘지의 골렘 처치', icon: '†' },
  { id: 'boss_malachai', name: '잔불의 성배', desc: '타락한 군주 말라카이 처치', icon: '♛' },
  { id: 'combo_10', name: '폭풍의 칼날', desc: '10 콤보 달성', icon: '⚔' },
  { id: 'lumi_friend', name: '작은 잔불의 친구', desc: '잔불 정령 루미와 첫 대화', icon: '✶' }
];

/* 루미 대사 (지역 첫 진입 등) */
RPG.LUMI_LINES = {
  village: '나는 루미! 성배의 작은 잔불이야. 촌장님께 가 보자.',
  forest: '숲이 속삭여… 이 길 끝에서 뭔가 우릴 기다리고 있어.',
  catacombs: '쉿… 잠든 자들이 깨어나지 않도록 조용히 가자.',
  citadel: '뜨거워… 하지만 잔불은 여기까지 왔어. 같이 가.'
};
