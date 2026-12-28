/* =====================================================================
 * 에테리아 연대기: 잔불의 성배 — sprites.js (v2 · 하이판타지 아트 패스)
 * Canvas 절차 생성: 타일(4지역) · 캐릭터(호흡/걷기) · 몬스터 · 보스 · 오브젝트
 *                  · 랜드마크 소품 · 루미 · 아이콘 · 축복 문장. 외부 이미지 0.
 * 색 규칙: 순흑 외곽선 금지 — 배경보다 1~2톤 어두운 유색 선(남청/갈색/자주).
 *          그림자는 색상 이동(hue-shift): 초록→청록, 석재→자회색, 성채→마젠타.
 * ===================================================================== */
(function () {
  const RPG = window.RPG;
  const S = {};

  /* ---------- 유틸 ---------- */
  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function ctxOf(c) { const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return x; }
  function R(x, cx, cy, w, h, col) { x.fillStyle = col; x.fillRect(cx, cy, w, h); }
  function ell(x, cx, cy, rx, ry, col) { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); }
  function circ(x, cx, cy, r, col) { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); }
  function tri(x, x1, y1, x2, y2, x3, y3, col) { x.fillStyle = col; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.lineTo(x3, y3); x.closePath(); x.fill(); }
  function poly(x, pts, col) { x.fillStyle = col; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]); x.closePath(); x.fill(); }
  function line(x, x1, y1, x2, y2, col, w) { x.strokeStyle = col; x.lineWidth = w || 1; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); }
  function hx(hex, amt) { // 밝기 이동(+밝게/-어둡게) — hex 문자열
    let n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r + 255 * amt)));
    g = Math.max(0, Math.min(255, Math.round(g + 255 * amt)));
    b = Math.max(0, Math.min(255, Math.round(b + 255 * amt)));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function rng(seed) { let s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function mirror(src) { const c = cv(src.width, src.height), x = ctxOf(c); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c; }
  function outline(src, color, pad) {
    color = color || '#1b1b2e'; pad = pad === undefined ? 1 : pad;
    const w = src.width, h = src.height;
    const out = cv(w + pad * 2, h + pad * 2), x = ctxOf(out);
    const sil = cv(w, h), sx = ctxOf(sil);
    sx.drawImage(src, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = color; sx.fillRect(0, 0, w, h);
    for (let dy = -pad; dy <= pad; dy++) for (let dx = -pad; dx <= pad; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (Math.abs(dx) + Math.abs(dy) > pad + 1) continue;
      x.drawImage(sil, pad + dx, pad + dy);
    }
    x.drawImage(src, pad, pad);
    return out;
  }
  function contactShadow(c, cx, cy, rx, ry, a) { // 부드러운 타원형 접지 그림자
    const g = c.createRadialGradient(cx, cy, 1, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(7,10,20,' + (a === undefined ? 0.42 : a) + ')');
    g.addColorStop(0.6, 'rgba(7,10,20,' + ((a === undefined ? 0.42 : a) * 0.55) + ')');
    g.addColorStop(1, 'rgba(7,10,20,0)');
    c.save(); c.translate(cx, cy); c.scale(1, ry / Math.max(rx, ry)); c.translate(-cx, -cy);
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, Math.max(rx, ry), 0, Math.PI * 2); c.fill(); c.restore();
  }
  function glow(c, cx, cy, r, col, a) {
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, col.replace('ALPHA', (a === undefined ? 0.5 : a)));
    g.addColorStop(1, col.replace('ALPHA', 0));
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
  }
  const rgba = (r, g, b, a) => 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';

  /* =====================================================================
   * 캐릭터 (플레이어 3클래스 + NPC 3명) — 36x48, 발밑 y=46, 중심 x=18
   * ===================================================================== */
  const CHAR_SPECS = {
    paladin: {
      skin: '#f0c8a2', skinShade: '#c99a78', hair: '#d9b35a',
      armor: '#8e98ad', armorL: '#c3cbd9', armorD: '#59617a', trim: '#c9a24a', trimL: '#efd486',
      cape: '#28304d', capeD: '#1a2038', capeL: '#3d4a70', cloth: '#34406a',
      leg: '#3c4258', boot: '#2b2634', eye: '#2a2338', outline: '#1d2036', weapon: 'sword', shield: true
    },
    ranger: {
      skin: '#eec29a', skinShade: '#c4946e', hair: '#7a4b2c',
      hood: '#2f5c42', hoodL: '#4a8260', hoodD: '#1d3c2c', torso: '#6d4f33', torsoL: '#96704a', torsoD: '#46301f',
      trim: '#c09a58', cape: '#244a36', capeD: '#173124', leg: '#3f3427', boot: '#2a2118',
      eye: '#23302a', outline: '#17271f', weapon: 'bow'
    },
    mage: {
      skin: '#f2ccab', skinShade: '#c99f80', hair: '#cfc9ee',
      hat: '#3e3580', hatL: '#5d4fb0', hatD: '#27205a', robe: '#483d9a', robeL: '#6a5cc6', robeD: '#2c2568',
      trim: '#d9b55a', trimL: '#f3dc9a', cape: '#2a2460', capeD: '#1b1742', leg: '#312a66', boot: '#241f4c',
      eye: '#2a2342', outline: '#1c1836', weapon: 'staff'
    },
    npc_elder: {
      skin: '#eac3a1', skinShade: '#c29a78', hair: '#e6e2d8',
      robe: '#a9916a', robeL: '#cdb68a', robeD: '#756344', shawl: '#48624f', trim: '#c9a45a',
      leg: '#6b5a40', boot: '#3b2f21', eye: '#2c2438', outline: '#2a221c', weapon: 'elderstaff', beard: true
    },
    npc_boren: {
      skin: '#dfa77c', skinShade: '#b47c54', hair: '#7d3a2c',
      shirt: '#9a8a72', shirtD: '#6f6352', apron: '#5a3d2a', apronL: '#7e5940', apronD: '#3a2719',
      trim: '#b08a4a', leg: '#3b3328', boot: '#241c14', eye: '#2a1f1a', outline: '#241a14', weapon: 'hammer', wide: 2, beard: 'short'
    },
    npc_liana: {
      skin: '#f6d3b6', skinShade: '#d0a588', hair: '#e2c77a',
      robe: '#e2e8dd', robeL: '#f6faf2', robeD: '#aebcaa', trim: '#5f9a74', trimL: '#8bc4a0',
      leg: '#cdd8c9', boot: '#3d5a48', eye: '#2f3a32', outline: '#2c3a30', weapon: 'herb'
    }
  };

  function drawChar(sp, dir, f, idle) {
    const c = cv(36, 48), x = ctxOf(c);
    const cx = 18;
    const step = idle ? 0 : [0, 1, 0, -1][f];
    const breathe = idle ? (f === 1 ? -1 : 0) : ((f === 1 || f === 3) ? 1 : 0);
    const bob = idle ? breathe : (f === 1 || f === 3 ? 1 : 0);
    const walk = !idle;
    const wide = sp.wide || 0;
    const side = dir === 'side';
    const back = dir === 'up';
    const skin = sp.skin, skinD = sp.skinShade || hx(skin, -0.13);

    /* ---------- 접지 그림자(캐릭터 자체에도 은은히) ---------- */
    contactShadow(x, cx, 45, 10 + wide, 3.2, 0.34);

    /* ---------- 망토(뒤 자락) ---------- */
    if (sp.cape) {
      const sw = idle ? (f === 1 ? 1 : 0) : [0, 1, 0, -1][f];
      const top = 20 + bob;
      poly(x, [[cx - 8, top], [cx + 8, top], [cx + 11 + sw + wide, 40], [cx + 4 + sw, 42], [cx - 2 - sw, 41], [cx - 11 + sw - wide, 40]], sp.cape);
      poly(x, [[cx + 3, top], [cx + 8, top], [cx + 11 + sw + wide, 40], [cx + 5 + sw, 41]], sp.capeL || hx(sp.cape, 0.1));
      poly(x, [[cx - 8, top], [cx - 3, top], [cx - 6 + sw, 41], [cx - 11 + sw - wide, 40]], sp.capeD || hx(sp.cape, -0.1));
      if (walk && (f === 1 || f === 3)) R(x, cx + 6 + sw, 36, 2, 4, sp.capeD || hx(sp.cape, -0.1));
    }

    /* ---------- 다리 / 로브 자락 ---------- */
    const isRobe = sp.robe && !sp.leg;
    if (sp.robe) {
      const rw = 8 + wide;
      const sw = idle ? (f === 1 ? 1 : 0) : [0, 1, 0, -1][f];
      // 로브 스커트 (주름)
      poly(x, [[cx - 6, 29 + bob], [cx + 6, 29 + bob], [cx + rw + sw, 43], [cx - rw + sw, 43]], sp.robe);
      poly(x, [[cx - 6, 29 + bob], [cx - 2, 29 + bob], [cx - 4 + sw, 43], [cx - rw + sw, 43]], sp.robeD || hx(sp.robe, -0.14));
      poly(x, [[cx + 2, 29 + bob], [cx + 6, 29 + bob], [cx + rw + sw, 43], [cx + 3 + sw, 43]], sp.robeL || hx(sp.robe, 0.1));
      line(x, cx - 1 + sw, 33 + bob, cx - 2 + sw, 42, sp.robeD || hx(sp.robe, -0.18), 1);
      line(x, cx + 2 + sw, 33 + bob, cx + 3 + sw, 42, sp.robeD || hx(sp.robe, -0.18), 1);
      R(x, cx - rw + sw + 1, 42, rw * 2 - 2, 2, sp.trim || '#c9a45a');
      // 장식 띠
      R(x, cx - rw + sw + 2, 38, rw * 2 - 4, 1, sp.trimL || hx(sp.trim || '#c9a45a', 0.15));
      // 발끝
      R(x, cx - 4 + (walk ? step : 0), 44, 3, 2, sp.boot);
      R(x, cx + 2 - (walk ? step : 0), 44, 3, 2, sp.boot);
    } else if (side) {
      R(x, cx - 4 + step, 34, 4, 9, sp.leg); R(x, cx - 1 - step, 34, 4, 9, hx(sp.leg, -0.14));
      R(x, cx - 5 + step, 42, 6, 3, sp.boot); R(x, cx - 1 - step, 42, 6, 3, hx(sp.boot, -0.12));
    } else {
      R(x, cx - 5, 34, 4, 9, sp.leg); R(x, cx + 2, 34, 4, 9, hx(sp.leg, -0.16));
      R(x, cx - 5, 42 - Math.max(0, step), 4, 3, sp.boot); R(x, cx + 2, 42 + Math.max(0, -step), 4, 3, sp.boot);
    }

    /* ---------- 몸통 ---------- */
    const tw = 6 + wide, ty = 20 + bob;
    const torso = sp.armor || sp.torso || sp.robe || sp.shirt || '#6a6a7a';
    const torsoL = sp.armorL || sp.torsoL || sp.robeL || hx(torso, 0.16);
    const torsoD = sp.armorD || sp.torsoD || sp.shirtD || sp.robeD || hx(torso, -0.18);
    // 실루엣 (어깨가 둥글게)
    ell(x, cx, ty + 3, tw + 1, 4, torso);
    R(x, cx - tw, ty + 3, tw * 2, 11, torso);
    R(x, cx - tw, ty + 3, 2, 11, torsoL);
    R(x, cx + tw - 2, ty + 3, 2, 11, torsoD);
    // 벨트 / 장식
    R(x, cx - tw, 30 + bob, tw * 2, 2, sp.trim || '#b08a4a');
    R(x, cx - 1, 30 + bob, 3, 2, sp.trimL || hx(sp.trim || '#b08a4a', 0.2));

    if (sp.apron) { // 대장장이 앞치마
      R(x, cx - tw + 1, 23 + bob, tw * 2 - 2, 8, sp.apron);
      R(x, cx - tw + 2, 24 + bob, 2, 6, sp.apronL); R(x, cx + 1, 26 + bob, 2, 3, sp.apronD);
      R(x, cx - tw + 1, 22 + bob, tw * 2 - 2, 1, sp.apronD);
      line(x, cx - 4, 22 + bob, cx - 5, 19 + bob, sp.apronD, 1); line(x, cx + 4, 22 + bob, cx + 5, 19 + bob, sp.apronD, 1);
    }
    if (sp.shawl) { // 촌장 숄
      poly(x, [[cx - tw - 1, ty + 1], [cx + tw + 1, ty + 1], [cx + 4, ty + 7], [cx, ty + 9], [cx - 4, ty + 7]], sp.shawl);
      line(x, cx - tw, ty + 6, cx + tw, ty + 6, hx(sp.shawl, -0.14), 1);
    }
    if (sp.cloth) { // 성기사 휘장 천
      R(x, cx - 3, ty + 1, 6, 11, sp.cloth);
      R(x, cx - 2, ty + 2, 2, 9, hx(sp.cloth, 0.12));
      R(x, cx - 1, ty + 4, 2, 4, sp.trimL || '#efd486'); R(x, cx - 2, ty + 5, 4, 2, sp.trimL || '#efd486');
    }
    if (sp.robe && !sp.shawl && !sp.apron) { // 마법사 로브 상의 장식
      R(x, cx - 1, ty + 1, 2, 10, sp.trim); R(x, cx - 2, ty + 4, 4, 2, sp.trimL || sp.trim);
    }

    /* ---------- 팔 ---------- */
    const swing = walk ? (side ? 1 : step) : 0;
    const armCol = sp.armor || sp.torso || sp.robe || sp.shirt || '#6a6a7a', armL = torsoL, armD = torsoD;
    if (side) {
      R(x, cx - 4, ty + 2 - swing, 4, 8, armD); R(x, cx - 4, ty + 9 - swing, 4, 3, skinD);
      R(x, cx + 1, ty + 2 + swing, 4, 8, armCol); R(x, cx + 1, ty + 9 + swing, 4, 3, skin);
    } else {
      R(x, cx - tw - 3, ty + 2 + swing, 4, 8, armCol); R(x, cx - tw - 3, ty + 9 + swing, 4, 3, skin);
      R(x, cx + tw - 1, ty + 2 - swing, 4, 8, armD); R(x, cx + tw - 1, ty + 9 - swing, 4, 3, skinD);
    }

    /* ---------- 어깨갑옷(성기사) ---------- */
    if (sp.shield) {
      ell(x, cx - tw - 1, ty + 3, 5, 4, sp.armorL);
      ell(x, cx - tw - 1, ty + 4, 4, 2.4, sp.armor);
      line(x, cx - tw - 5, ty + 5, cx - tw + 3, ty + 5, sp.trim, 1);
      ell(x, cx + tw + 1, ty + 3, 5, 4, sp.armorD);
      ell(x, cx + tw + 1, ty + 3, 4, 2.4, sp.armor);
      line(x, cx + tw - 3, ty + 5, cx + tw + 5, ty + 5, sp.trim, 1);
    }

    /* ---------- 머리 ---------- */
    const hy = 8 + bob;
    if (sp.hat) {
      // 얼굴
      R(x, cx - 5, hy + 2, 10, 9, skin);
      R(x, cx + 3, hy + 2, 2, 9, skinD);
      if (back) { R(x, cx - 5, hy + 2, 10, 9, sp.hair); R(x, cx - 5, hy + 8, 10, 6, sp.hair); }
      else { R(x, cx - 5, hy + 7, 10, 4, sp.hair); R(x, cx - 6, hy + 6, 2, 8, sp.hair); R(x, cx + 4, hy + 6, 2, 8, sp.hair); }
      // 챙 (둥근)
      ell(x, cx, hy + 1, 12, 3.2, sp.hatD); ell(x, cx, hy, 11.5, 2.4, sp.hat); R(x, cx - 11, hy, 22, 1, sp.hatL);
      // 원뿔 (살짝 꺾인 첨탑)
      poly(x, [[cx - 6, hy], [cx + 6, hy], [cx + 2, hy - 7], [cx - 1, hy - 12], [cx - 4, hy - 3]], sp.hat);
      poly(x, [[cx - 6, hy], [cx - 1, hy], [cx - 4, hy - 3]], sp.hatL);
      poly(x, [[cx + 4, hy], [cx + 6, hy], [cx + 2, hy - 7]], sp.hatD);
      R(x, cx - 6, hy - 1, 12, 2, sp.trim); R(x, cx - 1, hy - 12, 2, 2, sp.trimL);
      circ(x, cx, hy - 13, 1.6, sp.trimL); // 별빛
      if (!back) { R(x, cx - 1, hy + 1, 2, 2, sp.trimL); }
    } else if (sp.hood) {
      // 후드 + 망토깃
      ell(x, cx, hy + 5, 8, 8.5, sp.hood);
      R(x, cx - 7, hy + 5, 14, 10, sp.hood);
      poly(x, [[cx - 8, hy + 8], [cx + 8, hy + 8], [cx + 11, hy + 15], [cx - 11, hy + 15]], sp.hood);
      ell(x, cx, hy + 4, 7, 5, sp.hoodL);
      if (!back) {
        ell(x, cx, hy + 5, 5, 5.5, sp.hoodD);
        R(x, cx - 4, hy + 2, 8, 8, skin);
        R(x, cx + 2, hy + 2, 2, 8, skinD);
        R(x, cx - 4, hy + 2, 8, 2, sp.hair);
        if (!side) { R(x, cx - 3, hy + 5, 2, 2, sp.eye); R(x, cx + 1, hy + 5, 2, 2, sp.eye); }
        else { R(x, cx + 1, hy + 5, 2, 2, sp.eye); }
        R(x, cx - 7, hy + 7, 3, 5, sp.hoodL); R(x, cx + 4, hy + 7, 3, 5, sp.hoodD);
      } else { poly(x, [[cx - 7, hy + 8], [cx + 7, hy + 8], [cx, hy + 16]], sp.hoodD); }
    } else {
      // 민머리 / 머리카락
      R(x, cx - 5, hy, 10, 10, skin);
      R(x, cx - 5, hy, 2, 10, skinD); R(x, cx + 3, hy, 2, 10, skinD);
      if (back) {
        R(x, cx - 5, hy, 10, 10, sp.hair);
        R(x, cx - 5, hy, 10, 2, hx(sp.hair, 0.12));
        if (sp.hairStyle === 'long' || sp.beard) R(x, cx - 5, hy + 6, 10, 10, sp.hair);
        if (sp.beard === 'short') R(x, cx - 4, hy + 5, 8, 4, sp.hair);
      } else {
        // 윗머리
        ell(x, cx, hy + 1, 6, 4, sp.hair);
        R(x, cx - 6, hy, 2, 6, sp.hair); R(x, cx + 4, hy, 2, 6, sp.hair);
        R(x, cx - 4, hy - 1, 5, 1, hx(sp.hair, 0.16));
        if (sp.hatL) R(x, cx - 5, hy, 10, 2, sp.hatL);
        if (sp.hairStyle === 'long' || sp.weapon === 'herb') { R(x, cx - 7, hy + 4, 3, 14, sp.hair); R(x, cx + 4, hy + 4, 3, 14, sp.hair); R(x, cx - 7, hy + 4, 1, 12, hx(sp.hair, -0.12)); }
        if (sp.beard === true) { // 촌장 수염
          poly(x, [[cx - 5, hy + 7], [cx + 5, hy + 7], [cx + 3, hy + 15], [cx, hy + 18], [cx - 3, hy + 15]], sp.hair);
          R(x, cx - 4, hy + 8, 8, 2, hx(sp.hair, -0.08));
          line(x, cx, hy + 8, cx, hy + 15, hx(sp.hair, -0.14), 1);
        } else if (sp.beard === 'short') {
          R(x, cx - 4, hy + 8, 8, 3, sp.hair); R(x, cx - 3, hy + 10, 6, 2, hx(sp.hair, -0.1));
        }
        // 눈썹/이마
        R(x, cx - 4, hy + 3, 8, 1, hx(sp.hair, -0.05));
        if (sp.weapon === 'herb') { // 화관
          const fl = ['#e58aa8', '#f3e2a0', '#f4f0e4', '#c79ae0'];
          for (let i = 0; i < 5; i++) { const fx = cx - 6 + i * 3; R(x, fx, hy - 2 + (i % 2), 2, 2, fl[i % 4]); R(x, fx, hy - 1, 1, 1, '#fff7d6'); }
          ell(x, cx, hy + 1, 6, 2, '#5f9a74');
        }
      }
    }

    /* ---------- 얼굴 ---------- */
    if (!back && !sp.hat && !sp.hood) {
      if (dir === 'down') {
        R(x, cx - 3, hy + 4, 2, 2, sp.eye); R(x, cx + 1, hy + 4, 2, 2, sp.eye);
        R(x, cx - 3, hy + 4, 1, 1, '#ffffff'); R(x, cx + 1, hy + 4, 1, 1, '#ffffff');
        R(x, cx - 1, hy + 7, 2, 1, skinD);
      } else if (side) {
        R(x, cx + 1, hy + 4, 2, 2, sp.eye); R(x, cx + 1, hy + 4, 1, 1, '#ffffff');
        R(x, cx + 4, hy + 5, 1, 2, skinD);
      }
    } else if (!back && (sp.hat || sp.hood) && dir === 'down') {
      // 모자/후드 아래 눈
      R(x, cx - 3, hy + 5, 2, 2, sp.eye); R(x, cx + 1, hy + 5, 2, 2, sp.eye);
      R(x, cx - 3, hy + 5, 1, 1, '#ffffff'); R(x, cx + 1, hy + 5, 1, 1, '#ffffff');
    }

    /* ---------- 무기 / 방패 ---------- */
    const w = sp.weapon, armY = 21 + bob;
    if (w === 'sword') {
      // 대검 (오른손)
      const sx = side ? cx + 6 : cx + tw + 1;
      const sy = side ? 5 + bob + (walk ? [0, 1, 0, -1][f] : 0) : 6 + bob;
      R(x, sx, sy, 3, 19, sp.armorL); R(x, sx, sy, 1, 19, '#f2f5fb'); R(x, sx + 2, sy, 1, 19, sp.armor);
      tri(x, sx, sy, sx + 3, sy, sx + 1.5, sy - 4, '#eef2f9');
      R(x, sx - 3, sy + 19, 9, 2, sp.trim); R(x, sx - 1, sy + 19, 5, 1, sp.trimL);
      R(x, sx, sy + 21, 3, 4, '#5a3d2a');
      circ(x, sx + 1, sy + 26, 1.4, sp.trimL);
      // 문장 방패 (왼손)
      const shx = side ? cx - 6 : cx - tw - 5, shy = armY + 1;
      poly(x, [[shx, shy], [shx + 8, shy], [shx + 8, shy + 9], [shx + 4, shy + 13], [shx, shy + 9]], sp.trim);
      poly(x, [[shx + 1, shy + 1], [shx + 7, shy + 1], [shx + 7, shy + 8], [shx + 4, shy + 11], [shx + 1, shy + 8]], sp.cloth);
      R(x, shx + 3.5, shy + 2, 1.6, 7, sp.trimL); R(x, shx + 1.5, shy + 4, 5.6, 1.6, sp.trimL);
      circ(x, shx + 4.4, shy + 2.6, 1, sp.trimL);
    }
    if (w === 'bow') {
      const bx = side ? cx + 6 : cx + tw + 3, by = 22 + bob;
      x.strokeStyle = '#7a4e2c'; x.lineWidth = 2.4; x.beginPath(); x.arc(bx - 2, by, 11, -1.08, 1.08); x.stroke();
      x.strokeStyle = '#c9a86a'; x.lineWidth = 1.4; x.beginPath(); x.arc(bx - 2, by, 11, -1.08, 1.08); x.stroke();
      R(x, bx - 3, by - 12, 3, 3, '#d9c9a0'); R(x, bx - 3, by + 9, 3, 3, '#d9c9a0');
      x.strokeStyle = '#e4dcc4'; x.lineWidth = 1; x.beginPath(); x.moveTo(bx - 2 + Math.cos(-1.08) * 11, by + Math.sin(-1.08) * 11); x.lineTo(bx - 2 + Math.cos(1.08) * 11, by + Math.sin(1.08) * 11); x.stroke();
      R(x, bx - 4, by - 1, 2, 2, sp.trim);
      // 화살통 (등 뒤)
      if (!side && !back) { R(x, cx + tw - 2, 15 + bob, 4, 12, '#5a3b24'); R(x, cx + tw - 1, 15 + bob, 1, 12, '#7d5636'); }
      if (back || side) { R(x, side ? cx - 6 : cx - tw, 14 + bob, 5, 13, '#5a3b24'); R(x, side ? cx - 6 : cx - tw, 14 + bob, 2, 13, '#7d5636'); R(x, side ? cx - 6 : cx - tw, 11 + bob, 2, 4, '#e6e0cf'); R(x, side ? cx - 4 : cx - tw + 3, 11 + bob, 2, 4, '#e58aa8'); }
    }
    if (w === 'staff') {
      const sx = side ? cx + 7 : cx + tw + 2;
      R(x, sx, 10 + bob, 2, 34, '#4a3550'); R(x, sx, 10 + bob, 1, 34, '#7a5c84');
      // 부유하는 에테르 보석 (지팡이 끝에서 살짝 떠 있음)
      const gy = (idle ? 6 : 6) + bob + (f % 2 ? -1 : 0);
      glow(x, sx + 1, gy, 9, 'rgba(120,230,215,ALPHA)', 0.45);
      circ(x, sx + 1, gy, 3.6, '#2f6f7a'); circ(x, sx + 1, gy, 2.8, '#63d6c8'); circ(x, sx, gy - 1, 1.3, '#f2fff8');
      line(x, sx - 1, gy + 4, sx + 3, gy + 4, sp.trim, 1.4);
      R(x, sx - 1, gy + 5, 4, 2, sp.trim); R(x, sx, gy + 7, 2, 3, sp.trimL);
      if (!side) { line(x, sx + 1, gy + 8, sx + 3, gy + 2, '#8fe6da', 1); }
    }
    if (w === 'elderstaff') {
      const sx = side ? cx + 7 : cx + tw + 2;
      R(x, sx, 9 + bob, 2, 36, '#6b4a2c'); R(x, sx, 9 + bob, 1, 36, '#97704a');
      ell(x, sx + 1, 8 + bob, 4, 3.4, '#c9a24a'); ell(x, sx + 1, 8 + bob, 2.4, 2, '#ffe08a'); ell(x, sx, 7 + bob, 1, 1, '#fffbe8');
      glow(x, sx + 1, 8 + bob, 8, 'rgba(255,210,120,ALPHA)', 0.4);
    }
    if (w === 'hammer') {
      const sx = side ? cx + 6 : cx + tw + 2, sy = 11 + bob;
      R(x, sx + 1, sy + 3, 2, 30, '#6e4a2c'); R(x, sx + 1, sy + 3, 1, 30, '#94704c');
      R(x, sx - 3, sy, 9, 5, '#767d92'); R(x, sx - 3, sy, 9, 1, '#b9c0d2'); R(x, sx - 3, sy + 4, 9, 1, '#4b5164');
      R(x, sx - 1, sy + 1, 5, 3, '#c9a24a');
    }
    if (w === 'herb') {
      // 빛의 오브 (손 위에 떠 있는 구슬) + 약초 주머니
      const ox = side ? cx + 8 : cx - tw - 4, oy = 23 + bob + (f % 2 ? -1 : 0);
      glow(x, ox, oy, 10, 'rgba(170,245,200,ALPHA)', 0.45);
      circ(x, ox, oy, 3.2, '#3f8a64'); circ(x, ox, oy, 2.2, '#b4f0c4'); circ(x, ox - 1, oy - 1, 1, '#ffffff');
      ell(x, cx - tw - 2, 29 + bob, 3, 3, '#8a6a4a'); R(x, cx - tw - 2, 26 + bob, 2, 2, '#5f9a74');
    }
    return c;
  }

  function buildCharSet(spec) {
    const set = { down: [], up: [], left: [], right: [], idle: { down: [], up: [], left: [], right: [] } };
    for (let f = 0; f < 4; f++) {
      set.down.push(outline(drawChar(spec, 'down', f)));
      set.up.push(outline(drawChar(spec, 'up', f)));
      set.right.push(outline(drawChar(spec, 'side', f)));
      set.left.push(mirror(set.right[f]));
    }
    for (let f = 0; f < 2; f++) {
      set.idle.down.push(outline(drawChar(spec, 'down', f, true)));
      set.idle.up.push(outline(drawChar(spec, 'up', f, true)));
      set.idle.right.push(outline(drawChar(spec, 'side', f, true)));
      set.idle.left.push(mirror(set.idle.right[f]));
    }
    return set;
  }

  /* =====================================================================
   * 몬스터 (4프레임)
   * ===================================================================== */
  function drawSlime(f) {
    const c = cv(34, 28), x = ctxOf(c);
    const w = [23, 19, 26, 20][f], h = [16, 21, 13, 19][f];
    const bx = 17, by = 26, cy = by - h / 2;
    contactShadow(x, bx, by - 1, w * 0.55, 3.4, 0.36);
    ell(x, bx, cy + 1, w / 2, h / 2, '#1c5a54');
    ell(x, bx, cy, w / 2 - 1, h / 2 - 1, '#2f8f80');
    ell(x, bx - 1, cy - 2, w / 4, h / 4, '#62c9ae');
    ell(x, bx - 2, cy - 3, w / 5.5, h / 5, '#a8f0d8');
    ell(x, bx - 4, cy - 4, 2, 1.4, '#e6fff5');
    // 속의 기포
    circ(x, bx + 5, cy + 3, 1.6, 'rgba(180,250,230,0.5)'); circ(x, bx - 6, cy + 2, 1.2, 'rgba(180,250,230,0.45)');
    // 콩나물 잎
    line(x, bx + 1, cy - h / 2 + 1, bx + 2, cy - h / 2 - 4, '#3f7a4a', 1.4); ell(x, bx + 4, cy - h / 2 - 4, 2.6, 1.6, '#6fae62'); ell(x, bx, cy - h / 2 - 5, 2, 1.3, '#8bc47a');
    // 눈
    const ey = cy - 1;
    R(x, bx - 5, ey, 2, 3, '#102a28'); R(x, bx + 3, ey, 2, 3, '#102a28');
    R(x, bx - 5, ey, 1, 1, '#e6fff5'); R(x, bx + 3, ey, 1, 1, '#e6fff5');
    if (f % 2 === 0) R(x, bx - 1, ey + 4, 2, 1, '#102a28');
    return outline(c, '#123330');
  }

  function drawGoblin(f) {
    const c = cv(32, 38), x = ctxOf(c);
    const step = [0, 1, 0, -1][f], bob = (f % 2) ? 1 : 0, cx = 16;
    const skin = '#5d8f47', lt = '#88b865', dk = '#33552b', dk2 = '#22381e';
    contactShadow(x, cx, 36, 11, 3.2, 0.36);
    // 다리
    R(x, cx - 5, 28, 4, 7, dk); R(x, cx + 1, 28, 4, 7, dk2);
    R(x, cx - 6, 34 - Math.max(0, step), 5, 3, '#3a2a1c'); R(x, cx + 1, 34 + Math.max(0, -step), 5, 3, '#2c2016');
    // 몸통 (가죽 조끼)
    ell(x, cx, 21 + bob, 7, 6, skin); R(x, cx - 6, 18 + bob, 12, 9, skin);
    R(x, cx - 6, 19 + bob, 12, 8, '#5a3f28'); R(x, cx - 6, 19 + bob, 2, 8, '#7a5a3c'); R(x, cx + 4, 19 + bob, 2, 8, '#3d2a1a');
    R(x, cx - 6, 25 + bob, 12, 2, '#3a2a1c'); R(x, cx - 1, 25 + bob, 3, 2, '#c9a25a');
    // 팔
    R(x, cx - 10, 19 + bob + step, 4, 7, skin); R(x, cx + 6, 19 + bob - step, 4, 7, dk);
    // 머리
    ell(x, cx, 12 + bob, 6.5, 6.5, skin); R(x, cx - 5, 10 + bob, 10, 8, skin);
    R(x, cx - 3, 8 + bob, 6, 2, lt);
    // 귀
    tri(x, cx - 6, 11 + bob, cx - 13, 7 + bob, cx - 6, 15 + bob, skin);
    tri(x, cx + 6, 11 + bob, cx + 13, 7 + bob, cx + 6, 15 + bob, dk);
    tri(x, cx - 7, 12 + bob, cx - 11, 8.5 + bob, cx - 7, 14 + bob, '#a86a5a');
    // 눈 (황금빛)
    R(x, cx - 4, 11 + bob, 3, 2, '#c9b04a'); R(x, cx + 1, 11 + bob, 3, 2, '#c9b04a');
    R(x, cx - 3, 11 + bob, 1, 2, '#2a1a10'); R(x, cx + 2, 11 + bob, 1, 2, '#2a1a10');
    R(x, cx - 4, 12 + bob, 6, 1, dk); // 눈썹 그늘
    // 입 (+ 송곳니)
    R(x, cx - 2, 15 + bob, 5, 1, dk2); R(x, cx - 1, 16 + bob, 1, 1, '#e6e0cf'); R(x, cx + 2, 16 + bob, 1, 1, '#e6e0cf');
    // 단검
    R(x, cx + 9, 12 + bob - step, 2, 12, '#a9b0bf'); R(x, cx + 9, 12 + bob - step, 1, 12, '#e0e4ec');
    R(x, cx + 7, 22 + bob - step, 5, 2, '#7a5230'); R(x, cx + 9, 24 + bob - step, 2, 3, '#4a3018');
    return outline(c, '#172414');
  }

  function drawSpirit(f) {
    const c = cv(34, 38), x = ctxOf(c);
    const bob = [0, -2, 0, 2][f], cx = 17, cy = 18 + bob;
    contactShadow(x, cx, 35, 8, 2.4, 0.22);
    // 꼬리 안개
    ell(x, cx, cy + 10, 4.4, 6.5, 'rgba(70,205,180,0.5)');
    ell(x, cx - 4, cy + 13, 2.4, 4, 'rgba(70,205,180,0.32)');
    ell(x, cx + 4, cy + 13, 2.4, 4, 'rgba(70,205,180,0.32)');
    // 몸
    ell(x, cx, cy, 9.5, 10, '#1f6f68'); ell(x, cx, cy - 1, 8, 8.6, '#3db4a0'); ell(x, cx - 2, cy - 3, 4.4, 4.2, '#7fe6d0');
    ell(x, cx - 3, cy - 4, 2, 1.8, '#d6fff5');
    // 이끼 관
    for (let i = 0; i < 5; i++) { const a = -Math.PI + i * (Math.PI / 4); const lx = cx + Math.cos(a) * 9.5, ly = cy - 3 + Math.sin(a) * 7.5; ell(x, lx, ly, 3.2, 2, i % 2 ? '#3a8a5c' : '#5aa870'); }
    // 가면 같은 얼굴
    ell(x, cx - 3, cy, 1.8, 2.6, '#0e2f2c'); ell(x, cx + 3, cy, 1.8, 2.6, '#0e2f2c');
    ell(x, cx - 3, cy - 0.6, 0.9, 1.1, '#d6fff5'); ell(x, cx + 3, cy - 0.6, 0.9, 1.1, '#d6fff5');
    // 떠도는 잎사귀
    R(x, cx - 13, cy - 8 + (f % 2) * 2, 2.4, 2.4, '#8fe6c8'); R(x, cx + 11, cy - 4 - (f % 2) * 2, 2.4, 2.4, '#8fe6c8');
    glow(x, cx, cy, 16, 'rgba(80,220,190,ALPHA)', 0.16);
    return outline(c, '#103a35');
  }

  function drawSkeleton(f, archer) {
    const c = cv(32, 44), x = ctxOf(c);
    const step = [0, 1, 0, -1][f], bob = (f % 2) ? 1 : 0, cx = 16;
    const bone = '#dcd5c0', boneL = '#f2eddc', boneD = '#a39c86', boneDD = '#736d5c', iron = '#4f4a5c', ironL = '#7a748c', ember = archer ? '#7fd8ff' : '#ff8a4a';
    contactShadow(x, cx, 42, 9, 2.8, 0.36);
    // 다리
    R(x, cx - 4, 30, 2, 10, bone); R(x, cx + 2, 30, 2, 10, boneD);
    R(x, cx - 5, 39 - Math.max(0, step), 4, 2, bone); R(x, cx + 1, 39 + Math.max(0, -step), 4, 2, boneD);
    R(x, cx - 5, 39 - Math.max(0, step), 4, 1, boneL);
    // 골반·척추·갈비
    R(x, cx - 4, 28 + bob, 8, 2, bone);
    R(x, cx - 1, 18 + bob, 2, 10, boneD);
    for (let i = 0; i < 3; i++) { R(x, cx - 5, 19 + bob + i * 3, 10, 2, bone); R(x, cx - 5, 19 + bob + i * 3, 10, 1, boneL); R(x, cx - 5, 21 + bob + i * 3, 10, 1, boneDD); }
    // 갈비뼈 사이 어둠
    R(x, cx - 3, 21 + bob, 6, 7, 'rgba(30,28,40,0.55)');
    // 어깨(녹슨 견갑)
    ell(x, cx - 7, 19 + bob, 3.5, 3, iron); ell(x, cx - 8, 18 + bob, 2, 1.4, ironL);
    ell(x, cx + 7, 19 + bob, 3, 2.6, iron);
    // 팔
    R(x, cx - 9, 21 + bob + step, 2, 8, bone); R(x, cx + 7, 21 + bob - step, 2, 8, boneD);
    // 해골 머리
    ell(x, cx, 9 + bob, 6, 6, bone); R(x, cx - 5, 9 + bob, 10, 7, bone);
    R(x, cx - 5, 13 + bob, 10, 2, boneD);
    R(x, cx - 3, 16 + bob, 2, 2, bone); R(x, cx, 16 + bob, 2, 2, bone); R(x, cx + 3, 16 + bob, 2, 2, bone);
    ell(x, cx - 2.5, 11 + bob, 1.9, 2.3, '#151422'); ell(x, cx + 2.5, 11 + bob, 1.9, 2.3, '#151422');
    circ(x, cx - 2.5, 11 + bob, 1, ember); circ(x, cx + 2.5, 11 + bob, 1, ember);
    R(x, cx - 1, 14 + bob, 2, 1, boneDD);
    // 머리 위 쇠투구 조각
    R(x, cx - 5, 4 + bob, 10, 3, iron); R(x, cx - 5, 4 + bob, 10, 1, ironL); R(x, cx - 1, 3 + bob, 2, 4, ironL);
    if (archer) {
      x.strokeStyle = '#6e4a2c'; x.lineWidth = 2.2; x.beginPath(); x.arc(cx + 6, 23 + bob, 11, -1.05, 1.05); x.stroke();
      x.strokeStyle = '#d8d2c0'; x.lineWidth = 1; x.beginPath(); x.moveTo(cx + 6 + Math.cos(-1.05) * 11, 23 + bob + Math.sin(-1.05) * 11); x.lineTo(cx + 6 + Math.cos(1.05) * 11, 23 + bob + Math.sin(1.05) * 11); x.stroke();
      R(x, cx - 10, 16 + bob, 4, 10, '#4a3626'); R(x, cx - 10, 16 + bob, 1, 10, '#6e5238');
      R(x, cx - 11, 13 + bob, 1, 4, '#e0dcd0'); R(x, cx - 9, 13 + bob, 1, 4, '#8fd8ff'); R(x, cx - 7, 14 + bob, 1, 4, '#e0dcd0');
    } else {
      R(x, cx + 8, 9 + bob - step, 2, 19, '#9a9aa4'); R(x, cx + 8, 9 + bob - step, 1, 19, '#d0d0d8'); R(x, cx + 11, 10 + bob - step, 1, 5, '#6f6a5c');
      R(x, cx + 6, 26 + bob - step, 7, 2, '#6b4a2c'); R(x, cx + 8, 28 + bob - step, 2, 3, '#3a2a1a');
      // 녹슨 흠집
      R(x, cx + 9, 15 + bob, 1, 3, '#8a5a3a');
    }
    return outline(c, '#1a1626');
  }

  function drawNecromancer(f) {
    const c = cv(34, 46), x = ctxOf(c);
    const bob = [0, 1, 0, -1][f], cx = 17;
    const robe = '#2c2148', robeL = '#44336e', robeD = '#17112c', rune = '#b96cf0', runeL = '#e6c8ff';
    contactShadow(x, cx, 43, 12, 3.4, 0.38);
    // 해진 로브 자락
    poly(x, [[cx - 7, 20 + bob], [cx + 7, 20 + bob], [cx + 11, 42], [cx + 5, 40], [cx + 2, 43], [cx - 3, 41], [cx - 9, 43], [cx - 11, 39]], robe);
    poly(x, [[cx - 7, 20 + bob], [cx - 2, 20 + bob], [cx - 5, 41], [cx - 9, 43], [cx - 11, 39]], robeD);
    poly(x, [[cx + 3, 20 + bob], [cx + 7, 20 + bob], [cx + 11, 42], [cx + 5, 40]], robeL);
    R(x, cx - 6, 20 + bob, 12, 14, robe); R(x, cx - 6, 20 + bob, 2, 14, robeL); R(x, cx + 4, 20 + bob, 2, 14, robeD);
    // 룬 자수
    R(x, cx - 1, 26 + bob, 2, 3, rune); R(x, cx - 4, 31 + bob, 2, 2, rune); R(x, cx + 2, 34 + bob, 2, 2, rune); R(x, cx - 3, 36 + bob, 2, 2, runeL);
    // 소매
    R(x, cx - 11, 22 + bob, 4, 10, robe); R(x, cx - 12, 30 + bob, 4, 3, '#c9c0dc');
    // 후드
    ell(x, cx, 13 + bob, 8, 8, robe); poly(x, [[cx - 8, 15 + bob], [cx + 8, 15 + bob], [cx + 4, 24 + bob], [cx, 20 + bob], [cx - 4, 24 + bob]], robeD);
    ell(x, cx, 13 + bob, 6, 5.6, robeL);
    ell(x, cx, 15 + bob, 4.6, 4.4, '#110c22');
    R(x, cx - 3, 14 + bob, 2, 2, runeL); R(x, cx + 1, 14 + bob, 2, 2, runeL);
    circ(x, cx - 2, 15 + bob, 1, '#ffffff'); circ(x, cx + 2, 15 + bob, 1, '#ffffff');
    // 영혼 고리
    circ(x, cx, 9 + bob, 1.4, rune);
    // 지팡이 + 구체
    const sx = cx + 11;
    R(x, sx, 10 + bob, 2, 32, '#3a2c52'); R(x, sx, 10 + bob, 1, 32, '#6a4e8a');
    glow(x, sx + 1, 9 + bob, 10, 'rgba(185,108,240,ALPHA)', 0.4);
    circ(x, sx + 1, 9 + bob, 4, '#4a2072'); circ(x, sx + 1, 9 + bob, 2.8, rune); circ(x, sx, 8 + bob, 1.2, '#f6eaff');
    R(x, cx + 8, 22 + bob, 4, 8, robe);
    return outline(c, '#120e22');
  }

  function drawBlackKnight(f) {
    const c = cv(38, 50), x = ctxOf(c);
    const step = [0, 1, 0, -1][f], bob = (f % 2) ? 1 : 0, cx = 19;
    const steel = '#33334e', lt = '#5d5d84', dk = '#1e1e34', rim = '#8a4e7a', ember = '#c9683e', crimson = '#7a2030', gold = '#c9a552';
    contactShadow(x, cx, 47, 14, 4, 0.4);
    // 망토 자락
    poly(x, [[cx - 9, 20 + bob], [cx + 9, 20 + bob], [cx + 14 + step, 46], [cx + 4, 44], [cx - 6, 46], [cx - 14 - step, 45]], '#3a1a28');
    // 다리
    R(x, cx - 7, 36, 5, 9, steel); R(x, cx + 2, 36, 5, 9, dk);
    R(x, cx - 8, 44 - Math.max(0, step), 7, 3, dk); R(x, cx + 1, 44 + Math.max(0, -step), 7, 3, dk);
    R(x, cx - 7, 36, 1, 9, lt);
    // 몸통
    ell(x, cx, 23 + bob, 9.5, 6, steel); R(x, cx - 8, 23 + bob, 16, 13, steel);
    R(x, cx - 8, 23 + bob, 2, 13, lt); R(x, cx + 6, 23 + bob, 2, 13, dk);
    R(x, cx - 8, 33 + bob, 16, 2, gold);
    // 문장 타바드
    R(x, cx - 3, 23 + bob, 6, 11, crimson); R(x, cx - 3, 23 + bob, 1, 11, hx(crimson, 0.12));
    R(x, cx - 1, 26 + bob, 2, 5, ember); R(x, cx - 2, 28 + bob, 4, 2, ember);
    // 어깨갑옷 (가시)
    poly(x, [[cx - 13, 22 + bob], [cx - 15, 18 + bob], [cx - 8, 19 + bob], [cx - 5, 24 + bob]], lt);
    poly(x, [[cx + 13, 22 + bob], [cx + 15, 18 + bob], [cx + 8, 19 + bob], [cx + 5, 24 + bob]], steel);
    R(x, cx - 13, 23 + bob, 7, 3, dk); R(x, cx + 6, 23 + bob, 7, 3, dk);
    // 팔
    R(x, cx - 13, 26 + bob + step, 4, 10, steel); R(x, cx - 13, 34 + bob + step, 4, 3, dk);
    R(x, cx + 9, 26 + bob - step, 4, 10, dk); R(x, cx + 9, 34 + bob - step, 4, 3, steel);
    // 투구 (뿔)
    ell(x, cx, 11 + bob, 7, 8, steel); R(x, cx - 6, 9 + bob, 12, 9, steel);
    R(x, cx - 6, 9 + bob, 12, 2, lt); R(x, cx + 4, 9 + bob, 2, 9, dk);
    R(x, cx - 5, 14 + bob, 10, 2, '#14101f');
    R(x, cx - 4, 14 + bob, 2, 2, ember); R(x, cx + 2, 14 + bob, 2, 2, ember);
    R(x, cx - 1, 17 + bob, 2, 3, dk);
    tri(x, cx - 6, 8 + bob, cx - 9, 2 + bob, cx - 3, 7 + bob, lt); tri(x, cx + 6, 8 + bob, cx + 9, 2 + bob, cx + 3, 7 + bob, lt);
    // 대검
    const sx = cx + 11, sy = 6 + bob;
    R(x, sx, sy, 4, 25, '#5a5a7c'); R(x, sx, sy, 1, 25, '#9a9ac0'); R(x, sx + 3, sy, 1, 25, rim);
    tri(x, sx, sy, sx + 4, sy, sx + 2, sy - 6, '#8a8ab0');
    R(x, sx - 4, sy + 24, 12, 3, gold); R(x, sx + 1, sy + 27, 3, 6, '#3a2a24');
    R(x, sx + 1, sy + 8, 2, 8, ember);
    return outline(c, '#14121f');
  }

  function drawFireImp(f) {
    const c = cv(30, 34), x = ctxOf(c);
    const bob = [0, -1, 0, 1][f], cx = 15;
    const red = '#c2452c', dk = '#7a2418', lt = '#f07a3f', belly = '#ffb45e', horn = '#f0d9b0';
    contactShadow(x, cx, 31, 8, 2.6, 0.34);
    // 박쥐 날개
    const wy = -2 + (f % 2);
    poly(x, [[cx - 4, 15 + bob], [cx - 14, 8 + bob + wy], [cx - 11, 14 + bob + wy], [cx - 13, 19 + bob + wy], [cx - 6, 19 + bob]], dk);
    poly(x, [[cx + 4, 15 + bob], [cx + 14, 8 + bob + wy], [cx + 11, 14 + bob + wy], [cx + 13, 19 + bob + wy], [cx + 6, 19 + bob]], dk);
    line(x, cx - 5, 15 + bob, cx - 13, 9 + bob + wy, lt, 1); line(x, cx + 5, 15 + bob, cx + 13, 9 + bob + wy, lt, 1);
    // 꼬리 불꽃
    R(x, cx + 4, 25 + bob, 4, 2, red); glow(x, cx + 10, 24 + bob, 7, 'rgba(255,180,70,ALPHA)', 0.5);
    ell(x, cx + 9, 24 + bob, 2.6, 2.6, '#ffb347'); ell(x, cx + 9, 23 + bob, 1.2, 1.2, '#ffe08a');
    // 다리
    R(x, cx - 4, 26 + bob, 3, 5, dk); R(x, cx + 1, 26 + bob, 3, 5, dk);
    R(x, cx - 5, 30, 4, 2, '#3a1710'); R(x, cx + 1, 30, 4, 2, '#3a1710');
    // 몸통
    ell(x, cx, 21 + bob, 6.5, 7, red); ell(x, cx, 23 + bob, 4, 4.6, belly); ell(x, cx - 2, 18 + bob, 3, 2.4, lt);
    // 팔
    R(x, cx - 10, 19 + bob, 4, 6, red); R(x, cx + 6, 19 + bob, 4, 6, red);
    R(x, cx - 10, 24 + bob, 3, 2, horn); R(x, cx + 7, 24 + bob, 3, 2, horn);
    // 머리
    ell(x, cx, 11 + bob, 6.2, 5.6, red); ell(x, cx - 1.6, 9 + bob, 3, 2, lt);
    tri(x, cx - 5, 8 + bob, cx - 8, 1 + bob, cx - 2, 7 + bob, horn); tri(x, cx + 5, 8 + bob, cx + 8, 1 + bob, cx + 2, 7 + bob, horn);
    R(x, cx - 4, 11 + bob, 3, 2, '#ffe45a'); R(x, cx + 1, 11 + bob, 3, 2, '#ffe45a');
    R(x, cx - 3, 11 + bob, 1, 2, '#3a1710'); R(x, cx + 2, 11 + bob, 1, 2, '#3a1710');
    R(x, cx - 2, 14 + bob, 4, 1, '#3a120c'); R(x, cx - 1, 15 + bob, 1, 1, '#fff3d0'); R(x, cx + 1, 15 + bob, 1, 1, '#fff3d0');
    glow(x, cx, 20 + bob, 14, 'rgba(255,120,60,ALPHA)', 0.14);
    return outline(c, '#3a1410');
  }

  /* =====================================================================
   * 보스
   * ===================================================================== */
  function drawTreant(f) {
    const c = cv(90, 102), x = ctxOf(c);
    const sway = [0, 1, 0, -1][f], cx = 45, bob = f % 2;
    const bark = '#5a4330', barkD = '#34251a', barkL = '#836449', barkLL = '#a88562', moss = '#3f6b45', mossL = '#6fa365', leafD = '#1c4234', leaf = '#2c6448', leafL = '#46875c', leafLL = '#79b36e', glowC = '#b8ea82';
    contactShadow(x, cx, 96, 40, 8, 0.5);
    // 뿌리
    ell(x, cx - 24, 94, 14, 5, barkD); ell(x, cx + 24, 94, 14, 5, barkD); ell(x, cx, 95, 22, 5, bark);
    ell(x, cx - 24, 93, 11, 3, bark); ell(x, cx + 24, 93, 11, 3, bark);
    // 몸통
    poly(x, [[cx - 15, 38], [cx + 15, 38], [cx + 20, 92], [cx - 20, 92]], bark);
    R(x, cx - 15, 38, 5, 54, barkD); R(x, cx + 11, 38, 5, 54, barkD);
    R(x, cx - 9, 40, 3, 50, barkL);
    for (let i = 0; i < 9; i++) R(x, cx - 11 + (i % 3) * 8, 44 + i * 5, 2, 4 + (i % 2) * 2, i % 3 ? barkL : barkLL);
    for (let i = 0; i < 6; i++) R(x, cx - 16 + (i * 7) % 28, 40 + i * 8, 2, 5, barkD);
    // 성배 조각의 잔불 핵 (가슴 균열)
    line(x, cx, 62, cx - 4, 70, glowC, 2); line(x, cx, 62, cx + 5, 68, glowC, 2);
    glow(x, cx, 66, 14, 'rgba(184,234,130,ALPHA)', 0.4);
    // 이끼
    ell(x, cx - 11, 84, 9, 5, moss); ell(x, cx + 13, 72, 7, 4.4, moss); R(x, cx - 8, 86, 5, 3, mossL); ell(x, cx + 2, 50, 6, 3, moss);
    // 얼굴
    const fy = 60 + bob;
    tri(x, cx - 13, fy, cx - 3, fy + 3, cx - 8, fy + 9, '#1c2c18'); tri(x, cx + 13, fy, cx + 3, fy + 3, cx + 8, fy + 9, '#1c2c18');
    circ(x, cx - 8, fy + 4, 2.8, '#3f5a2a'); circ(x, cx - 8, fy + 4, 2.2, glowC); circ(x, cx + 8, fy + 4, 2.2, glowC);
    circ(x, cx - 8, fy + 4, 1, '#f4ffe0'); circ(x, cx + 8, fy + 4, 1, '#f4ffe0');
    R(x, cx - 7, fy + 14, 14, 6, '#1a110c'); R(x, cx - 5, fy + 14, 2, 2, mossL); R(x, cx + 3, fy + 14, 2, 2, mossL); R(x, cx - 1, fy + 17, 2, 2, mossL);
    // 팔 (가지)
    const ay = 48 + bob;
    poly(x, [[cx - 15, ay], [cx - 40, ay + 6 - sway], [cx - 42, ay + 13 - sway], [cx - 15, ay + 12]], bark);
    poly(x, [[cx + 15, ay], [cx + 40, ay + 6 + sway], [cx + 42, ay + 13 + sway], [cx + 15, ay + 12]], bark);
    ell(x, cx - 42, ay + 8 - sway, 9, 8, barkD); ell(x, cx - 42, ay + 7 - sway, 7, 6, mulch(moss, 0.1));
    ell(x, cx + 42, ay + 8 + sway, 9, 8, barkD); ell(x, cx + 42, ay + 7 + sway, 7, 6, moss);
    R(x, cx - 32, ay + 4 - sway, 2, 8, barkD); R(x, cx + 30, ay + 4 + sway, 2, 8, barkD);
    // 수관 (겹겹의 잎)
    const cs = sway * 2;
    ell(x, cx - 20 + cs, 26, 18, 16, leafD); ell(x, cx + 20 + cs, 26, 18, 16, leafD); ell(x, cx + cs, 16, 25, 17, leaf);
    ell(x, cx - 13 + cs, 22, 13, 11, leaf); ell(x, cx + 14 + cs, 19, 13, 11, leaf); ell(x, cx + cs, 12, 16, 10, leafL);
    ell(x, cx - 10 + cs, 12, 7, 4.6, leafLL); ell(x, cx + 12 + cs, 23, 6, 3.6, leafLL); ell(x, cx + 2 + cs, 6, 5, 3, leafLL);
    // 늘어진 이끼덩굴
    R(x, cx - 27 + cs, 36, 3, 10, '#356a48'); R(x, cx + 23 + cs, 37, 3, 8, '#356a48'); R(x, cx - 2 + cs, 33, 3, 7, '#356a48');
    R(x, cx + 8 + cs, 34, 2, 6, '#4a8256');
    return outline(c, '#142019', 2);
  }
  function mulch(hex, amt) { return hx(hex, amt); }

  function drawGolem(f) {
    const c = cv(94, 104), x = ctxOf(c);
    const bob = [0, 1, 0, -1][f], cx = 47;
    const st = '#4f5364', stD = '#2b2d3c', stL = '#767a8e', stLL = '#9a9eb0', rune = '#7de0ff', runeD = '#2a6f86', moss = '#44614d';
    contactShadow(x, cx, 98, 44, 9, 0.52);
    // 발
    R(x, cx - 26, 88 + bob, 20, 9, stD); R(x, cx + 6, 88 - bob, 20, 9, stD);
    R(x, cx - 26, 88 + bob, 20, 2, stL); R(x, cx + 6, 88 - bob, 20, 2, stL);
    // 다리
    R(x, cx - 22, 74 + bob, 14, 15, st); R(x, cx + 8, 74 - bob, 14, 15, st);
    R(x, cx - 22, 74 + bob, 3, 15, stL); R(x, cx + 19, 74 - bob, 3, 15, stD);
    // 골반 + 몸통
    R(x, cx - 20, 66 + bob, 40, 10, stD); R(x, cx - 20, 66 + bob, 40, 2, stL);
    R(x, cx - 22, 36 + bob, 44, 32, st);
    R(x, cx - 22, 36 + bob, 5, 32, stL); R(x, cx + 15, 36 + bob, 7, 32, stD);
    R(x, cx - 14, 42 + bob, 28, 2, stD); R(x, cx - 14, 54 + bob, 28, 2, stD);
    R(x, cx - 18, 38 + bob, 3, 28, stLL);
    // 균열 & 룬
    line(x, cx - 8, 40 + bob, cx - 4, 48 + bob, stD, 2); line(x, cx - 4, 48 + bob, cx + 2, 52 + bob, stD, 2);
    line(x, cx + 8, 42 + bob, cx + 6, 50 + bob, stD, 2);
    glow(x, cx, 54 + bob, 16, 'rgba(125,224,255,ALPHA)', 0.3);
    R(x, cx - 2, 50 + bob, 14, 2, runeD); R(x, cx + 1, 49 + bob, 8, 4, rune);
    R(x, cx - 10, 58 + bob, 5, 5, runeD); R(x, cx - 9, 59 + bob, 3, 3, rune);
    R(x, cx + 5, 60 + bob, 5, 5, runeD); R(x, cx + 6, 61 + bob, 3, 3, rune);
    R(x, cx - 3, 62 + bob, 4, 3, rune);
    // 이끼
    ell(x, cx - 15, 44 + bob, 7, 3.4, moss); ell(x, cx + 16, 60 + bob, 5, 3, moss);
    // 어깨 & 팔 & 주먹
    const sw = [0, -1, 0, 1][f];
    R(x, cx - 36, 34 + bob, 16, 15, stD); R(x, cx + 20, 34 + bob, 16, 15, stD);
    R(x, cx - 36, 34 + bob, 16, 3, stL); R(x, cx + 20, 34 + bob, 16, 3, st);
    R(x, cx - 38, 49 + bob - sw, 15, 22, st); R(x, cx + 23, 49 + bob + sw, 15, 22, st);
    R(x, cx - 38, 49 + bob - sw, 3, 22, stL); R(x, cx + 35, 49 + bob + sw, 3, 22, stD);
    R(x, cx - 40, 68 + bob - sw, 20, 18, stD); R(x, cx + 20, 68 + bob + sw, 20, 18, stD);
    R(x, cx - 40, 68 + bob - sw, 20, 3, st); R(x, cx + 20, 68 + bob + sw, 20, 3, st);
    R(x, cx - 36, 74 + bob - sw, 5, 5, runeD); R(x, cx - 35, 75 + bob - sw, 3, 3, rune);
    R(x, cx + 31, 74 + bob + sw, 5, 5, runeD); R(x, cx + 32, 75 + bob + sw, 3, 3, rune);
    // 머리 (고대 왕관 투구)
    R(x, cx - 12, 16 + bob, 24, 20, st); R(x, cx - 12, 16 + bob, 24, 3, stLL); R(x, cx + 8, 16 + bob, 4, 20, stD);
    R(x, cx - 12, 16 + bob, 3, 20, stL);
    R(x, cx - 8, 24 + bob, 6, 5, '#101a26'); R(x, cx + 2, 24 + bob, 6, 5, '#101a26');
    R(x, cx - 7, 25 + bob, 4, 3, rune); R(x, cx + 3, 25 + bob, 4, 3, rune);
    circ(x, cx - 5, 26 + bob, 0.9, '#ffffff'); circ(x, cx + 5, 26 + bob, 0.9, '#ffffff');
    R(x, cx - 6, 31 + bob, 12, 2, stD);
    // 왕관 조각
    tri(x, cx - 10, 16 + bob, cx - 8, 8 + bob, cx - 4, 16 + bob, stL); tri(x, cx - 3, 16 + bob, cx, 6 + bob, cx + 3, 16 + bob, stL); tri(x, cx + 4, 16 + bob, cx + 8, 8 + bob, cx + 10, 16 + bob, stL);
    R(x, cx - 1, 12 + bob, 2, 3, rune);
    return outline(c, '#14151f', 2);
  }

  function drawMalachai(f, phase) {
    const c = cv(74, 96), x = ctxOf(c);
    const bob = [0, 1, 0, -1][f], fy = f % 2, cx = 37;
    const armor = '#211c30', armorL = '#43365e', armorLL = '#5e4e82', edge = '#8a5a9a', cape = '#6e1828', capeD = '#3e0c18', capeL = '#8f2838', gold = '#d9b55a', goldL = '#f3dc9a';
    const gcol = phase >= 2 ? '#ff8a3d' : '#e84e5a', eye = phase >= 2 ? '#ffd86a' : '#ff6a5a';
    contactShadow(x, cx, 90, 30, 6.5, 0.5);
    // 망토 (해진 자락)
    const sw = fy ? 2 : -1;
    poly(x, [[cx - 20, 24 + bob], [cx + 20, 24 + bob], [cx + 30 + sw, 84], [cx + 18, 80], [cx + 8, 88], [cx - 4, 82], [cx - 16, 88], [cx - 32 + sw, 84]], capeD);
    poly(x, [[cx - 20, 24 + bob], [cx - 4, 24 + bob], [cx - 10, 86], [cx - 16, 88], [cx - 32 + sw, 84]], cape);
    poly(x, [[cx + 8, 24 + bob], [cx + 20, 24 + bob], [cx + 30 + sw, 84], [cx + 18, 80]], capeL);
    // 다리
    R(x, cx - 13, 66, 10, 22, armor); R(x, cx + 3, 66, 10, 22, '#161322');
    R(x, cx - 15, 85, 13, 6, armorL); R(x, cx + 2, 85, 13, 6, '#2a2440');
    R(x, cx - 15, 85, 13, 2, armorLL);
    // 몸통
    R(x, cx - 15, 30 + bob, 30, 38, armor);
    R(x, cx - 15, 30 + bob, 4, 38, armorL); R(x, cx + 10, 30 + bob, 5, 38, '#141120');
    R(x, cx - 15, 58 + bob, 30, 4, gold); R(x, cx - 15, 58 + bob, 30, 1, goldL);
    // 문장 타바드
    poly(x, [[cx - 5, 32 + bob], [cx + 5, 32 + bob], [cx + 7, 56 + bob], [cx, 62 + bob], [cx - 7, 56 + bob]], '#5c1222');
    R(x, cx - 1, 40 + bob, 2, 10, gcol); R(x, cx - 4, 44 + bob, 8, 2, gcol);
    if (phase >= 2) { R(x, cx - 10, 48 + bob, 3, 3, gcol); R(x, cx + 7, 38 + bob, 3, 3, gcol); R(x, cx - 9, 32 + bob, 2, 6, gcol); R(x, cx + 6, 52 + bob, 2, 4, gcol); }
    // 어깨갑옷 (거대 가시)
    poly(x, [[cx - 26, 32 + bob], [cx - 28, 24 + bob], [cx - 14, 26 + bob], [cx - 10, 36 + bob]], armorL);
    poly(x, [[cx + 26, 32 + bob], [cx + 28, 24 + bob], [cx + 14, 26 + bob], [cx + 10, 36 + bob]], armor);
    poly(x, [[cx - 24, 28 + bob], [cx - 22, 16 + bob], [cx - 16, 28 + bob]], edge);
    poly(x, [[cx + 24, 28 + bob], [cx + 22, 16 + bob], [cx + 16, 28 + bob]], edge);
    line(x, cx - 26, 33 + bob, cx - 11, 33 + bob, gold, 1.4); line(x, cx + 11, 33 + bob, cx + 26, 33 + bob, gold, 1.4);
    // 팔
    R(x, cx - 28, 38 + bob, 8, 20, armor); R(x, cx + 20, 38 + bob, 8, 20, armor);
    R(x, cx - 28, 56 + bob, 8, 6, armorL); R(x, cx + 20, 56 + bob, 8, 6, armorL);
    R(x, cx - 26, 40 + bob, 2, 16, armorLL);
    // 투구 (왕관)
    ell(x, cx, 16 + bob, 11, 11.5, armor); R(x, cx - 10, 12 + bob, 20, 16, armor);
    R(x, cx - 10, 12 + bob, 20, 3, armorLL); R(x, cx + 6, 12 + bob, 4, 16, '#141120');
    R(x, cx - 8, 19 + bob, 16, 3, '#0e0b18');
    R(x, cx - 6, 19 + bob, 4, 3, eye); R(x, cx + 2, 19 + bob, 4, 3, eye);
    circ(x, cx - 4, 20 + bob, 1, '#fff3c4'); circ(x, cx + 4, 20 + bob, 1, '#fff3c4');
    R(x, cx - 1, 22 + bob, 2, 9, '#2c2542');
    if (phase >= 2) { glow(x, cx, 18 + bob, 22, 'rgba(255,138,61,ALPHA)', 0.28); }
    // 왕관
    R(x, cx - 10, 6 + bob, 20, 4, gold); R(x, cx - 10, 6 + bob, 20, 1, goldL);
    for (let i = 0; i < 5; i++) { const h = i === 2 ? 5 : (i % 2 === 0 ? 7 : 9); tri(x, cx - 10 + i * 4.4, 6 + bob, cx - 7.8 + i * 4.4, 6 + bob - h, cx - 5.6 + i * 4.4, 6 + bob, gold); }
    R(x, cx - 2, 8 + bob, 4, 2, phase >= 2 ? '#ffb04a' : '#e04a4a');
    // 대검 (화산 심장)
    const sx = cx + 24, sy = 2 + bob;
    R(x, sx, sy, 6, 58, '#2a2440'); R(x, sx + 1, sy, 2.4, 58, '#6a5a9a'); R(x, sx + 4, sy, 2, 58, gcol);
    tri(x, sx, sy, sx + 6, sy, sx + 3, sy - 9, '#6a5a9a');
    R(x, sx - 5, sy + 56, 16, 4, gold); R(x, sx - 5, sy + 56, 16, 1, goldL); R(x, sx + 1, sy + 60, 4, 9, '#3a2a1a');
    if (phase >= 2) {
      ell(x, cx - 22, 26 + bob + fy, 4.4, 8, 'rgba(255,138,61,0.5)'); ell(x, cx + 22, 26 + bob - fy, 4.4, 8, 'rgba(255,138,61,0.5)');
      ell(x, sx + 3, sy - 11, 4.4, 7, 'rgba(255,170,80,0.6)'); ell(x, sx + 3, sy - 11, 2.2, 4, 'rgba(255,230,170,0.8)');
    }
    return outline(c, '#100c1b', 2);
  }

  /* =====================================================================
   * 오브젝트
   * ===================================================================== */
  function drawChest(open) {
    const c = cv(34, 32), x = ctxOf(c);
    const wood = '#7a5230', woodL = '#a27446', woodD = '#4a2f1c', brass = '#c9a24a', brassL = '#efd486', brassD = '#7d5e26';
    contactShadow(x, 17, 29, 15, 4, 0.4);
    // 바닥 상자
    R(x, 3, 15, 28, 14, wood); R(x, 3, 15, 28, 2, woodL); R(x, 3, 27, 28, 2, woodD);
    for (let i = 0; i < 3; i++) R(x, 6 + i * 9, 17, 1, 10, woodD);
    // 철제 띠
    R(x, 5, 15, 3, 14, brass); R(x, 26, 15, 3, 14, brass);
    R(x, 5, 15, 1, 14, brassL); R(x, 28, 15, 1, 14, brassD);
    if (!open) {
      // 돔형 뚜껑
      ell(x, 17, 10, 14, 6, woodD); R(x, 3, 9, 28, 7, wood); R(x, 3, 9, 28, 2, woodL);
      ell(x, 17, 8, 12, 4, wood);
      R(x, 5, 4, 3, 11, brass); R(x, 26, 4, 3, 11, brass); R(x, 5, 4, 1, 11, brassL);
      R(x, 8, 8, 18, 1, woodD);
      R(x, 14, 12, 6, 6, brass); R(x, 15, 14, 4, 3, '#3a2516'); R(x, 17, 14, 1, 3, brassL);
    } else {
      // 열린 뚜껑 (뒤로 젖힘)
      ell(x, 17, 5, 14, 4, woodD); R(x, 4, 2, 26, 7, wood); R(x, 4, 2, 26, 2, woodL); R(x, 4, 7, 26, 2, woodD);
      R(x, 6, 2, 3, 7, brass); R(x, 25, 2, 3, 7, brass);
      // 내부 금빛
      const g = x.createLinearGradient(0, 12, 0, 22); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#f2c14a'); g.addColorStop(1, '#b8822a');
      x.fillStyle = g; x.fillRect(6, 12, 22, 8);
      R(x, 15, 10, 4, 2, '#fffbe0');
      glow(x, 17, 15, 16, 'rgba(255,220,120,ALPHA)', 0.35);
    }
    return outline(c, '#2a1c12');
  }

  function drawJar() {
    const c = cv(24, 28), x = ctxOf(c);
    contactShadow(x, 12, 25, 9, 3, 0.36);
    ell(x, 12, 16, 8.4, 9, '#3a4658'); ell(x, 12, 15, 7.4, 7.6, '#5c6c86'); ell(x, 9, 12, 2.6, 3, '#93a6c2');
    R(x, 7, 6, 10, 4, '#33405a'); R(x, 6, 5, 12, 2, '#7a8aa8'); R(x, 10, 4, 4, 2, '#55627a');
    // 금 간 무늬 & 룬
    line(x, 13, 12, 15, 16, '#33405a', 1); line(x, 15, 16, 13, 20, '#33405a', 1);
    R(x, 8, 17, 2, 2, '#c9a24a'); R(x, 16, 18, 2, 2, '#c9a24a');
    return outline(c, '#1c2233');
  }

  function drawShrine() {
    const c = cv(42, 56), x = ctxOf(c);
    const st = '#5a5c70', stD = '#35364a', stL = '#8a8ca4', stLL = '#b2b4c8', gold = '#d9b55a', goldL = '#f3dc9a';
    contactShadow(x, 21, 52, 20, 5, 0.44);
    // 계단
    R(x, 4, 48, 34, 6, stD); R(x, 4, 48, 34, 1, stL); R(x, 7, 44, 28, 5, st); R(x, 7, 44, 28, 1, stLL);
    // 기둥
    R(x, 13, 24, 16, 21, st); R(x, 13, 24, 3, 21, stL); R(x, 26, 24, 3, 21, stD);
    for (let i = 0; i < 3; i++) R(x, 17, 28 + i * 5, 8, 2, stD);
    R(x, 19, 30, 4, 4, gold); R(x, 20, 31, 2, 2, goldL);
    // 화로
    R(x, 6, 17, 30, 5, st); R(x, 6, 17, 30, 2, stLL); R(x, 9, 22, 24, 3, stD);
    ell(x, 21, 17, 11, 4, '#c9542a'); ell(x, 21, 16, 7, 2.6, '#ff9a3d'); ell(x, 21, 15.6, 3.4, 1.4, '#ffe9a8');
    // 장식
    R(x, 4, 12, 3, 5, gold); R(x, 35, 12, 3, 5, gold); R(x, 19, 9, 4, 5, gold); R(x, 20, 10, 2, 3, goldL);
    R(x, 8, 11, 2, 3, stL); R(x, 32, 11, 2, 3, stL);
    return outline(c, '#1c1a28');
  }

  function drawSpring() {
    const c = cv(80, 72), x = ctxOf(c);
    const st = '#5a5c70', stD = '#33354a', stL = '#8a8ca4', stLL = '#b2b4c8';
    contactShadow(x, 40, 60, 38, 10, 0.46);
    // 바깥 테두리
    ell(x, 40, 48, 37, 18, stD); ell(x, 40, 45, 37, 18, st); ell(x, 40, 44, 34, 15.5, stL); ell(x, 40, 44, 31, 13.5, stD);
    // 물
    ell(x, 40, 45, 29, 12.4, '#12415c'); ell(x, 40, 44, 27, 11, '#1e6286'); ell(x, 40, 43, 21, 8, '#3a94b8'); ell(x, 40, 42, 14, 5, '#77c6de');
    ell(x, 33, 40, 7, 2.6, '#c8f0fa');
    // 룬 문양 테두리
    [0, 1, 2, 3, 4, 5].forEach(i => { const a = i * Math.PI / 3 + 0.3; const rx = 40 + Math.cos(a) * 32, ry = 44 + Math.sin(a) * 14.5; R(x, rx - 2, ry - 1, 4, 3, '#8fe0f4'); });
    // 중앙 치유 수정 기둥
    const cx = 40;
    poly(x, [[cx, 16], [cx + 8, 30], [cx + 5, 48], [cx - 5, 48], [cx - 8, 30]], '#2f7f96');
    poly(x, [[cx, 16], [cx + 8, 30], [cx + 5, 48], [cx, 48]], '#4fbcd8');
    poly(x, [[cx, 16], [cx + 3, 28], [cx + 2, 44], [cx, 44]], '#aef0ff');
    poly(x, [[cx, 16], [cx - 8, 30], [cx - 5, 48], [cx, 48]], '#3a9ab4');
    line(x, cx - 6, 30, cx - 3, 30, '#d6fbff', 1.4); line(x, cx + 3, 30, cx + 6, 30, '#d6fbff', 1.4);
    glow(x, cx, 30, 24, 'rgba(140,230,255,ALPHA)', 0.34);
    R(x, cx - 3, 48, 6, 6, stL); R(x, cx - 3, 48, 6, 1, stLL);
    return outline(c, '#181c2c');
  }

  function drawPortalArch() {
    const c = cv(56, 74), x = ctxOf(c);
    const st = '#3c3858', stL = '#67628e', stLL = '#938eb8', stD = '#221f38', rune = '#a98bff', runeL = '#e0d0ff';
    contactShadow(x, 28, 70, 26, 5, 0.42);
    // 기둥
    R(x, 2, 22, 11, 50, st); R(x, 2, 22, 3, 50, stL); R(x, 10, 22, 3, 50, stD); R(x, 2, 22, 1, 50, stLL);
    R(x, 43, 22, 11, 50, st); R(x, 43, 22, 3, 50, stL); R(x, 51, 22, 3, 50, stD);
    // 아치
    R(x, 2, 12, 52, 11, st); R(x, 2, 12, 52, 3, stLL); R(x, 9, 6, 38, 8, st); R(x, 9, 6, 38, 2, stL);
    R(x, 1, 67, 15, 6, stD); R(x, 40, 67, 15, 6, stD);
    // 룬 장식
    const rs = [12, 20, 28, 36]; rs.forEach((rx, i) => { R(x, rx + 3, 15, 3, 3, rune); if (i % 2 === 0) R(x, rx + 4, 16, 1, 1, runeL); });
    R(x, 26, 7, 4, 4, runeL); R(x, 6, 32, 2, 5, rune); R(x, 47, 32, 2, 5, rune); R(x, 6, 46, 2, 5, rune); R(x, 47, 46, 2, 5, rune);
    // 덩굴
    ell(x, 4, 26, 3, 2, '#3f7a56'); ell(x, 52, 55, 3, 2, '#3f7a56');
    return outline(c, '#131126');
  }

  function drawCampfire() {
    const c = cv(38, 30), x = ctxOf(c);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; ell(x, 19 + Math.cos(a) * 13, 22 + Math.sin(a) * 5.4, 3.8, 2.6, i % 2 ? '#5c6076' : '#3e4256'); }
    R(x, 6, 19, 26, 4, '#5a3d26'); R(x, 8, 15, 22, 4, '#7a5634'); R(x, 8, 15, 22, 1, '#9c744a'); R(x, 12, 21, 14, 3, '#3a2818');
    line(x, 10, 16, 28, 20, '#4a3220', 2);
    return outline(c, '#2a1a12');
  }

  function drawLamp() {
    const c = cv(18, 46), x = ctxOf(c);
    contactShadow(x, 9, 43, 7, 2.4, 0.36);
    R(x, 7, 17, 3, 27, '#3c3550'); R(x, 7, 17, 1, 27, '#62587e'); R(x, 5, 42, 7, 3, '#2a2438'); R(x, 6, 38, 5, 2, '#4a4262');
    // 등롱 (팔각)
    R(x, 3, 6, 11, 11, '#433a5c'); R(x, 3, 6, 11, 2, '#7a6e9c'); R(x, 4, 8, 9, 7, '#ffd97a'); R(x, 5, 9, 7, 4, '#fff0b8');
    R(x, 2, 4, 13, 3, '#4c4268'); R(x, 2, 4, 13, 1, '#8a7eb0'); R(x, 7, 2, 3, 2, '#7a6e9c');
    line(x, 8.5, 8, 8.5, 15, '#433a5c', 1);
    return outline(c, '#1e1a2e');
  }

  function drawBarrel() {
    const c = cv(24, 28), x = ctxOf(c);
    contactShadow(x, 12, 25, 10, 3, 0.38);
    ell(x, 12, 16, 8.4, 9.4, '#4a3020'); ell(x, 12, 15.4, 7.2, 8.4, '#76532f'); ell(x, 9, 12, 2.2, 3.2, '#9c7446');
    R(x, 3, 10, 18, 2, '#41435a'); R(x, 3, 20, 18, 2, '#41435a'); ell(x, 12, 8, 7.2, 2.8, '#84603a'); ell(x, 12, 8, 5.4, 1.8, '#5f4228');
    return outline(c, '#2a1c14');
  }

  function drawSign() {
    const c = cv(26, 30), x = ctxOf(c);
    contactShadow(x, 13, 27, 8, 2.6, 0.36);
    R(x, 11, 13, 3, 15, '#5a3d26'); R(x, 11, 13, 1, 15, '#82603e');
    poly(x, [[4, 4], [21, 4], [23, 6], [21, 8], [4, 8]], '#8a6238'); poly(x, [[4, 4], [21, 4], [22, 5], [4, 5]], '#b08456');
    R(x, 4, 10, 17, 4, '#6e4c2c'); R(x, 7, 6, 10, 1, '#3f2a18'); R(x, 7, 11, 8, 1, '#3f2a18');
    return outline(c, '#2a1c14');
  }

  function drawThrone() {
    const c = cv(68, 86), x = ctxOf(c);
    const st = '#241d36', stL = '#463a6a', stLL = '#665896', gold = '#c9a24a', goldL = '#efd486', crimson = '#7a1626', crimsonL = '#a82a3e';
    contactShadow(x, 33, 82, 32, 6, 0.46);
    // 발치 계단
    R(x, 2, 70, 62, 12, '#171226'); R(x, 2, 70, 62, 2, stL);
    // 좌판
    R(x, 12, 60, 42, 12, st); R(x, 12, 60, 42, 2, stLL);
    // 등받이
    R(x, 10, 22, 46, 42, st); R(x, 10, 22, 5, 42, stL); R(x, 51, 22, 5, 42, '#161022');
    poly(x, [[10, 22], [17, 4], [25, 22]], st); poly(x, [[24, 22], [33, 0], [42, 22]], st); poly(x, [[41, 22], [49, 4], [56, 22]], st);
    poly(x, [[17, 22], [33, 6], [49, 22]], crimson);
    R(x, 17, 28, 32, 26, crimson); R(x, 20, 31, 26, 18, crimsonL); R(x, 20, 46, 26, 3, '#5a0e1c');
    circ(x, 33, 40, 7, gold); circ(x, 33, 40, 5, '#ff7a5a'); circ(x, 33, 39, 2, '#ffe08a');
    // 팔걸이
    R(x, 7, 54, 50, 5, gold); R(x, 7, 54, 50, 1, goldL);
    R(x, 9, 63, 9, 10, stL); R(x, 48, 63, 9, 10, stL);
    // 화로 불씨
    R(x, 2, 28, 5, 26, st); R(x, 61, 28, 5, 26, st); ell(x, 4.5, 27, 3, 2.4, '#ff9a3d'); ell(x, 63.5, 27, 3, 2.4, '#ff9a3d');
    return outline(c, '#130e22', 2);
  }

  function drawTorch() {
    const c = cv(14, 26), x = ctxOf(c);
    R(x, 6, 9, 2, 13, '#4a3626'); R(x, 6, 9, 1, 13, '#74563a'); R(x, 4, 9, 6, 3, '#5c6076'); R(x, 2, 14, 10, 2, '#3e4256');
    poly(x, [[5, 9], [7, 2], [9, 9]], '#ff9a3d'); poly(x, [[6, 8], [7, 4], [8, 8]], '#ffe08a');
    return outline(c, '#2a1a12');
  }

  function drawSeal(open) {
    const c = cv(104, 76), x = ctxOf(c);
    if (open) {
      x.fillStyle = '#0b0814'; x.fillRect(8, 6, 88, 70);
      // 안쪽의 붉은 어둠
      const g = x.createLinearGradient(0, 6, 0, 76); g.addColorStop(0, 'rgba(90,30,40,0.4)'); g.addColorStop(1, 'rgba(20,8,18,0.1)');
      x.fillStyle = g; x.fillRect(12, 10, 80, 66);
      R(x, 0, 0, 12, 76, '#2a2238'); R(x, 92, 0, 12, 76, '#2a2238'); R(x, 0, 0, 104, 10, '#2a2238');
      R(x, 0, 0, 12, 76, '#3f3254'); R(x, 4, 10, 2, 60, '#62507e'); R(x, 96, 10, 2, 60, '#62507e');
      R(x, 0, 0, 104, 3, '#62507e'); R(x, 12, 10, 80, 2, '#4a3a70');
      return outline(c, '#15102a');
    }
    const st = '#2a2238', stL = '#54447a', stD = '#161024', gold = '#c9a54a', goldL = '#efd486';
    R(x, 6, 2, 92, 74, st); R(x, 6, 2, 92, 4, stL); R(x, 6, 72, 92, 4, stD);
    R(x, 6, 2, 4, 74, '#3f3254');
    // 문짝
    R(x, 14, 10, 36, 58, '#1c1630'); R(x, 54, 10, 36, 58, '#1c1630');
    R(x, 14, 10, 4, 58, stL); R(x, 50, 10, 2, 58, stD); R(x, 54, 10, 2, 58, stL); R(x, 86, 10, 4, 58, stD);
    for (let i = 0; i < 6; i++) R(x, 20 + i * 10, 14, 2, 54, '#120e22');
    // 사슬
    for (let i = 0; i < 14; i++) R(x, 12 + i * 6, 33, 3, 7, i % 2 ? '#5a5f7a' : '#3e425a');
    // 세 소켓
    [[28, 46, '#ffd05a'], [52, 46, '#7de0ff'], [76, 46, '#ff6a4a']].forEach(([sx, sy, col]) => {
      circ(x, sx, sy, 7, gold); circ(x, sx, sy, 5, '#1a1428'); circ(x, sx, sy, 3, col); circ(x, sx - 1, sy - 1, 1, '#ffffff');
    });
    const g = x.createLinearGradient(0, 10, 0, 68); g.addColorStop(0, 'rgba(164,139,255,0.26)'); g.addColorStop(0.5, 'rgba(164,139,255,0.08)'); g.addColorStop(1, 'rgba(164,139,255,0.26)');
    x.fillStyle = g; x.fillRect(14, 10, 76, 58);
    return outline(c, '#15102a');
  }

  function drawAltar() {
    const c = cv(40, 46), x = ctxOf(c);
    const st = '#2a2238', stL = '#54447a', stD = '#161024', gold = '#d9b55a', goldL = '#f3dc9a';
    contactShadow(x, 20, 42, 18, 4, 0.42);
    R(x, 4, 37, 32, 7, stD); R(x, 7, 33, 26, 5, st); R(x, 7, 33, 26, 1, stL);
    R(x, 13, 17, 14, 17, st); R(x, 13, 17, 3, 17, stL); R(x, 24, 17, 3, 17, stD);
    R(x, 5, 12, 30, 6, st); R(x, 5, 12, 30, 2, stL); R(x, 7, 9, 26, 4, st); R(x, 7, 9, 26, 1, stL);
    R(x, 18, 19, 4, 5, gold); R(x, 19, 20, 2, 3, goldL);
    R(x, 7, 8, 3, 3, gold); R(x, 30, 8, 3, 3, gold); R(x, 19, 5, 3, 4, gold);
    return outline(c, '#15102a');
  }

  /* ---------- 신규 랜드마크 소품 ---------- */
  function drawLorestone(read) {
    const c = cv(34, 50), x = ctxOf(c);
    const st = read ? '#4a4c5c' : '#565a6e', stL = read ? '#6e7084' : '#8c90a8', stLL = read ? '#8a8ca0' : '#b8bcd4', stD = '#2e3042';
    const rune = read ? '#5a7a8a' : '#8fe6ff', runeGlow = read ? 'rgba(90,140,160,ALPHA)' : 'rgba(120,225,255,ALPHA)';
    contactShadow(x, 17, 47, 13, 4, 0.42);
    // 받침
    R(x, 7, 43, 20, 5, stD); R(x, 7, 43, 20, 1, stL);
    // 비석 (기울어진 룬석)
    poly(x, [[10, 43], [11, 10], [17, 4], [23, 10], [24, 43]], st);
    poly(x, [[10, 43], [11, 10], [14, 8], [14, 43]], stL);
    poly(x, [[20, 43], [21, 10], [23, 10], [24, 43]], stD);
    poly(x, [[12, 12], [17, 6], [18, 12]], stLL);
    // 이끼
    ell(x, 12, 40, 4, 3, '#3f6b52'); ell(x, 23, 30, 3, 2.4, '#365a48');
    // 룬 문양
    if (!read) glow(x, 17, 24, 16, runeGlow, 0.35);
    R(x, 16, 13, 2, 5, rune); R(x, 14, 16, 6, 2, rune);
    R(x, 15, 21, 4, 4, rune); R(x, 16, 24, 2, 4, rune);
    R(x, 13, 30, 3, 2, rune); R(x, 18, 32, 2, 4, rune); R(x, 15, 37, 5, 2, rune);
    if (!read) { R(x, 17, 9, 2, 2, '#ffffff'); R(x, 11, 26, 1, 1, '#e6fbff'); R(x, 23, 20, 1, 1, '#e6fbff'); }
    return outline(c, read ? '#1c1e2e' : '#1a2030');
  }

  function drawRuneBrazier(on) {
    const c = cv(34, 46), x = ctxOf(c);
    const st = '#4f4c62', stD = '#2e2c40', stL = '#7c7894', rune = on ? '#ffe08a' : '#7a6cc8', runeGlow = on ? 'rgba(255,200,110,ALPHA)' : 'rgba(130,110,220,ALPHA)';
    contactShadow(x, 17, 43, 13, 4, 0.42);
    // 받침 · 기둥
    R(x, 8, 38, 18, 6, stD); R(x, 8, 38, 18, 1, stL);
    R(x, 13, 20, 8, 19, st); R(x, 13, 20, 2, 19, stL); R(x, 19, 20, 2, 19, stD);
    R(x, 15, 26, 4, 2, rune); R(x, 15, 31, 4, 2, rune);
    // 화로 대야
    poly(x, [[4, 16], [9, 22], [25, 22], [30, 16]], stD);
    R(x, 4, 13, 26, 5, st); R(x, 4, 13, 26, 2, stL);
    ell(x, 17, 14, 10, 3.4, on ? '#ff9a3d' : '#3a3558'); ell(x, 17, 13.4, 6, 2, on ? '#ffe08a' : '#5a4c8a');
    R(x, 3, 15, 3, 4, rune); R(x, 28, 15, 3, 4, rune); R(x, 16, 9, 3, 4, rune);
    if (on) glow(x, 17, 11, 18, runeGlow, 0.5);
    return outline(c, '#17141f');
  }

  function drawCrystalCluster(hue) {
    const c = cv(36, 40), x = ctxOf(c);
    const pal = hue === 'teal' ? ['#2f7f86', '#4fbcc2', '#9af0ec', '#e0fffc'] : ['#6a3a8a', '#9a5cc8', '#d0a0f0', '#f6e6ff'];
    contactShadow(x, 18, 37, 13, 4, 0.38);
    const shards = [[12, 38, 8, 22, -4], [20, 38, 10, 28, 3], [27, 38, 7, 16, 8], [16, 38, 6, 14, 6], [24, 38, 5, 12, -6]];
    for (const [bx, by, w, h, lean] of shards) {
      poly(x, [[bx - w / 2, by], [bx - w / 2 + lean * 0.4, by - h * 0.7], [bx + lean, by - h], [bx + w / 2 + lean * 0.4, by - h * 0.7], [bx + w / 2, by]], pal[0]);
      poly(x, [[bx - w / 2 + 1, by - 2], [bx - w / 2 + 1 + lean * 0.4, by - h * 0.7], [bx + lean, by - h], [bx + lean * 0.5, by - 2]], pal[1]);
      poly(x, [[bx + lean * 0.5, by - h + 3], [bx + lean + 1, by - h], [bx + lean * 0.5 + 2, by - h * 0.55]], pal[3]);
      line(x, bx + lean, by - h + 2, bx + lean, by - h * 0.5, pal[2], 1);
    }
    // 바닥 작은 수정
    ell(x, 7, 35, 4, 2.4, pal[0]); ell(x, 30, 34, 3, 2, pal[0]); ell(x, 7, 34, 2, 1.2, pal[2]);
    glow(x, 18, 26, 20, hue === 'teal' ? 'rgba(140,240,240,ALPHA)' : 'rgba(190,130,240,ALPHA)', 0.28);
    return outline(c, '#161b2c');
  }

  function drawBrokenStatue() {
    const c = cv(36, 54), x = ctxOf(c);
    const st = '#5c5c70', stL = '#8a8a9e', stLL = '#b2b2c6', stD = '#343446';
    contactShadow(x, 18, 50, 15, 4.4, 0.44);
    // 좌대
    R(x, 4, 44, 28, 7, stD); R(x, 4, 44, 28, 2, stL); R(x, 8, 40, 20, 5, st);
    // 부러진 몸통
    poly(x, [[11, 40], [11, 20], [15, 15], [20, 19], [22, 40]], st);
    poly(x, [[11, 40], [11, 20], [14, 17], [14, 40]], stL);
    R(x, 21, 30, 9, 5, st); R(x, 21, 30, 9, 1, stL); // 부러진 팔
    R(x, 25, 34, 4, 3, stD);
    // 머리 (깨진 투구)
    ell(x, 17, 12, 6.4, 6.4, st); R(x, 14, 11, 7, 2, '#212030'); R(x, 16, 15, 2, 4, stD);
    poly(x, [[11, 9], [17, 3], [20, 8], [16, 8], [14, 11]], stL);
    // 금 간 흠 & 이끼
    line(x, 16, 22, 18, 28, stD, 1.4); line(x, 18, 28, 15, 33, stD, 1.4);
    ell(x, 12, 24, 4, 2.4, '#3f6b52'); ell(x, 6, 47, 5, 2.4, '#35604a'); ell(x, 21, 12, 2.4, 1.6, '#3f6b52');
    R(x, 20, 21, 3, 4, '#c9a24a'); // 남은 문장
    return outline(c, '#1c1c2c');
  }

  function drawFlag(banner) {
    const c = cv(30, 54), x = ctxOf(c);
    const col = banner || '#7a2a3a', colL = hx(col, 0.14), colD = hx(col, -0.16);
    R(x, 13, 6, 3, 46, '#5a3d2a'); R(x, 13, 6, 1, 46, '#8a6444'); R(x, 11, 50, 7, 3, '#3a2a1c');
    circ(x, 14.5, 5, 2.4, '#c9a24a'); circ(x, 14.5, 4.4, 1.2, '#f3dc9a');
    // 나부끼는 깃발
    poly(x, [[16, 8], [29, 11], [27, 17], [29, 23], [16, 26]], col);
    poly(x, [[16, 8], [24, 10], [23, 16], [16, 17]], colL);
    poly(x, [[16, 21], [27, 20], [29, 23], [16, 26]], colD);
    R(x, 20, 14, 3, 3, '#d9b55a'); R(x, 21, 13, 1, 5, '#f3dc9a'); R(x, 19, 15, 5, 1, '#f3dc9a');
    return outline(c, '#201824');
  }

  function drawBrazier(hue) {
    const c = cv(30, 34), x = ctxOf(c);
    const iron = '#3c3648', ironL = '#665e7e', ironD = '#231f30';
    const ember = hue === 'red' ? '#c9442a' : '#c96a2a';
    contactShadow(x, 15, 31, 12, 3.6, 0.4);
    // 삼각 발
    line(x, 15, 18, 7, 31, iron, 2.4); line(x, 15, 18, 23, 31, iron, 2.4); line(x, 15, 18, 15, 32, ironD, 2.4);
    R(x, 5, 30, 20, 2, ironD);
    // 대야
    poly(x, [[4, 12], [8, 20], [22, 20], [26, 12]], iron);
    R(x, 4, 10, 22, 4, iron); R(x, 4, 10, 22, 1, ironL);
    ell(x, 15, 11, 8, 2.6, ember); ell(x, 15, 10.4, 5, 1.6, '#ffbe5e');
    R(x, 3, 12, 2, 4, ironL); R(x, 25, 12, 2, 4, ironL);
    return outline(c, '#1a1624');
  }

  function drawSarcophagus() {
    const c = cv(44, 42), x = ctxOf(c);
    const st = '#51546a', stL = '#7c8098', stD = '#2f3144';
    contactShadow(x, 22, 38, 20, 4.4, 0.46);
    // 석관 몸체
    R(x, 4, 18, 36, 20, st); R(x, 4, 18, 36, 2, stL); R(x, 4, 36, 36, 3, stD); R(x, 4, 18, 3, 20, stL); R(x, 37, 18, 3, 20, stD);
    // 뚜껑 (계단형)
    poly(x, [[2, 18], [8, 10], [36, 10], [42, 18]], stD);
    R(x, 8, 8, 28, 4, st); R(x, 8, 8, 28, 1, stL);
    // 조각상 안면
    ell(x, 22, 14, 5, 4, stL); ell(x, 22, 14, 3.4, 2.8, st); R(x, 20, 13, 1.6, 2, '#1e2030'); R(x, 22.4, 13, 1.6, 2, '#1e2030');
    // 룬 띠 & 십자
    R(x, 6, 24, 32, 2, '#c9a24a'); R(x, 21, 21, 2, 8, '#c9a24a');
    R(x, 10, 29, 3, 3, '#7de0ff'); R(x, 31, 29, 3, 3, '#7de0ff');
    line(x, 15, 21, 18, 25, stD, 1); ell(x, 8, 34, 4, 2, '#3f6b52');
    return outline(c, '#1c1e2e');
  }

  function drawSoulfire() {
    const c = cv(22, 26), x = ctxOf(c);
    contactShadow(x, 11, 23, 8, 2.6, 0.34);
    R(x, 6, 18, 10, 5, '#3c3e54'); R(x, 6, 18, 10, 1, '#6e7088'); R(x, 4, 21, 14, 2, '#2a2c40');
    ell(x, 11, 17, 5, 2.2, '#2a5f8a'); ell(x, 11, 16.6, 3, 1.4, '#7fd8ff');
    return outline(c, '#161b2e');
  }

  function drawFloatDebris() {
    const c = cv(30, 26), x = ctxOf(c);
    poly(x, [[4, 14], [10, 7], [20, 5], [27, 12], [22, 20], [11, 21]], '#2c2238');
    poly(x, [[6, 13], [11, 8], [19, 7], [25, 12], [20, 16], [11, 16]], '#40304e');
    poly(x, [[11, 8], [19, 7], [22, 10], [14, 11]], '#5c466e');
    // 아래쪽 용암 발광
    line(x, 9, 19, 21, 18, '#c9542a', 2); line(x, 13, 21, 19, 20, '#ff9a3d', 1.4); line(x, 6, 16, 10, 20, '#8a3a24', 1.4);
    glow(x, 15, 20, 12, 'rgba(255,140,60,ALPHA)', 0.32);
    return outline(c, '#1a1426');
  }

  function drawRuneSlab() { // 마을 광장 중앙의 에테르 룬 문양 석판 (바닥 데칼, 128x84)
    const c = cv(128, 84), x = ctxOf(c);
    const cx = 64, cy = 42;
    // 돌 바탕 타원
    ell(x, cx, cy, 60, 38, 'rgba(56,50,74,0.85)'); ell(x, cx, cy, 56, 35, 'rgba(74,68,98,0.9)'); ell(x, cx, cy, 50, 31, 'rgba(60,58,86,0.9)');
    // 외곽 룬 링
    x.save(); x.translate(cx, cy); x.scale(1, 0.62);
    x.strokeStyle = 'rgba(232,193,90,0.75)'; x.lineWidth = 2.4; x.beginPath(); x.arc(0, 0, 50, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(232,193,90,0.4)'; x.lineWidth = 1.4; x.beginPath(); x.arc(0, 0, 43, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(150,200,255,0.5)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 28, 0, Math.PI * 2); x.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      x.save(); x.rotate(a); x.fillStyle = i % 3 === 0 ? 'rgba(255,224,138,0.9)' : 'rgba(143,224,255,0.75)';
      x.fillRect(-1.6, -49, 3.2, 7); if (i % 3 === 0) { x.fillRect(-4, -46, 2, 2); x.fillRect(2, -46, 2, 2); }
      x.restore();
    }
    // 내접 삼각형 · 별
    x.strokeStyle = 'rgba(232,193,90,0.7)'; x.lineWidth = 2;
    x.beginPath();
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 3; const px = Math.cos(a) * 28, py = Math.sin(a) * 28; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); }
    x.closePath(); x.stroke();
    x.beginPath();
    for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i * Math.PI * 2 / 3; const px = Math.cos(a) * 28, py = Math.sin(a) * 28; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); }
    x.closePath(); x.stroke();
    x.restore();
    // 중앙 잔불 문양
    glow(x, cx, cy, 20, 'rgba(255,210,120,ALPHA)', 0.35);
    ell(x, cx, cy, 8, 5, '#c9923a'); ell(x, cx, cy, 5.4, 3.4, '#ffe08a'); ell(x, cx, cy - 1, 2.4, 1.6, '#fffbe8');
    return c;
  }

  /* ---------- 루미 (잔불 정령) 4프레임 ---------- */
  function drawLumi(f) {
    const c = cv(26, 26), x = ctxOf(c);
    const bob = [0, -1, 0, 1][f], cx = 13, cy = 13 + bob;
    // 꼬리 불꽃
    poly(x, [[cx - 3, cy + 4], [cx, cy + 12 + f % 2], [cx + 3, cy + 4]], '#3fbfae');
    poly(x, [[cx - 1.5, cy + 4], [cx, cy + 10], [cx + 1.5, cy + 4]], '#9af0e0');
    // 날개 (빛살)
    const fl = f % 2 ? 2 : 0;
    ell(x, cx - 8, cy - 1, 5, 2.4, 'rgba(160,245,230,0.75)'); ell(x, cx + 8, cy - 1, 5, 2.4, 'rgba(160,245,230,0.75)');
    ell(x, cx - 7, cy - 4 - fl * 0.4, 3.4, 1.8, 'rgba(255,230,150,0.65)'); ell(x, cx + 7, cy - 4 - fl * 0.4, 3.4, 1.8, 'rgba(255,230,150,0.65)');
    // 핵
    glow(x, cx, cy, 12, 'rgba(255,220,130,ALPHA)', 0.5);
    circ(x, cx, cy, 6.4, '#c98a3a'); circ(x, cx, cy, 5.2, '#ffd870'); circ(x, cx - 1, cy - 1, 3.2, '#fff3c4'); circ(x, cx - 1.5, cy - 1.6, 1.4, '#ffffff');
    // 눈
    circ(x, cx - 2, cy, 0.9, '#2a3a4a'); circ(x, cx + 2, cy, 0.9, '#2a3a4a');
    return outline(c, '#1c3a4a', 1);
  }

  /* =====================================================================
   * 건물 (타일 32px 기준) — 유색 외곽선·AO·디테일
   * ===================================================================== */
  function drawBuilding(style, tw, th) {
    const W = tw * 32, H = th * 32 + 44, c = cv(W + 20, H + 14), x = ctxOf(c);
    const ox = 10, oy = 4;
    function rect(px, py, w, h, col) { R(x, ox + px, oy + py, w, h, col); }
    const wallY = 56;
    function windows(list) {
      list.forEach(([wx, wy, ww, wh]) => {
        rect(wx - 4, wy - 4, ww + 8, wh + 8, '#4a2f18');
        rect(wx, wy, ww, wh, '#ffd97a'); rect(wx, wy, ww, 3, '#fff0b0'); rect(wx + Math.floor(ww / 2) - 1, wy, 2, wh, '#4a2f18'); rect(wx, wy + Math.floor(wh / 2) - 1, ww, 2, '#4a2f18');
        rect(wx - 4, wy + wh + 4, ww + 8, 3, '#5c3a1a');
        rect(wx - 5, wy + wh + 7, ww + 10, 2, 'rgba(40,24,12,0.5)');
        // 창가의 빛 번짐
        const gg = x.createRadialGradient(ox + wx + ww / 2, oy + wy + wh / 2, 2, ox + wx + ww / 2, oy + wy + wh / 2, ww * 1.6);
        gg.addColorStop(0, 'rgba(255,210,120,0.28)'); gg.addColorStop(1, 'rgba(255,210,120,0)');
        x.fillStyle = gg; x.fillRect(ox + wx - ww, oy + wy - wh, ww * 3, wh * 3);
      });
    }
    let roofTop = 8;
    if (style === 'elder') {
      const wy = wallY, wh = H - wy - 6;
      // 초가 지붕 (겹겹의 볏단)
      poly(x, [[ox + 2, oy + wy + 8], [ox + W / 2, oy + 2], [ox + W - 2, oy + wy + 8]], '#8a642e');
      poly(x, [[ox + 10, oy + wy + 4], [ox + W / 2, oy + 6], [ox + W - 10, oy + wy + 4]], '#b08240');
      poly(x, [[ox + 22, oy + 4], [ox + W / 2, oy + 2], [ox + W - 22, oy + 4], [ox + W / 2, oy + 12]], '#c9984a');
      rect(10, wy + 1, W - 20, 9, '#6e4e22'); rect(10, wy + 1, W - 20, 2, '#d9a858'); rect(10, wy + 8, W - 20, 2, '#4a3418');
      for (let i = 0; i < 9; i++) rect(22 + i * ((W - 44) / 8), 18 + (i % 3) * 6, 4, 26, 'rgba(70,46,18,0.28)');
      // 굴뚝
      rect(W - 60, 12, 22, 36, '#6c6a7c'); rect(W - 60, 12, 22, 5, '#9997ac'); rect(W - 60, 12, 5, 36, '#88869a'); rect(W - 64, 8, 30, 5, '#4c4a5c');
      // 회벽
      rect(0, wy + 8, W, wh, '#d6c6a4'); rect(0, wy + 8, W, 7, '#b3a17c'); rect(0, H - 13, W, 7, '#8f7c5c');
      rect(0, H - 6, W, 6, '#6e5e44');
      // 목조 프레임
      [0, W / 2 - 22, W - 9].forEach(fx => { rect(fx, wy + 8, 9, wh, '#6a4526'); rect(fx, wy + 8, 3, wh, '#8c6238'); rect(fx + 6, wy + 8, 3, wh, '#49301a'); });
      rect(0, wy + 8, W, 9, '#6a4526'); rect(0, wy + 8, W, 3, '#8c6238'); rect(0, H - 24, W, 6, '#6a4526'); rect(0, H - 24, W, 2, '#8c6238');
      // 대각선 버팀목
      line(x, ox + 9, oy + wy + 30, ox + 44, oy + wy + 16, '#5a3a20', 4); line(x, ox + W - 9, oy + wy + 30, ox + W - 44, oy + wy + 16, '#5a3a20', 4);
      // 문 (아치형)
      rect(W / 2 - 22, H - 64, 44, 58, '#3e2614'); ell(x, ox + W / 2, oy + H - 64, 22, 10, '#3e2614');
      rect(W / 2 - 18, H - 60, 36, 54, '#7a4c28'); ell(x, ox + W / 2, oy + H - 60, 18, 8, '#7a4c28');
      rect(W / 2 - 18, H - 60, 36, 4, '#9c6c40'); rect(W / 2 - 1, H - 62, 2, 56, '#5c3a1e');
      rect(W / 2 + 9, H - 34, 5, 5, '#e8c15a'); rect(W / 2 + 9, H - 34, 2, 2, '#fff3c4');
      // 달빛 등불
      rect(W / 2 - 34, H - 54, 7, 9, '#3e2614'); rect(W / 2 - 33, H - 53, 5, 7, '#ffd97a');
      rect(W / 2 + 27, H - 54, 7, 9, '#3e2614'); rect(W / 2 + 28, H - 53, 5, 7, '#ffd97a');
      // 창문 + 꽃상자
      windows([[W / 2 - 90, wy + 30, 32, 26], [W / 2 + 58, wy + 30, 32, 26]]);
      rect(W / 2 - 94, wy + 60, 40, 7, '#5c3a1c'); rect(W / 2 + 54, wy + 60, 40, 7, '#5c3a1c');
      for (let i = 0; i < 7; i++) { rect(W / 2 - 92 + i * 6, wy + 55, 3, 5, i % 2 ? '#d98fa0' : '#e8cf78'); rect(W / 2 + 56 + i * 6, wy + 55, 3, 5, i % 2 ? '#e8cf78' : '#b79ad9'); }
      // 박공 문장
      poly(x, [[ox + W / 2 - 16, oy + H - 72], [ox + W / 2 + 16, oy + H - 72], [ox + W / 2, oy + H - 88]], '#c9a24a');
      circ(x, ox + W / 2, oy + H - 76, 5, '#7a4c28'); circ(x, ox + W / 2, oy + H - 76, 3, '#ffd870');
      // 담쟁이
      for (let i = 0; i < 10; i++) ell(x, ox + 7 + (i % 3) * 5, oy + wy + 16 + i * 10, 5, 4, i % 2 ? '#467a4a' : '#36623e');
    } else if (style === 'forge') {
      const wy = 54, wh = H - wy - 6;
      // 석조 벽
      rect(0, wy + 4, W, wh, '#52505e'); rect(0, wy + 4, W, 9, '#75738a');
      for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { if ((i + j) % 2 === 0) rect(6 + i * 21, wy + 17 + j * 18, 17, 13, '#44424f'); else rect(6 + i * 21, wy + 17 + j * 18, 17, 13, '#5e5c70'); }
      // 슬레이트 지붕
      rect(0, wy - 10, W, 20, '#363446'); rect(0, wy - 10, W, 4, '#54526a'); rect(0, wy + 5, W, 5, '#222032');
      for (let i = 0; i < 11; i++) { rect(4 + i * 18, wy - 6, 2, 13, '#2a2838'); rect(4 + i * 18, wy - 2, 18, 1, '#403e52'); }
      // 굴뚝
      rect(W - 48, 6, 28, 52, '#44424f'); rect(W - 48, 6, 28, 5, '#7a788c'); rect(W - 48, 6, 6, 52, '#63617a'); rect(W - 52, 2, 36, 6, '#2a2838');
      // 용광로
      rect(12, H - 68, 48, 62, '#1c1a24'); ell(x, ox + 36, oy + H - 68, 24, 9, '#1c1a24');
      rect(16, H - 64, 40, 58, '#2a1a14');
      const g = x.createLinearGradient(0, oy + H - 58, 0, oy + H - 6); g.addColorStop(0, '#ffe08a'); g.addColorStop(0.45, '#ff8a2a'); g.addColorStop(1, '#8f2410');
      x.fillStyle = g; x.fillRect(ox + 21, oy + H - 52, 30, 44);
      rect(20, H - 68, 32, 5, '#3a3d52'); rect(20, H - 68, 32, 1, '#6a6e8a');
      glow(x, ox + 36, oy + H - 30, 54, 'rgba(255,140,60,ALPHA)', 0.35);
      // 문
      rect(W / 2 - 16, H - 62, 36, 56, '#261812'); rect(W / 2 - 12, H - 58, 28, 52, '#694526'); rect(W / 2 - 12, H - 58, 28, 4, '#8c6238'); rect(W / 2 + 8, H - 34, 4, 4, '#c9a54a');
      // 간판 (모루)
      rect(W - 66, H - 70, 36, 28, '#32241a'); rect(W - 62, H - 66, 28, 20, '#c9a24a'); rect(W - 56, H - 62, 16, 5, '#32241a'); rect(W - 51, H - 57, 6, 8, '#32241a');
      rect(W - 66, H - 70, 36, 2, '#8c6a32');
      // 무기 거치대
      rect(W - 22, H - 48, 14, 42, '#5c3d24'); rect(W - 20, H - 42, 3, 28, '#b8c0d4'); rect(W - 14, H - 44, 3, 30, '#b8c0d4'); rect(W - 22, H - 36, 14, 3, '#3a2a1a');
    } else if (style === 'healer') {
      const wy = 54, wh = H - wy - 6;
      // 이끼 낀 지붕
      poly(x, [[ox - 2, oy + wy + 10], [ox + W / 2, oy + 2], [ox + W + 2, oy + wy + 10]], '#356a46');
      poly(x, [[ox + 12, oy + wy + 5], [ox + W / 2, oy + 8], [ox + W - 12, oy + wy + 5]], '#4f8e5c');
      poly(x, [[ox + 24, oy + 12], [ox + W / 2, oy + 8], [ox + W - 24, oy + 12], [ox + W / 2, oy + 22]], '#72b078');
      rect(6, wy + 2, W - 12, 9, '#274f34'); rect(6, wy + 2, W - 12, 2, '#6fb07c');
      for (let i = 0; i < 8; i++) ell(x, ox + 14 + i * ((W - 28) / 7), oy + 24 + (i % 2) * 8, 10, 4.4, i % 2 ? '#4a8e52' : '#316a3c');
      // 회벽
      rect(0, wy + 8, W, wh, '#dfd9c8'); rect(0, wy + 8, W, 7, '#b6ae98'); rect(0, H - 13, W, 7, '#9a917c'); rect(0, H - 6, W, 6, '#7a715e');
      [0, W / 2 - 20, W - 7].forEach(fx => { rect(fx, wy + 8, 7, wh, '#6f5336'); rect(fx, wy + 8, 2, wh, '#91724e'); });
      // 둥근 창
      circ(x, ox + W / 2, oy + wy + 36, 16, '#48301c'); circ(x, ox + W / 2, oy + wy + 36, 12, '#b8e0f0'); circ(x, ox + W / 2 - 4, oy + wy + 32, 4, '#e6f8ff');
      rect(W / 2 - 1, wy + 25, 2, 22, '#48301c'); rect(W / 2 - 12, wy + 35, 24, 2, '#48301c');
      // 문
      rect(W / 2 - 16, H - 58, 32, 52, '#48301c'); ell(x, ox + W / 2, oy + H - 58, 16, 7, '#48301c');
      rect(W / 2 - 12, H - 54, 24, 48, '#4f9264'); ell(x, ox + W / 2, oy + H - 54, 12, 5, '#4f9264');
      rect(W / 2 - 12, H - 54, 24, 4, '#7bc487'); rect(W / 2 + 5, H - 32, 3, 4, '#e8c15a');
      // 잎 문장
      circ(x, ox + W / 2, oy + H - 70, 10, '#e8e2d2'); circ(x, ox + W / 2, oy + H - 70, 8, '#3f7a4a'); R(x, ox + W / 2 - 1, oy + H - 76, 2, 12, '#d8f0c0'); R(x, ox + W / 2 - 5, oy + H - 72, 10, 2, '#d8f0c0');
      // 허브 다발
      [[18, wy + 18], [W - 22, wy + 18], [18, wy + 46], [W - 22, wy + 46]].forEach(([hx2, hy], i) => { rect(hx2 - 2, hy, 4, 12, '#b08a52'); ell(x, ox + hx2, oy + hy + 16, 6.4, 5, i % 2 ? '#6fa860' : '#4f8e5c'); rect(hx2 - 3, hy - 2, 6, 3, '#7a5c3c'); });
    } else if (style === 'inn') {
      const wy = 58, wh = H - wy - 6;
      poly(x, [[ox + 0, oy + wy + 10], [ox + W / 2, oy + 2], [ox + W, oy + wy + 10]], '#8a4028');
      poly(x, [[ox + 14, oy + wy + 5], [ox + W / 2, oy + 9], [ox + W - 14, oy + wy + 5]], '#ad5634');
      poly(x, [[ox + 26, oy + 13], [ox + W / 2, oy + 9], [ox + W - 26, oy + 13], [ox + W / 2, oy + 22]], '#c66a40');
      rect(6, wy + 2, W - 12, 9, '#5e2818'); rect(6, wy + 2, W - 12, 2, '#9a4a2c');
      for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) rect(14 + i * 18 + (r % 2) * 9, 14 + r * 14, 2, 10, 'rgba(55,22,12,0.36)');
      // 굴뚝
      rect(W - 54, 4, 24, 44, '#67647a'); rect(W - 54, 4, 24, 5, '#9390a6'); rect(W - 58, 0, 32, 5, '#43415a');
      // 벽
      rect(0, wy + 8, W, wh, '#d2c2a0'); rect(0, wy + 8, W, 7, '#6a4526'); rect(0, wy + 8, W, 2, '#8c6238');
      [0, W / 3 - 4, 2 * W / 3 - 4, W - 8].forEach(fx => { rect(fx, wy + 8, 8, wh, '#6a4526'); rect(fx + 5, wy + 8, 3, wh, '#4a301a'); });
      rect(0, wy + Math.floor(wh / 2), W, 6, '#6a4526'); rect(0, wy + Math.floor(wh / 2), W, 2, '#8c6238');
      for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) rect(6 + i * 22 + (j % 2) * 10, wy + Math.floor(wh / 2) + 10 + j * 13, 17, 9, (i + j) % 2 ? '#85808e' : '#6e6a78');
      windows([[W / 3 - 26, wy + 20, 26, 20], [2 * W / 3 - 16, wy + 20, 26, 20]]);
      // 문
      rect(W / 2 - 18, H - 58, 36, 52, '#48301c'); rect(W / 2 - 14, H - 54, 28, 48, '#7a4a26'); rect(W / 2 - 14, H - 54, 28, 4, '#9c6c40'); rect(W / 2 + 8, H - 32, 4, 4, '#e8c15a'); rect(W / 2 - 1, H - 54, 2, 48, '#5c3a1e');
      // 맥주잔 간판
      rect(W / 2 + 26, H - 62, 4, 14, '#3a2a1a'); rect(W / 2 + 18, H - 52, 22, 17, '#3a2a1a'); rect(W / 2 + 20, H - 50, 18, 13, '#e8c15a'); rect(W / 2 + 24, H - 47, 8, 8, '#7a4a24'); rect(W / 2 + 32, H - 46, 3, 5, '#7a4a24');
      rect(W / 2 - 44, H - 58, 6, 8, '#ffd97a'); rect(W / 2 + 38, H - 58, 6, 8, '#ffd97a');
    }
    // 건물 하단 접지 AO
    const ao = x.createLinearGradient(0, oy + H - 14, 0, oy + H + 12);
    ao.addColorStop(0, 'rgba(8,8,18,0)'); ao.addColorStop(0.45, 'rgba(8,8,18,0.45)'); ao.addColorStop(1, 'rgba(8,8,18,0)');
    x.fillStyle = ao; x.fillRect(ox - 6, oy + H - 14, W + 12, 26);
    return outline(c, style === 'healer' ? '#243a2e' : style === 'forge' ? '#241e30' : '#2c1c18', 2);
  }

  /* =====================================================================
   * 타일 (32x32) — 저채도·색상 이동 팔레트, 격자감 최소화
   * ===================================================================== */
  function grain(x, base, cols, n, seed) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const px = Math.floor(r() * 30), py = Math.floor(r() * 30), s = 1 + Math.floor(r() * 2);
      x.fillStyle = cols[Math.floor(r() * cols.length)];
      x.fillRect(px, py, s, s);
    }
  }
  function blades(x, r, n, cols) {
    for (let i = 0; i < n; i++) {
      const px = 2 + Math.floor(r() * 27), py = 4 + Math.floor(r() * 25), h = 2 + Math.floor(r() * 3);
      x.fillStyle = cols[Math.floor(r() * cols.length)];
      x.fillRect(px, py - h, 1, h + 1);
      if (r() < 0.45) x.fillRect(px - 1, py - h + 1, 1, 1);
    }
  }
  function pebbles(x, r, n, c1, c2) {
    for (let i = 0; i < n; i++) {
      const px = 4 + Math.floor(r() * 22), py = 4 + Math.floor(r() * 22), rx = 1.4 + r() * 1.6, ry = 0.9 + r() * 0.9;
      x.fillStyle = 'rgba(40,34,30,0.28)'; x.beginPath(); x.ellipse(px + 1.2, py + 1.4, rx, ry, 0.2, 0, Math.PI * 2); x.fill();
      x.fillStyle = c1; x.beginPath(); x.ellipse(px + 1, py + 1, rx, ry, 0.2, 0, Math.PI * 2); x.fill();
      x.fillStyle = c2; x.beginPath(); x.ellipse(px + 0.4, py + 0.5, rx * 0.55, ry * 0.5, 0.2, 0, Math.PI * 2); x.fill();
    }
  }

  function tileVillage(ch, v, frame) {
    const c = cv(32, 32), x = ctxOf(c);
    const seed = 100 + (v % 4) * 17;
    const r = rng(seed);
    if (ch === '.' || ch === ',') {
      R(x, 0, 0, 32, 32, '#4b6a42');
      // 유기적 풀결 패치 (색 이동: 청록 그림자 · 올리브 하이라이트)
      for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? 'rgba(47,80,58,0.5)' : 'rgba(104,128,72,0.42)'; x.beginPath(); x.ellipse(4 + r() * 24, 4 + r() * 24, 5 + r() * 5, 3 + r() * 3.4, r() * 3, 0, Math.PI * 2); x.fill(); }
      grain(x, '#4b6a42', ['#3f5c3e', '#587a4a', '#43613f', '#65845a'], 16, seed + 3);
      blades(x, r, 7, ['#6f8e52', '#7c9a5a', '#3a5a40', '#86a462']);
      // 황혼의 따스한 빛 얼룩
      x.fillStyle = 'rgba(196,170,96,0.10)'; x.beginPath(); x.ellipse(8 + r() * 16, 8 + r() * 16, 10, 6, 0, 0, Math.PI * 2); x.fill();
      if (ch === ',') {
        const fl = ['#d793a4', '#e8cf7e', '#e6e0d0', '#b79ad4'];
        for (let i = 0; i < 4; i++) { const px = 4 + Math.floor(r() * 23), py = 5 + Math.floor(r() * 21); R(x, px, py + 2, 1, 3, '#3d6a42'); R(x, px - 1, py, 3, 2, fl[(i + v) % 4]); R(x, px, py, 1, 1, '#fff3c8'); }
      } else if (v % 4 === 1) pebbles(x, r, 2, '#7d7768', '#a09a88');
      else if (v % 4 === 2) { for (let i = 0; i < 2; i++) { const px = 5 + Math.floor(r() * 20), py = 5 + Math.floor(r() * 20); R(x, px, py, 3, 1, '#3f7a48'); R(x, px + 1, py + 1, 2, 1, '#558f58'); R(x, px - 1, py, 1, 1, '#558f58'); } }
    }
    else if (ch === '=') {
      // 마을 광장·길: 마모된 세피아 판석 + 부드러운 먼지 결 (격자·도넛 조약돌 제거)
      R(x, 0, 0, 32, 32, '#8a7960');
      for (let i = 0; i < 3; i++) { x.fillStyle = i % 2 ? 'rgba(104,90,70,0.35)' : 'rgba(160,142,112,0.28)'; x.beginPath(); x.ellipse(4 + r() * 24, 4 + r() * 24, 8 + r() * 6, 5 + r() * 4, r() * 3, 0, Math.PI * 2); x.fill(); }
      grain(x, '#8a7960', ['#93826a', '#7e6e57', '#88775f', '#9c8a70'], 14, seed + 11);
      // 낮은 대비의 비정형 판석 1~3장 (두 겹 타원으로 울퉁불퉁하게 · 먼지에 묻힌 듯 부드럽게)
      const ns = 1 + (v % 2 === 0 ? 1 : 0) + (r() < 0.3 ? 1 : 0);
      for (let i = 0; i < ns; i++) {
        const px = 1 + r() * 15, py = 1 + r() * 17, w = 11 + r() * 9, h = 7 + r() * 5, rot = (r() - 0.5) * 0.7;
        const col = ['#9a8a70', '#a08f74', '#93826a', '#a6957a', '#99876b'][Math.floor(r() * 5)];
        x.fillStyle = 'rgba(60,50,42,0.20)'; x.beginPath(); x.ellipse(px + w / 2 + 1, py + h / 2 + 1.5, w / 2, h / 2, rot, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.ellipse(px + w * 0.42, py + h / 2, w / 2, h / 2, rot, 0, Math.PI * 2); x.fill();
        x.fillStyle = col; x.beginPath(); x.ellipse(px + w * 0.42, py + h / 2, w / 2, h / 2, rot, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.ellipse(px + w * 0.66, py + h * 0.44, w * 0.32, h * 0.42, rot + 0.4, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.ellipse(px + w * 0.22, py + h * 0.58, w * 0.24, h * 0.3, rot - 0.3, 0, Math.PI * 2); x.fill();
        x.fillStyle = 'rgba(236,220,186,0.16)'; x.beginPath(); x.ellipse(px + w / 2 - w * 0.12, py + h / 2 - h * 0.18, w * 0.26, h * 0.2, rot, 0, Math.PI * 2); x.fill();
        // 흙이 덮인 듯 테두리 먼지
        x.fillStyle = 'rgba(138,121,96,0.35)'; x.beginPath(); x.ellipse(px + w * 0.9, py + h * 0.8, w * 0.22, h * 0.22, 0, 0, Math.PI * 2); x.fill();
        if (r() < 0.4) { x.strokeStyle = 'rgba(72,60,50,0.36)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px + w * 0.3, py + h * 0.45); x.lineTo(px + w * 0.62, py + h * 0.62); x.stroke(); }
      }
      // 틈새 이끼·먼지
      if (v % 3 === 0) { x.fillStyle = 'rgba(84,104,74,0.45)'; x.beginPath(); x.ellipse(6 + r() * 20, 6 + r() * 20, 4, 2, 0, 0, Math.PI * 2); x.fill(); }
      pebbles(x, r, 1, '#76684f', '#93825f');
    }
    else if (ch === '#') {
      // 짙은 수풀/언덕 경계 (청록 그림자)
      R(x, 0, 0, 32, 32, '#1c342e');
      const blobs = [[8, 9, 11], [24, 10, 11], [16, 22, 12], [3, 24, 9], [29, 25, 9]];
      blobs.forEach(([bx, by, br], i) => ell(x, bx, by, br, br * 0.9, i % 2 ? '#22403a' : '#2a4c42'));
      ell(x, 9, 9, 6, 4.4, '#376052'); ell(x, 22, 21, 6, 4.4, '#376052'); ell(x, 3, 22, 4, 3, '#3f6e5c');
      ell(x, 7, 7, 2.4, 1.6, '#50806a'); ell(x, 20, 19, 2, 1.4, '#50806a');
    }
    else if (ch === 'g') {
      R(x, 0, 0, 32, 32, '#4b6a42'); grain(x, '#4b6a42', ['#3f5c3e', '#587a4a'], 12, seed);
      ell(x, 16, 21, 12, 9, '#234a3c'); ell(x, 12, 17, 7.4, 6.2, '#326048'); ell(x, 21, 16, 6.4, 5.2, '#41775a'); ell(x, 10, 14, 3.2, 2.4, '#639a78');
      R(x, 12, 23, 2, 2, '#c25a6a'); R(x, 21, 21, 2, 2, '#d9b55a'); R(x, 16, 12, 2, 2, '#c25a6a');
    }
    else if (ch === 'f') {
      R(x, 0, 0, 32, 32, '#4b6a42'); grain(x, '#4b6a42', ['#3f5c3e', '#587a4a'], 14, seed);
      const cols = ['#d793a4', '#e8cf7e', '#ece6d6', '#b79ad4'];
      for (let i = 0; i < 5; i++) { const px = 4 + Math.floor(r() * 23), py = 5 + Math.floor(r() * 20); R(x, px, py + 2, 1, 3, '#3d6a42'); R(x, px - 1, py, 3, 2, cols[(i + v) % 4]); R(x, px, py, 1, 1, '#fff3c8'); }
      blades(x, r, 3, ['#6f8e52', '#3a5a40']);
    }
    else if (ch === 'W') {
      const t = frame || 0;
      R(x, 0, 0, 32, 32, '#1d4a62'); R(x, 0, 0, 32, 6, '#2a5f78');
      for (let i = 0; i < 4; i++) { const wy = 6 + i * 7 + ((t + i) % 2); R(x, 2 + ((i * 7 + t * 3) % 10), wy, 10, 2, '#3f83a0'); R(x, 18 + ((t * 5 + i * 3) % 8), wy + 3, 8, 1, '#6ab2c8'); }
      R(x, 0, 28, 32, 4, '#163a50');
      R(x, 6 + t * 4 % 16, 14, 3, 1, '#bfe6ee'); R(x, 22 - t * 3 % 12, 24, 3, 1, '#bfe6ee');
    }
    else if (ch === 'B') {
      R(x, 0, 0, 32, 32, '#7a5432'); for (let i = 0; i < 4; i++) { R(x, 0, i * 8, 32, 7, i % 2 ? '#8a6038' : '#78502e'); R(x, 0, i * 8, 32, 1, '#a47a4c'); R(x, 0, i * 8 + 7, 32, 1, '#4e321a'); }
      R(x, 0, 0, 4, 32, '#4e321a'); R(x, 28, 0, 4, 32, '#4e321a'); R(x, 1, 0, 1, 32, '#6e4a28'); R(x, 29, 0, 1, 32, '#6e4a28');
      R(x, 15, 5, 2, 2, '#c9a54a'); R(x, 15, 21, 2, 2, '#c9a54a');
      ell(x, 7, 30, 4, 2, '#3f6b45'); ell(x, 25, 14, 3, 1.6, '#3f6b45');
    }
    else { R(x, 0, 0, 32, 32, '#4b6a42'); }
    return c;
  }

  function tileForest(ch, v, frame) {
    const c = cv(32, 32), x = ctxOf(c);
    const seed = 300 + (v % 4) * 13, r = rng(seed);
    if (ch === '.' || ch === ',') {
      R(x, 0, 0, 32, 32, '#20443a');
      for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? 'rgba(20,54,50,0.55)' : 'rgba(58,98,72,0.42)'; x.beginPath(); x.ellipse(4 + r() * 24, 4 + r() * 24, 5 + r() * 5, 3 + r() * 3.4, r() * 3, 0, Math.PI * 2); x.fill(); }
      grain(x, '#20443a', ['#1a3a34', '#2a5444', '#1c3e36', '#2f5c4c'], 14, seed + 3);
      blades(x, r, 5, ['#33664c', '#3f7656', '#245042', '#4a8260']);
      // 이슬빛 숲 바닥 반점
      if (v % 4 === 0) { ell(x, 10 + r() * 12, 10 + r() * 12, 3, 2, 'rgba(90,150,120,0.35)'); pebbles(x, r, 1, '#3d4f4a', '#5c7268'); }
      if (ch === ',') { ell(x, 10, 11, 3, 2, '#40584e'); ell(x, 22, 22, 4, 2.4, '#374d46'); R(x, 21, 21, 2, 1, '#5f7a70'); R(x, 15, 25, 3, 2, '#6a5a34'); }
      else if (v % 4 === 2) { // 작은 버섯
        const px = 6 + r() * 18, py = 6 + r() * 18; R(x, px + 1, py + 2, 2, 4, '#b8c8b0'); ell(x, px + 2, py + 1, 4, 2.4, '#3f8f88'); ell(x, px + 1, py, 1.4, 1, '#9fe6d8');
      }
    }
    else if (ch === '=') {
      // 숲길: 흙 + 이끼 낀 자갈
      R(x, 0, 0, 32, 32, '#5a5842');
      grain(x, '#5a5842', ['#64624a', '#4e4c38', '#6a6650', '#565440'], 14, seed + 7);
      for (let i = 0; i < 3; i++) { x.fillStyle = 'rgba(36,52,40,0.42)'; x.beginPath(); x.ellipse(4 + r() * 22, 4 + r() * 22, 5 + r() * 4, 2.6 + r() * 2, r() * 3, 0, Math.PI * 2); x.fill(); }
      pebbles(x, r, 2, '#565c50', '#6f7568');
      // 뿌리
      if (v % 3 === 0) { line(x, 4, 26, 16, 22, '#3d3c2c', 2); line(x, 16, 22, 28, 25, '#3d3c2c', 2); }
      R(x, 7 + Math.floor(r() * 15), 8 + Math.floor(r() * 15), 2, 2, '#b0763a');
      R(x, 5 + Math.floor(r() * 18), 18 + Math.floor(r() * 10), 2, 1, '#c08a4a');
    }
    else if (ch === '#') {
      R(x, 0, 0, 32, 32, '#0f2622');
      const blobs = [[8, 8, 11], [24, 10, 11], [16, 22, 12], [3, 24, 9], [29, 25, 9]];
      blobs.forEach(([bx, by, br], i) => ell(x, bx, by, br, br * 0.9, i % 2 ? '#143228' : '#1a3e30'));
      ell(x, 9, 9, 6, 4.4, '#245240'); ell(x, 22, 21, 6, 4.4, '#245240');
      ell(x, 7, 7, 2.4, 1.4, '#356a50');
    }
    else if (ch === 's') {
      // 숲의 고대 석판 (이끼 낀 중앙 광장)
      R(x, 0, 0, 32, 32, '#4c5e52');
      grain(x, '#4c5e52', ['#44564a', '#566a5c', '#3d4e46', '#5f7362'], 14, seed + 5);
      const joints = v % 4;
      if (joints === 0) { line(x, 0, 16, 32, 16, 'rgba(34,48,42,0.5)', 1); line(x, 16, 0, 16, 16, 'rgba(34,48,42,0.4)', 1); }
      else if (joints === 1) { line(x, 0, 10, 32, 10, 'rgba(34,48,42,0.45)', 1); line(x, 22, 10, 22, 32, 'rgba(34,48,42,0.4)', 1); }
      else if (joints === 2) { line(x, 0, 22, 32, 22, 'rgba(34,48,42,0.45)', 1); line(x, 9, 0, 9, 22, 'rgba(34,48,42,0.4)', 1); }
      for (let i = 0; i < 3; i++) { const px = 4 + r() * 21, py = 4 + r() * 21; ell(x, px + 2, py + 1.5, 3, 2.2, '#3f7050'); ell(x, px + 1.5, py + 1, 1.6, 1, '#62a070'); }
      // 발광 이끼 점
      if (v % 3 === 0) { R(x, 6 + Math.floor(r() * 18), 6 + Math.floor(r() * 18), 2, 1, 'rgba(140,230,190,0.75)'); }
      // 금 간 틈
      if (v % 4 === 3) { line(x, 6, 8, 11, 13, 'rgba(28,40,36,0.7)', 1); line(x, 11, 13, 15, 14, 'rgba(28,40,36,0.6)', 1); }
    }
    else if (ch === 'g') {
      R(x, 0, 0, 32, 32, '#20443a'); grain(x, '#20443a', ['#1a3a34', '#2a5444'], 10, seed);
      for (let i = 0; i < 6; i++) { R(x, 11 + (i - 2) * 3, 15, 2, 11, i % 2 ? '#2f6a48' : '#3a7a52'); ell(x, 12 + (i - 2) * 4, 12 + (i % 2) * 2, 3, 2, i % 2 ? '#4a8e60' : '#62a872'); }
      R(x, 20, 19, 2, 2, '#c08a4a');
    }
    else if (ch === 'f') {
      R(x, 0, 0, 32, 32, '#20443a'); grain(x, '#20443a', ['#1a3a34', '#2a5444'], 12, seed);
      // 발광 버섯
      R(x, 10, 13, 2, 6, '#b8e6dc'); ell(x, 11, 12, 5.4, 3, '#3fa898'); ell(x, 11, 11, 2.6, 1.4, '#c8faf0');
      R(x, 22, 20, 2, 6, '#b8e6dc'); ell(x, 23, 19, 4.4, 2.6, '#3fa898'); ell(x, 23, 18, 2, 1.2, '#e6fff8');
      R(x, 4, 23, 2, 2, '#8ff0e0'); R(x, 27, 9, 2, 2, '#8ff0e0');
      glow(x, 16, 18, 16, 'rgba(90,220,200,ALPHA)', 0.16);
    }
    else if (ch === 'W') {
      const t = frame || 0;
      R(x, 0, 0, 32, 32, '#17425c'); R(x, 0, 0, 32, 5, '#225672');
      for (let i = 0; i < 4; i++) { const wy = 6 + i * 7 + ((t + i) % 2); R(x, 2 + ((i * 9 + t * 4) % 12), wy, 10, 2, '#2f6f8c'); R(x, 18 + ((t * 3 + i * 5) % 8), wy + 3, 7, 1, '#559cb4'); }
      R(x, 0, 28, 32, 4, '#113650');
      R(x, 5 + t * 5 % 16, 12, 3, 1, '#9fd6e0');
    }
    else if (ch === 'B') {
      R(x, 0, 0, 32, 32, '#6a4a2c'); for (let i = 0; i < 4; i++) { R(x, 0, i * 8, 32, 7, i % 2 ? '#74522f' : '#644424'); R(x, 0, i * 8, 32, 1, '#8a6238'); R(x, 0, i * 8 + 7, 32, 1, '#44301a'); }
      R(x, 0, 0, 3, 32, '#44301a'); R(x, 29, 0, 3, 32, '#44301a');
      ell(x, 8, 12, 4, 2, '#3f6b45'); ell(x, 24, 26, 5, 2, '#3f6b45'); ell(x, 20, 5, 3, 1.4, '#3f6b45');
    }
    else { R(x, 0, 0, 32, 32, '#20443a'); }
    return c;
  }

  function tileCatacombs(ch, v, frame) {
    const c = cv(32, 32), x = ctxOf(c);
    const seed = 500 + (v % 4) * 19, r = rng(seed);
    if (ch === 's' || ch === 'x' || ch === ',' || ch === 'f') {
      // 차가운 청회색 석판 — 은은한 이음매·균열·이끼
      R(x, 0, 0, 32, 32, '#3d4152');
      for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? 'rgba(44,48,66,0.55)' : 'rgba(82,88,110,0.3)'; x.beginPath(); x.ellipse(5 + r() * 22, 5 + r() * 22, 6 + r() * 5, 4 + r() * 3, r() * 3, 0, Math.PI * 2); x.fill(); }
      grain(x, '#3d4152', ['#363a4c', '#474c62', '#313546', '#51566e'], 14, seed + 2);
      // 판석 이음 (낮은 대비, 변주별로 어긋남)
      const j = v % 4;
      x.fillStyle = 'rgba(36,37,52,0.5)';
      if (j === 0) { x.fillRect(0, 15, 32, 1); x.fillRect(11, 0, 1, 15); x.fillRect(24, 16, 1, 16); }
      else if (j === 1) { x.fillRect(0, 9, 32, 1); x.fillRect(20, 9, 1, 23); x.fillRect(6, 0, 1, 9); }
      else if (j === 2) { x.fillRect(0, 23, 32, 1); x.fillRect(14, 0, 1, 23); x.fillRect(27, 23, 1, 9); }
      else { x.fillRect(0, 4, 32, 1); x.fillRect(8, 4, 1, 28); x.fillRect(22, 0, 1, 4); }
      // 상단 하이라이트
      x.fillStyle = 'rgba(132,140,172,0.20)'; x.fillRect(0, j === 1 ? 10 : j === 3 ? 5 : 0, 32, 1);
      // 얼룩·마모
      pebbles(x, r, 1, '#3a3c4c', '#5e6076');
      if (v % 3 === 0) { ell(x, 8 + r() * 16, 8 + r() * 16, 4, 2.4, 'rgba(62,88,78,0.45)'); }
      if (ch === 'x') {
        x.strokeStyle = 'rgba(28,29,42,0.85)'; x.lineWidth = 1.4;
        x.beginPath(); x.moveTo(6, 8); x.lineTo(9, 14); x.lineTo(14, 15); x.lineTo(16, 21); x.stroke();
        x.beginPath(); x.moveTo(20, 6); x.lineTo(23, 11); x.lineTo(28, 13); x.stroke();
        R(x, 18, 24, 3, 2, '#8a8ca0'); R(x, 24, 20, 2, 2, '#7c7e92');
      }
      if (ch === ',') { ell(x, 8, 11, 3, 2, '#56586e'); ell(x, 22, 22, 4, 2.4, '#56586e'); R(x, 21, 21, 2, 1, '#777a94'); ell(x, 13, 23, 2.4, 1.6, '#5f6178'); }
      if (ch === 'f') {
        // 영혼의 촛불 (푸른 빛)
        R(x, 15, 15, 2, 6, '#b8e6f0'); ell(x, 16, 14, 4.6, 3, '#3f9ec4'); ell(x, 16, 13, 2.2, 1.4, '#c8f5ff');
        R(x, 5, 24, 2, 2, '#7de0ff'); R(x, 26, 8, 2, 2, '#7de0ff');
        glow(x, 16, 16, 16, 'rgba(110,210,255,ALPHA)', 0.32);
      }
    }
    else if (ch === '#') {
      // 벽돌 벽 (위에서 내려다본 벽면)
      R(x, 0, 0, 32, 32, '#252633');
      grain(x, '#252633', ['#20212c', '#2b2c3a'], 10, seed + 1);
      for (let row = 0; row < 4; row++) {
        const off = (row % 2) * 8 + (v % 2) * 2;
        for (let b = -1; b < 3; b++) {
          const bx = b * 16 + off, by = row * 8;
          R(x, bx + 1, by + 1, 14, 6, (row + b + v) % 2 ? '#333547' : '#2c2e3e');
          R(x, bx + 1, by + 1, 14, 1, '#454a62');
          R(x, bx + 1, by + 6, 14, 1, '#1a1b26');
        }
      }
      if (v % 4 === 0) { ell(x, 7 + r() * 16, 12 + r() * 12, 4, 2.4, '#3d5a4c'); R(x, 8, 13, 2, 2, '#5c7a68'); }
    }
    else { R(x, 0, 0, 32, 32, '#1a1c28'); }
    return c;
  }

  function tileCitadel(ch, v, frame) {
    const c = cv(32, 32), x = ctxOf(c);
    const seed = 700 + (v % 4) * 23, r = rng(seed);
    if (ch === 's' || ch === ',' || ch === 'f') {
      // 흑요석 바닥 — 자회색 + 마젠타/엠버 림
      R(x, 0, 0, 32, 32, '#302a3c');
      for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? 'rgba(34,28,46,0.6)' : 'rgba(74,62,92,0.32)'; x.beginPath(); x.ellipse(5 + r() * 22, 5 + r() * 22, 6 + r() * 5, 4 + r() * 3, r() * 3, 0, Math.PI * 2); x.fill(); }
      grain(x, '#302a3c', ['#292334', '#3a3348', '#241e2e', '#463c56'], 14, seed + 4);
      const j = v % 4;
      x.fillStyle = 'rgba(22,17,30,0.6)';
      if (j === 0) { x.fillRect(0, 16, 32, 1); x.fillRect(12, 0, 1, 16); x.fillRect(25, 16, 1, 16); }
      else if (j === 1) { x.fillRect(0, 8, 32, 1); x.fillRect(21, 8, 1, 24); x.fillRect(5, 0, 1, 8); }
      else if (j === 2) { x.fillRect(0, 24, 32, 1); x.fillRect(15, 0, 1, 24); x.fillRect(28, 24, 1, 8); }
      else { x.fillRect(0, 5, 32, 1); x.fillRect(9, 5, 1, 27); x.fillRect(23, 0, 1, 5); }
      // 마젠타 림라이트 (윗면)
      x.fillStyle = 'rgba(138,74,138,0.30)'; x.fillRect(0, j === 1 ? 9 : j === 3 ? 6 : 0, 32, 1);
      x.fillStyle = 'rgba(255,140,70,0.10)'; x.fillRect(0, j === 2 ? 25 : 31, 32, 1);
      if (ch === ',') {
        // 식은 용암 균열 틈
        line(x, 6, 11, 14, 15, '#7a3524', 2); line(x, 14, 15, 22, 13, '#7a3524', 2); line(x, 10, 13, 13, 15, '#d8603a', 1.2);
        ell(x, 14, 15, 3, 1.6, 'rgba(255,130,60,0.35)');
      }
      if (ch === 'f') {
        // 붉은 성화 (성채 제단 불꽃)
        R(x, 13, 14, 6, 10, '#3a2a1c'); R(x, 14, 14, 4, 10, '#5c3a26');
        ell(x, 16, 12, 5, 5.4, '#8f2a1a'); ell(x, 16, 11, 3.4, 3.8, '#ff5a3d'); ell(x, 16, 10, 1.8, 2, '#ffd07a');
        ell(x, 16, 23, 6, 2, 'rgba(255,90,50,0.3)'); glow(x, 16, 12, 18, 'rgba(255,110,60,ALPHA)', 0.32);
      }
    }
    else if (ch === '#') {
      R(x, 0, 0, 32, 32, '#1a1522');
      grain(x, '#1a1522', ['#171220', '#1e1828'], 10, seed + 2);
      for (let row = 0; row < 4; row++) {
        const off = (row % 2) * 8 + (v % 2) * 2;
        for (let b = -1; b < 3; b++) {
          const bx = b * 16 + off, by = row * 8;
          R(x, bx + 1, by + 1, 14, 6, (row + b + v) % 2 ? '#261f33' : '#201a2c');
          R(x, bx + 1, by + 1, 14, 1, '#3a2d4e');
          R(x, bx + 1, by + 6, 14, 1, '#110d18');
        }
      }
      if (v % 3 === 0) { line(x, 5 + r() * 18, 8, 8 + r() * 16, 20 + r() * 6, '#6a2d3e', 1.2); }
    }
    else if (ch === 'L') {
      const t = frame || 0;
      // 식은 현무암 껍질 + 주홍빛 균열 사이로 흐르는 마그마 (점박이 대신 jagged vein)
      R(x, 0, 0, 32, 32, '#2a0f0d');
      // 굳은 암각 판 (어둡고 난로 초점만 따뜻하게)
      const px2 = 1 + ((v * 7) % 5), py2 = 1 + ((v * 11) % 5);
      R(x, px2, py2, 9, 7, '#1c0b0b'); R(x, px2 + 1, py2 + 1, 7, 1, '#331815');
      R(x, px2 + 15, py2 + 9, 12, 8, '#190a0a'); R(x, px2 + 16, py2 + 10, 10, 1, '#301613');
      R(x, px2 + 2, py2 + 18, 11, 9, '#1f0c0c'); R(x, px2 + 3, py2 + 19, 9, 1, '#331a16');
      R(x, px2 + 16, py2 + 22, 9, 7, '#1b0b0b');
      // 마그마 균열 (굵은 어두운 벽 + 가는 주홍 심지)
      const off = t * 2;
      line(x, 3 + off, 13, 12, 17, '#6a2412', 3.4); line(x, 12, 17, 20, 14, '#6a2412', 3); line(x, 20, 14, 29 - off, 20, '#5c1f10', 2.6);
      line(x, 12, 17, 14, 27, '#521b0f', 2.2); line(x, 20, 14, 22, 5, '#521b0f', 2.2);
      line(x, 3 + off, 13, 12, 17, '#c94e1c', 1.8); line(x, 12, 17, 20, 14, '#c94e1c', 1.6); line(x, 20, 14, 29 - off, 20, '#b8451a', 1.4);
      line(x, 12, 17, 14, 27, '#a83c16', 1.2); line(x, 20, 14, 22, 5, '#a83c16', 1.2);
      line(x, 4 + off, 13, 12, 17, '#f0893a', 0.8); line(x, 12, 17, 20, 14, '#f0893a', 0.7);
      // 이글거리는 심지 (작고 절제된 하이라이트)
      R(x, 11 + (t === 1 ? 1 : 0), 16, 1.6, 1.6, '#ffc46a'); R(x, 19 + (t === 2 ? 1 : 0), 13, 1.4, 1.2, '#ffa64a');
      if (t === 2) { R(x, 13, 22, 1.2, 1.2, '#ffe0a0'); }
      glow(x, 16, 16, 18, 'rgba(255,100,40,ALPHA)', 0.10);
    }
    else { R(x, 0, 0, 32, 32, '#14111c'); }
    return c;
  }

  /* ---------- 소품(나무·바위·기둥) — 접지 그림자·유색 외곽선 ---------- */
  function buildTree(theme, v) {
    const forest = theme === 'forest';
    const W = 52, H = 74;
    const c = cv(W, H), x = ctxOf(c);
    const cx = W / 2;
    const trunk = forest ? '#4a382c' : '#5e432c', trunkD = forest ? '#2c211c' : '#3a2a1c', trunkL = forest ? '#6b5340' : '#846340';
    contactShadow(x, cx, H - 6, 18, 5.4, 0.46);
    // 뿌리 & 줄기
    ell(x, cx - 7, 66, 7, 3, trunkD); ell(x, cx + 7, 66, 7, 3, trunkD);
    poly(x, [[cx - 5, 40], [cx + 5, 40], [cx + 8, 68], [cx - 8, 68]], trunk);
    R(x, cx - 5, 40, 2, 26, trunkL); R(x, cx + 3, 40, 2, 26, trunkD);
    line(x, cx - 1, 46, cx + 1, 54, trunkD, 1); line(x, cx, 58, cx - 2, 64, trunkD, 1);
    if (!forest) { R(x, cx - 10, 38, 20, 7, trunk); R(x, cx - 10, 38, 20, 2, trunkL); R(x, cx - 8, 45, 16, 2, trunkD); }
    else {
      // 휘어진 덩굴
      line(x, cx - 8, 46, cx - 10, 56, trunkD, 2); line(x, cx + 7, 42, cx + 9, 52, trunkD, 2);
      ell(x, cx - 10, 52, 4, 3, '#356a4e'); ell(x, cx + 9, 58, 3, 2, '#356a4e');
    }
    // 수관 (층층이 — 청록 그림자→올리브 하이라이트)
    const pal = forest ? ['#173d30', '#235a42', '#2f7252', '#448a62', '#6aa87a'] : ['#244b33', '#33633e', '#447a48', '#5c9456', '#84b46a'];
    const blobs = [[-11, 33, 12], [11, 33, 12], [0, 26, 15], [-9, 20, 11], [9, 18, 11], [0, 12, 12], [-15, 41, 8], [15, 41, 8], [-4, 36, 9], [5, 32, 9]];
    const off = (v % 2) * 2 - 1;
    blobs.forEach(([bx, by, br], i) => ell(x, cx + bx + off, by, br, br * 0.86, pal[Math.min(1, Math.floor(i / 4))]));
    ell(x, cx - 12 + off, 30, 9, 8, pal[1]); ell(x, cx + 12 + off, 28, 9, 8, pal[1]); ell(x, cx + off, 20, 13, 10, pal[2]);
    ell(x, cx - 7 + off, 14, 8, 6, pal[3]); ell(x, cx + 9 + off, 26, 7, 5, pal[3]); ell(x, cx - 11 + off, 31, 6, 4.6, pal[3]); ell(x, cx + 1 + off, 9, 5, 4, pal[4]);
    ell(x, cx - 4 + off, 11, 3.4, 2.4, pal[4]);
    if (forest) { R(x, cx - 14 + off, 42, 2, 9, '#356a4e'); R(x, cx + 11 + off, 44, 2, 8, '#356a4e'); R(x, cx + 14 + off, 22, 2, 5, '#3f7a58'); }
    else { R(x, cx - 13 + off, 36, 2, 4, pal[4]); R(x, cx + 8 + off, 12, 2, 4, pal[4]); }
    return outline(c, forest ? '#0e241e' : '#182c20');
  }

  function propRock(theme, v) {
    const c = cv(32, 28), x = ctxOf(c);
    const base = theme === 'village' ? '#7c7a80' : theme === 'forest' ? '#4c5c5a' : theme === 'catacombs' ? '#4e5166' : '#3d344c';
    contactShadow(x, 16, 24, 13, 4, 0.42);
    ell(x, 16, 17, 11, 8, hx(base, -0.2)); ell(x, 15, 15, 10, 7, base); ell(x, 11, 11, 5, 3.4, hx(base, 0.18));
    ell(x, 9, 9.4, 2.4, 1.4, hx(base, 0.32));
    R(x, 9, 19, 6, 2, hx(base, -0.26)); R(x, 19, 17, 5, 2, hx(base, -0.24));
    if (theme === 'forest') { ell(x, 10, 10, 4.4, 2.2, '#3f7a58'); ell(x, 22, 18, 3, 1.6, '#356a4e'); }
    if (theme === 'catacombs') { R(x, 14, 13, 2, 5, '#7de0ff'); R(x, 20, 18, 3, 1, '#7de0ff'); }
    if (theme === 'citadel') { line(x, 12, 11, 14, 17, '#ff6a3d', 1.4); line(x, 18, 16, 22, 17, '#ff6a3d', 1.2); ell(x, 13, 14, 4, 3, 'rgba(255,90,50,0.18)'); }
    return outline(c, theme === 'village' ? '#2a2630' : '#181a26');
  }

  function propPillar(theme, v) {
    const c = cv(36, 66), x = ctxOf(c);
    const cat = theme === 'catacombs';
    const st = cat ? '#565a70' : '#332a44', stL = cat ? '#8286a0' : '#5a4c7a', stLL = cat ? '#a8acc4' : '#7c6ca2', stD = cat ? '#2f3244' : '#1d162c';
    contactShadow(x, 18, 61, 16, 5, 0.46);
    // 기단
    R(x, 3, 56, 30, 7, stD); R(x, 3, 56, 30, 2, stL); R(x, 5, 52, 26, 5, st); R(x, 5, 52, 26, 1, stLL);
    // 기둥 몸 (홈 파인 원통)
    R(x, 8, 12, 20, 41, st); R(x, 8, 12, 4, 41, stL); R(x, 8, 12, 1, 41, stLL); R(x, 24, 12, 4, 41, stD); R(x, 15, 12, 2, 41, 'rgba(20,16,34,0.35)');
    for (let i = 0; i < 3; i++) { R(x, 11, 18 + i * 11, 14, 4, stD); R(x, 11, 18 + i * 11, 14, 1, stL); }
    // 주두
    R(x, 4, 7, 28, 6, st); R(x, 4, 7, 28, 2, stLL); R(x, 6, 4, 24, 4, st); R(x, 6, 4, 24, 1, stLL);
    if (theme === 'citadel') { line(x, 17, 14, 17, 24, '#ff7a4a', 2); R(x, 15, 33, 5, 5, '#ff7a4a'); ell(x, 18, 17, 6, 4, 'rgba(255,110,60,0.22)'); }
    else if (cat) { R(x, 16, 29, 3, 7, '#7de0ff'); R(x, 20, 20, 2, 2, '#7de0ff'); ell(x, 12, 49, 6, 2.6, '#3f6b52'); }
    else { R(x, 16, 29, 3, 7, '#8fe0ff'); R(x, 20, 21, 2, 2, '#8fe0ff'); }
    return outline(c, cat ? '#161828' : '#140f22');
  }

  function propTombstone(theme) {
    const c = cv(28, 36), x = ctxOf(c);
    const st = '#565a70', stL = '#868aa4', stD = '#2f3244';
    contactShadow(x, 14, 32, 11, 3.4, 0.4);
    R(x, 5, 12, 18, 20, st); ell(x, 14, 12, 9, 7, st); R(x, 5, 12, 3, 20, stL); R(x, 20, 12, 3, 20, stD);
    ell(x, 10, 9, 3, 2, stL);
    R(x, 12, 9, 4, 13, stD); R(x, 8, 13, 12, 4, stD); R(x, 12, 9, 1, 13, stL);
    R(x, 3, 30, 22, 4, stD); R(x, 3, 30, 22, 1, st);
    ell(x, 22, 24, 3, 2, '#3f6b52'); line(x, 8, 24, 11, 28, stD, 1);
    return outline(c, '#181a28');
  }

  /* =====================================================================
   * 아이콘 (스킬 / 아이템 / 클래스 문장 / 축복)
   * ===================================================================== */
  function icoBg(x, c1, c2, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, c1); g.addColorStop(1, c2);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,240,210,0.16)'; x.lineWidth = 1; x.strokeRect(1.5, 1.5, w - 3, h - 3);
    // 안쪽 비네팅
    const v = x.createRadialGradient(w / 2, h * 0.42, 4, w / 2, h / 2, w * 0.7); v.addColorStop(0, 'rgba(255,230,180,0.10)'); v.addColorStop(1, 'rgba(0,0,0,0.34)');
    x.fillStyle = v; x.fillRect(0, 0, w, h);
  }
  const SKILL_ICONS = {
    smite(x) { icoBg(x, '#4a3212', '#1e1408', 48, 48); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; tri(x, 24, 24, 24 + Math.cos(a - 0.18) * 19, 24 + Math.sin(a - 0.18) * 19, 24 + Math.cos(a + 0.18) * 19, 24 + Math.sin(a + 0.18) * 19, i % 2 ? '#f2d488' : '#d9a94a'); } circ(x, 24, 24, 9, '#fff3c4'); circ(x, 24, 24, 5, '#e8b955'); R(x, 22, 10, 4, 28, '#fffbf0'); R(x, 14, 20, 20, 4, '#fffbf0'); },
    oath(x) { icoBg(x, '#3a2e12', '#12100a', 48, 48); x.fillStyle = '#d9b55a'; x.beginPath(); x.moveTo(24, 6); x.lineTo(40, 12); x.lineTo(38, 30); x.lineTo(24, 42); x.lineTo(10, 30); x.lineTo(8, 12); x.closePath(); x.fill(); x.fillStyle = '#3457a8'; x.beginPath(); x.moveTo(24, 10); x.lineTo(36, 15); x.lineTo(34, 29); x.lineTo(24, 38); x.lineTo(14, 29); x.lineTo(12, 15); x.closePath(); x.fill(); R(x, 22, 14, 4, 18, '#fff3c4'); R(x, 15, 20, 18, 4, '#fff3c4'); },
    volley(x) { icoBg(x, '#17381f', '#08160d', 48, 48); [[-8, 0], [0, -3], [8, 0]].forEach(([dx, dy], i) => { R(x, 8 + i * 3 + dx, 34 - i * 3, 3, 22, '#c9d1dd'); tri(x, 8 + i * 3 + dx, 34 - i * 3, 9.5 + i * 3 + dx, 28 - i * 3, 11 + i * 3 + dx, 34 - i * 3, '#e8f0fa'); R(x, 8 + i * 3 + dx, 46 - i * 3 + dy, 5, 2, '#6fd18a'); }); circ(x, 36, 12, 4, '#6fd18a'); },
    snare(x) { icoBg(x, '#2a2412', '#100e08', 48, 48); for (let i = 0; i < 3; i++) { x.strokeStyle = i % 2 ? '#c98f3e' : '#8a5c22'; x.lineWidth = 3; x.beginPath(); x.ellipse(24, 30, 16 - i * 4, 8 - i * 2, 0, 0, Math.PI * 2); x.stroke(); } R(x, 22, 8, 4, 14, '#c9d1dd'); R(x, 18, 10, 12, 3, '#c9a54a'); R(x, 20, 22, 8, 4, '#6fd18a'); },
    storm(x) { icoBg(x, '#1c1440', '#0a0820', 48, 48); x.fillStyle = '#ffe45a'; x.beginPath(); x.moveTo(28, 4); x.lineTo(12, 26); x.lineTo(22, 26); x.lineTo(18, 44); x.lineTo(38, 20); x.lineTo(27, 20); x.closePath(); x.fill(); x.fillStyle = '#fffbe0'; x.beginPath(); x.moveTo(27, 6); x.lineTo(18, 22); x.lineTo(24, 22); x.lineTo(22, 34); x.closePath(); x.fill(); R(x, 6, 8, 2, 2, '#a48bff'); R(x, 40, 38, 2, 2, '#a48bff'); R(x, 40, 10, 2, 2, '#e0d4ff'); },
    nova(x) { icoBg(x, '#10304a', '#081624', 48, 48); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 6; x.strokeStyle = '#8fe4ff'; x.lineWidth = 3; x.beginPath(); x.moveTo(24 - Math.cos(a) * 17, 24 - Math.sin(a) * 17); x.lineTo(24 + Math.cos(a) * 17, 24 + Math.sin(a) * 17); x.stroke(); } circ(x, 24, 24, 6, '#d8f6ff'); circ(x, 24, 24, 3, '#ffffff'); x.strokeStyle = '#4fb8e8'; x.beginPath(); x.arc(24, 24, 18, 0, Math.PI * 2); x.stroke(); }
  };

  function drawItemIcon(id) {
    const c = cv(40, 40), x = ctxOf(c);
    const it = RPG.ITEMS[id];
    icoBg(x, '#2a2238', '#14101e', 40, 40);
    const slot = it.slot, cls = it.cls;
    if (slot === 'weapon') {
      if (cls === 'paladin') { R(x, 28, 5, 5, 24, '#dfe6f0'); R(x, 28, 5, 2, 24, '#ffffff'); R(x, 31, 5, 2, 24, '#9aa6ba'); R(x, 22, 28, 14, 4, it.tier === 3 ? '#ffd05a' : '#e8c15a'); R(x, 27, 32, 6, 6, '#5a3a22'); if (it.tier === 3) { circ(x, 30, 8, 4, 'rgba(255,200,90,0.6)'); circ(x, 30, 8, 2, '#fff3c4'); } }
      else if (cls === 'ranger') { x.strokeStyle = it.tier === 3 ? '#8fe4ff' : '#c98f3e'; x.lineWidth = 4; x.beginPath(); x.arc(18, 20, 14, -1.15, 1.15); x.stroke(); x.strokeStyle = '#e8e2d0'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(18 + Math.cos(-1.15) * 14, 20 + Math.sin(-1.15) * 14); x.lineTo(18 + Math.cos(1.15) * 14, 20 + Math.sin(1.15) * 14); x.stroke(); R(x, 6, 19, 24, 3, '#8a5a2c'); tri(x, 34, 20, 26, 16, 26, 24, '#dfe6f0'); }
      else { R(x, 26, 6, 4, 30, '#6b4a2c'); R(x, 26, 6, 1, 30, '#8a6238'); circ(x, 28, 8, 6, it.tier === 3 ? '#e0c8ff' : '#a48bff'); circ(x, 28, 7, 2.5, '#ffffff'); R(x, 22, 20, 12, 3, '#e6c86a'); }
    } else if (slot === 'armor') {
      const col = ['#8a7a5a', '#9a6a3a', '#7a8296', '#c2d0e8'][Math.min(3, it.tier - 1)];
      x.fillStyle = col; x.beginPath(); x.moveTo(12, 8); x.lineTo(28, 8); x.lineTo(34, 14); x.lineTo(30, 18); x.lineTo(28, 16); x.lineTo(28, 34); x.lineTo(12, 34); x.lineTo(12, 16); x.lineTo(10, 18); x.lineTo(6, 14); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(13, 9, 5, 24); R(x, 12, 22, 16, 3, '#e8c15a');
      x.strokeStyle = 'rgba(20,16,30,0.5)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(20, 9); x.lineTo(20, 34); x.stroke();
    } else if (slot === 'relic') {
      const col = { rel_1: '#ff9a3d', rel_2: '#8fe4c8', rel_3: '#6fd18a', rel_4: '#a48bff', rel_rune: '#e8c86a', rel_soul: '#7fd8ff' }[id] || '#e8c15a';
      circ(x, 20, 20, 13, 'rgba(255,255,255,0.08)');
      if (id === 'rel_2') { tri(x, 20, 5, 32, 30, 20, 24, col); tri(x, 20, 5, 8, 30, 20, 24, hx(col, -0.15)); R(x, 19, 20, 2, 16, '#e8e2d0'); }
      else if (id === 'rel_4') { ell(x, 20, 20, 13, 8, '#e8e2d0'); circ(x, 20, 20, 6, col); circ(x, 20, 20, 3, '#ffffff'); circ(x, 20, 20, 2, '#221a33'); }
      else if (id === 'rel_3') { tri(x, 20, 4, 32, 16, 20, 36, col); tri(x, 20, 4, 8, 16, 20, 36, hx(col, -0.2)); R(x, 13, 14, 14, 3, 'rgba(255,255,255,0.45)'); }
      else if (id === 'rel_rune') { // 룬 인장
        circ(x, 20, 20, 12, '#7d5e26'); circ(x, 20, 20, 10, '#3a3150'); circ(x, 20, 20, 8.4, '#241e38');
        R(x, 19, 11, 2, 18, col); R(x, 14, 15, 12, 2, col); R(x, 15, 22, 10, 2, col); R(x, 18, 20, 4, 4, '#fff3c4');
        circ(x, 20, 20, 12.6, 'rgba(0,0,0,0)'); x.strokeStyle = col; x.lineWidth = 1.4; x.beginPath(); x.arc(20, 20, 12, 0, Math.PI * 2); x.stroke();
      }
      else if (id === 'rel_soul') { // 혼불 등불
        R(x, 17, 6, 6, 4, '#c9a24a'); R(x, 14, 9, 12, 3, '#8a6a2a'); R(x, 13, 12, 14, 20, '#3a3150'); R(x, 15, 14, 10, 16, 'rgba(60,120,160,0.5)');
        ell(x, 20, 23, 4.4, 6, '#3f9ec4'); ell(x, 20, 22, 2.6, 4, '#9fe6ff'); ell(x, 20, 21, 1.4, 2, '#ffffff');
        circ(x, 20, 23, 13, 'rgba(120,220,255,0.30)');
      }
      else { x.strokeStyle = '#e8c15a'; x.lineWidth = 2; x.beginPath(); x.arc(20, 12, 9, Math.PI * 0.15, Math.PI * 0.85); x.stroke(); circ(x, 20, 25, 8, '#c9a54a'); circ(x, 20, 25, 5.5, col); circ(x, 18, 23, 2, '#fff3c4'); }
    } else if (slot === 'potion') {
      const col = id === 'pot_hp' ? '#d9585a' : '#4a8ae0';
      R(x, 16, 6, 8, 5, '#c9a54a'); R(x, 15, 10, 10, 3, '#8a6a2a');
      ell(x, 20, 25, 10, 11, 'rgba(200,230,255,0.35)'); ell(x, 20, 27, 7.5, 8, col); ell(x, 17, 22, 3, 4, 'rgba(255,255,255,0.5)'); R(x, 18, 13, 4, 6, 'rgba(220,235,255,0.5)');
    }
    return outline(c, '#171326');
  }

  function drawClassEmblem(cls) {
    const c = cv(120, 132), x = ctxOf(c);
    const C = RPG.CLASSES[cls];
    const g = x.createLinearGradient(0, 0, 120, 132); g.addColorStop(0, C.colors.dark); g.addColorStop(1, '#141020');
    x.fillStyle = g; x.fillRect(0, 0, 120, 132);
    // 이중 헤어라인 테두리
    x.strokeStyle = 'rgba(232,193,90,0.55)'; x.lineWidth = 1.5; x.strokeRect(5.5, 5.5, 109, 121);
    x.strokeStyle = 'rgba(232,193,90,0.22)'; x.lineWidth = 1; x.strokeRect(9.5, 9.5, 101, 113);
    // 장식 코너
    [[5, 5, 1, 1], [115, 5, -1, 1], [5, 127, 1, -1], [115, 127, -1, -1]].forEach(([px, py, sx, sy]) => {
      x.strokeStyle = 'rgba(232,193,90,0.8)'; x.lineWidth = 2; x.beginPath(); x.moveTo(px + sx * 12, py); x.lineTo(px, py); x.lineTo(px, py + sy * 12); x.stroke();
    });
    const rg = x.createRadialGradient(60, 64, 4, 60, 64, 60); rg.addColorStop(0, C.colors.main + '66'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(0, 0, 120, 132);
    x.strokeStyle = 'rgba(232,193,90,0.4)'; x.lineWidth = 1.6; x.beginPath(); x.arc(60, 64, 46, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(232,193,90,0.18)'; x.lineWidth = 1; x.beginPath(); x.arc(60, 64, 52, 0, Math.PI * 2); x.stroke();
    // 룬 눈금
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const r1 = i % 4 === 0 ? 44 : 47; x.strokeStyle = 'rgba(232,193,90,0.5)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(60 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); x.lineTo(60 + Math.cos(a) * 51, 64 + Math.sin(a) * 51); x.stroke(); }
    // 바닥 그림자
    ell(x, 60, 118, 34, 6, 'rgba(6,8,18,0.55)');
    const spr = S.char[cls].idle.down[0];
    x.imageSmoothingEnabled = false;
    x.drawImage(spr, Math.round(60 - spr.width * 2.3), Math.round(120 - spr.height * 2.3), spr.width * 4.6, spr.height * 4.6);
    x.strokeStyle = 'rgba(232,193,90,0.5)'; x.lineWidth = 1.5; x.strokeRect(5.5, 5.5, 109, 121);
    return c;
  }

  /* ---------- 축복 문장 (64x64) ---------- */
  const BLESSING_GLYPH = {
    thunder(x, c) { poly(x, [[36, 8], [18, 34], [30, 34], [25, 56], [47, 28], [34, 28]], c); poly(x, [[34, 10], [23, 30], [30, 30], [28, 44]], '#ffffff'); },
    ember_lifesteal(x, c) { poly(x, [[32, 8], [44, 26], [46, 38], [38, 52], [26, 52], [18, 38], [20, 26]], c); poly(x, [[32, 14], [39, 28], [38, 42], [32, 50], [30, 40], [32, 30]], '#fff0c8'); circ(x, 32, 40, 5, '#ffffff'); },
    frost_armor(x, c) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; line(x, 32 - Math.cos(a) * 20, 32 - Math.sin(a) * 20, 32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20, c, 3); line(x, 32 + Math.cos(a) * 12, 32 + Math.sin(a) * 12, 32 + Math.cos(a) * 16, 32 + Math.sin(a) * 16 + 5, c, 2); } x.strokeStyle = '#ffffff'; x.lineWidth = 1.5; x.beginPath(); x.arc(32, 32, 22, 0, Math.PI * 2); x.stroke(); },
    wind_step(x, c) { x.strokeStyle = c; x.lineWidth = 4; x.lineCap = 'round'; [18, 30, 42].forEach((y, i) => { x.beginPath(); x.moveTo(10, y); x.bezierCurveTo(26, y - 10, 40, y + 10, 54 - i * 6, y - 2); x.stroke(); }); line(x, 44, 40, 54, 40, '#ffffff', 2.4); line(x, 40, 46, 50, 46, '#ffffff', 2); },
    sun_flash(x, c) { for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; poly(x, [[32 + Math.cos(a - 0.1) * 12, 32 + Math.sin(a - 0.1) * 12], [32 + Math.cos(a) * 25, 32 + Math.sin(a) * 25], [32 + Math.cos(a + 0.1) * 12, 32 + Math.sin(a + 0.1) * 12]], i % 2 ? c : '#fff3c4'); } circ(x, 32, 32, 10, '#fff3c4'); circ(x, 32, 32, 6, c); circ(x, 30, 30, 2, '#ffffff'); },
    deadly_strike(x, c) { poly(x, [[32, 6], [44, 24], [50, 40], [32, 58], [14, 40], [20, 24]], c); poly(x, [[32, 12], [38, 30], [32, 50], [26, 30]], '#ffffff'); line(x, 12, 52, 52, 12, '#ffffff', 2.4); },
    aether_spring(x, c) { poly(x, [[32, 8], [46, 24], [48, 40], [32, 54], [16, 40], [18, 24]], c); poly(x, [[32, 12], [40, 26], [40, 38], [32, 48]], '#ffffff'); circ(x, 32, 32, 5, '#fff3c4'); },
    guardian_aegis(x, c) { poly(x, [[32, 6], [52, 14], [50, 40], [32, 58], [14, 40], [12, 14]], c); poly(x, [[32, 12], [46, 18], [44, 38], [32, 50], [20, 38], [18, 18]], '#3a2f5a'); R(x, 30, 18, 4, 26, c); R(x, 20, 28, 24, 4, c); circ(x, 32, 30, 5, '#fff3c4'); },
    storm_echo(x, c) { for (let i = 0; i < 3; i++) { x.strokeStyle = i === 1 ? '#ffffff' : c; x.lineWidth = 3.4 - i * 0.6; x.beginPath(); x.arc(32, 32, 10 + i * 8, -2.4 + i * 0.5, 0.8 + i * 0.5); x.stroke(); } circ(x, 32, 32, 5, c); },
    ember_aura(x, c) { x.strokeStyle = c; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 20, 0, Math.PI * 2); x.stroke(); x.strokeStyle = '#fff3c4'; x.lineWidth = 1.6; x.setLineDash([4, 4]); x.beginPath(); x.arc(32, 32, 15, 0, Math.PI * 2); x.stroke(); x.setLineDash([]); poly(x, [[32, 20], [39, 32], [36, 42], [28, 42], [25, 32]], c); poly(x, [[32, 24], [36, 33], [32, 40], [29, 33]], '#fff6d8'); },
    star_of_fortune(x, c) { poly(x, [[32, 6], [38, 25], [58, 25], [42, 37], [48, 57], [32, 44], [16, 57], [22, 37], [6, 25], [26, 25]], c); poly(x, [[32, 14], [36, 26], [32, 38], [28, 26]], '#ffffff'); R(x, 10, 10, 3, 3, '#ffffff'); R(x, 52, 48, 3, 3, '#ffffff'); },
    battle_trance(x, c) { line(x, 14, 50, 50, 14, c, 5); line(x, 50, 50, 14, 14, c, 5); line(x, 12, 52, 20, 44, '#ffffff', 3); line(x, 52, 52, 44, 44, '#ffffff', 3); circ(x, 32, 32, 5, '#fff3c4'); circ(x, 32, 32, 2.5, c); }
  };
  function drawBlessingIcon(id) {
    const c = cv(64, 64), x = ctxOf(c);
    const b = RPG.BLESSING_BY_ID[id] || { color: '#e8c15a' };
    icoBg(x, '#262036', '#12101c', 64, 64);
    // 메달리온 링
    const rg = x.createRadialGradient(32, 30, 2, 32, 32, 30); rg.addColorStop(0, b.color + '55'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = 'rgba(232,193,90,0.7)'; x.lineWidth = 1.6; x.beginPath(); x.arc(32, 32, 25, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(232,193,90,0.25)'; x.lineWidth = 1; x.beginPath(); x.arc(32, 32, 28.5, 0, Math.PI * 2); x.stroke();
    x.save(); x.translate(32, 32); x.scale(0.86, 0.86); x.translate(-32, -32);
    (BLESSING_GLYPH[id] || BLESSING_GLYPH.star_of_fortune)(x, b.color);
    x.restore();
    // 유색 외곽
    x.strokeStyle = 'rgba(18,14,28,0.9)'; x.lineWidth = 2; x.strokeRect(1, 1, 62, 62);
    return c;
  }

  /* =====================================================================
   * 레지스트리 & 초기화
   * ===================================================================== */
  S.tileCache = {};
  S.char = {};
  S.enemyFrames = {};
  S.bossFrames = {};
  S.obj = {};
  S.icons = {};

  S.tile = function (theme, ch, v, frame) {
    const key = theme + '|' + ch + '|' + v + '|' + (frame || 0);
    let c = S.tileCache[key];
    if (c) return c;
    if (theme === 'village') c = tileVillage(ch, v, frame);
    else if (theme === 'forest') c = tileForest(ch, v, frame);
    else if (theme === 'catacombs') c = tileCatacombs(ch, v, frame);
    else c = tileCitadel(ch, v, frame);
    S.tileCache[key] = c;
    return c;
  };
  S.tileVariants = function (ch) { return (ch === 's' || ch === '.' || ch === ',') ? 4 : (ch === '=' ? 4 : 2); };
  S.isAnimatedTile = function (ch) { return ch === 'W' || ch === 'L'; };

  S.prop = function (theme, ch, v) {
    const key = theme + '|prop|' + ch + '|' + v;
    if (S.tileCache[key]) return S.tileCache[key];
    let c, ay;
    if (ch === 'T') { c = buildTree(theme, v); ay = c.height - 4; }
    else if (ch === 'r') { c = theme === 'catacombs' ? propTombstone(theme) : propRock(theme, v); ay = c.height - 4; }
    else if (ch === 'p') { c = propPillar(theme, v); ay = c.height - 4; }
    else { c = propRock(theme, v); ay = c.height - 4; }
    const o = { c: c, ax: c.width / 2, ay: ay };
    S.tileCache[key] = o;
    return o;
  };

  /* 엔진에서 쓰는 신규 오브젝트 생성 헬퍼 */
  S.makeObj = function (kind, opt) {
    opt = opt || {};
    if (kind === 'lorestone') return drawLorestone(!!opt.read);
    if (kind === 'runeswitch') return drawRuneBrazier(!!opt.on);
    if (kind === 'crystal') return drawCrystalCluster(opt.hue || 'teal');
    if (kind === 'brokestatue') return drawBrokenStatue();
    if (kind === 'flag') return drawFlag(opt.banner);
    if (kind === 'brazier') return drawBrazier(opt.hue);
    if (kind === 'sarcophagus') return drawSarcophagus();
    if (kind === 'soulfire') return drawSoulfire();
    if (kind === 'floatdebris') return drawFloatDebris();
    if (kind === 'runeslab') return drawRuneSlab();
    if (kind === 'lumi') return drawLumi(opt.frame || 0);
    return null;
  };
  S.blessingIcon = function (id) { return drawBlessingIcon(id).toDataURL(); };

  S.init = function () {
    // characters (+ idle breathing frames)
    for (const k of Object.keys(CHAR_SPECS)) S.char[k] = buildCharSet(CHAR_SPECS[k]);
    // enemies: 4 frames each
    S.enemyFrames.slime = [0, 1, 2, 3].map(f => drawSlime(f));
    S.enemyFrames.goblin = [0, 1, 2, 3].map(f => drawGoblin(f));
    S.enemyFrames.forest_spirit = [0, 1, 2, 3].map(f => drawSpirit(f));
    S.enemyFrames.skeleton = [0, 1, 2, 3].map(f => drawSkeleton(f, false));
    S.enemyFrames.skeleton_archer = [0, 1, 2, 3].map(f => drawSkeleton(f, true));
    S.enemyFrames.necromancer = [0, 1, 2, 3].map(f => drawNecromancer(f));
    S.enemyFrames.black_knight = [0, 1, 2, 3].map(f => drawBlackKnight(f));
    S.enemyFrames.fire_imp = [0, 1, 2, 3].map(f => drawFireImp(f));
    // bosses
    S.bossFrames.forest_guardian = { 1: [0, 1, 2, 3].map(f => drawTreant(f)) };
    S.bossFrames.catacomb_golem = { 1: [0, 1, 2, 3].map(f => drawGolem(f)) };
    S.bossFrames.malachai = { 1: [0, 1, 2, 3].map(f => drawMalachai(f, 1)), 2: [0, 1, 2, 3].map(f => drawMalachai(f, 2)) };
    // objects
    S.obj.chestClosed = drawChest(false); S.obj.chestOpen = drawChest(true);
    S.obj.jar = drawJar(); S.obj.shrine = drawShrine(); S.obj.spring = drawSpring();
    S.obj.portal = drawPortalArch(); S.obj.campfire = drawCampfire(); S.obj.lamp = drawLamp();
    S.obj.barrel = drawBarrel(); S.obj.sign = drawSign(); S.obj.throne = drawThrone();
    S.obj.torch = drawTorch(); S.obj.sealClosed = drawSeal(false); S.obj.sealOpen = drawSeal(true); S.obj.altar = drawAltar();
    S.obj.lorestone = drawLorestone(false); S.obj.lorestoneRead = drawLorestone(true);
    S.obj.runeswitchOff = drawRuneBrazier(false); S.obj.runeswitchOn = drawRuneBrazier(true);
    S.obj.crystal = drawCrystalCluster('teal'); S.obj.crystalViolet = drawCrystalCluster('violet');
    S.obj.brokestatue = drawBrokenStatue(); S.obj.sarcophagus = drawSarcophagus();
    S.obj.soulfire = drawSoulfire(); S.obj.floatdebris = drawFloatDebris(); S.obj.runeslab = drawRuneSlab();
    S.obj.lumi = [0, 1, 2, 3].map(f => drawLumi(f));
    S.obj.brazier = drawBrazier(); S.obj.brazierRed = drawBrazier('red');
    S.obj.flag = {};
    S.obj.flag['#7a2a3a'] = drawFlag('#7a2a3a'); S.obj.flag['#2a4a7a'] = drawFlag('#2a4a7a'); S.obj.flag['#2f6a4a'] = drawFlag('#2f6a4a'); S.obj.flag['#7a1a2a'] = drawFlag('#7a1a2a');
    // buildings
    S.buildings = {};
    for (const m of Object.values(RPG.MAPS)) {
      for (const b of (m.buildings || [])) {
        const key = b.style + '|' + b.tw + 'x' + b.th;
        if (!S.buildings[key]) S.buildings[key] = drawBuilding(b.style, b.tw, b.th);
      }
    }
    // icons
    for (const id of Object.keys(SKILL_ICONS)) { const c = cv(48, 48), x = ctxOf(c); SKILL_ICONS[id](x); S.icons['skill_' + id] = c.toDataURL(); }
    for (const id of Object.keys(RPG.ITEMS)) { S.icons['item_' + id] = drawItemIcon(id).toDataURL(); }
    for (const cls of RPG.CLASS_LIST) { S.icons['emblem_' + cls] = drawClassEmblem(cls).toDataURL(); }
    for (const b of RPG.BLESSINGS) { S.icons['bless_' + b.id] = drawBlessingIcon(b.id).toDataURL(); }
    S.ready = true;
  };

  RPG.Sprites = S;
})();
