/* =====================================================================
 * 에테리아 연대기: 잔불의 성배 — sprites.js
 * Canvas 절차 생성: 타일(4지역) · 캐릭터(방향/걷기 4프레임) · 몬스터 · 보스
 *                  · 오브젝트 · 건물 · 아이콘. 외부 이미지 0.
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
  function shade(hex, amt) {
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
    color = color || '#120c1c'; pad = pad === undefined ? 1 : pad;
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

  /* =====================================================================
   * 캐릭터 (플레이어 3클래스 + NPC 3명) — 30x42, 발밑 y=41, 중심 x=15
   * ===================================================================== */
  const CHAR_SPECS = {
    paladin: { skin: '#f2c8a0', hair: '#e2b54c', hairStyle: 'short', torso: '#c9d1dd', trim: '#e8c15a', leg: '#4a5068', boot: '#2a2433', robe: false, weapon: 'sword', shield: true, accent: '#3457a8', wide: 1 },
    ranger: { skin: '#f0c39b', hair: '#7a4a2a', hairStyle: 'hood', hood: '#2f6b45', torso: '#3f8252', trim: '#b98b4a', leg: '#4d3b2a', boot: '#2d2118', robe: false, weapon: 'bow', accent: '#8a5a2c', wide: 0 },
    mage: { skin: '#f3cfae', hair: '#d6d0f2', hairStyle: 'hat', hat: '#4a3a9e', torso: '#5b49b8', trim: '#e6c86a', leg: '#3a2f72', boot: '#2a2250', robe: true, weapon: 'staff', accent: '#a48bff', wide: 0 },
    npc_elder: { skin: '#eec6a4', hair: '#dcd8cf', hairStyle: 'beard', torso: '#7a5a3a', trim: '#c9a25a', leg: '#5c4429', boot: '#3a2a1a', robe: true, weapon: 'stick', wide: 0 },
    npc_boren: { skin: '#e2a87c', hair: '#8a3a2c', hairStyle: 'bald', torso: '#7a4e2c', trim: '#c9a25a', leg: '#3d3226', boot: '#231a12', robe: false, weapon: 'hammer', apron: '#5b3a26', wide: 2 },
    npc_liana: { skin: '#f5d2b4', hair: '#e8d27a', hairStyle: 'long', torso: '#e9efe4', trim: '#4f9a6a', leg: '#d8e2d1', boot: '#3a5a44', robe: true, weapon: 'herb', wide: 0 }
  };

  function drawChar(sp, dir, f) {
    const c = cv(30, 42), x = ctxOf(c);
    const cx = 15;
    const step = [0, 1, 0, -1][f];
    const bob = (f === 1 || f === 3) ? 1 : 0;
    const wide = sp.wide || 0;
    const skin = sp.skin, skinD = shade(skin, -0.13), hair = sp.hair, torso = sp.torso, trim = sp.trim, leg = sp.leg, boot = sp.boot;
    const side = dir === 'side';

    /* ---- 다리 / 로브 자락 ---- */
    if (sp.robe) {
      const rw = 6 + wide;
      R(x, cx - rw + 1, 33 + bob, rw * 2 - 2, 6, shade(torso, -0.10));
      R(x, cx - rw, 36 + bob, rw * 2, 4, shade(torso, -0.2));
      R(x, cx - rw, 39 + bob, rw * 2, 1, shade(torso, -0.32));
      R(x, cx - rw + 1, 32 + bob, rw * 2 - 2, 2, trim);
      // boots peeking
      R(x, cx - 4 + (side ? step : 0), 39, 3, 2, boot);
      R(x, cx + 1 - (side ? step : 0), 39, 3, 2, boot);
    } else if (side) {
      R(x, cx - 3 + step, 30, 4, 8, leg); R(x, cx - 1 - step, 30, 4, 8, shade(leg, -0.15));
      R(x, cx - 4 + step, 37, 6, 3, boot); R(x, cx - 1 - step, 37, 6, 3, shade(boot, -0.15));
    } else {
      R(x, cx - 5, 30, 4, 8, leg); R(x, cx + 1, 30, 4, 8, shade(leg, -0.15));
      R(x, cx - 5, 37 - Math.max(0, step), 4, 3, boot); R(x, cx + 1, 37 + Math.max(0, -step), 4, 3, boot);
    }

    /* ---- 몸통 ---- */
    const tw = 5 + wide;
    R(x, cx - tw, 19 + bob, tw * 2, 12, torso);
    R(x, cx - tw, 19 + bob, 2, 12, shade(torso, 0.18));            // 하이라이트
    R(x, cx + tw - 2, 19 + bob, 2, 12, shade(torso, -0.2));        // 그림자
    R(x, cx - tw, 28 + bob, tw * 2, 2, trim);                      // 벨트
    if (sp.apron) R(x, cx - tw + 1, 22 + bob, tw * 2 - 2, 8, sp.apron);
    if (sp.accent && !sp.apron) { R(x, cx - 2, 20 + bob, 4, 8, sp.accent); R(x, cx - 1, 22 + bob, 2, 4, trim); }

    /* ---- 팔 ---- */
    const swing = side ? 1 : step;
    if (side) {
      // 뒤쪽 팔
      R(x, cx - 4, 20 + bob - step, 4, 8, shade(torso, -0.28));
      R(x, cx - 4, 27 + bob - step, 4, 3, skinD);
      // 앞쪽 팔 (무기 든 쪽)
      R(x, cx + 1, 20 + bob + step, 4, 8, torso);
      R(x, cx + 1, 27 + bob + step, 4, 3, skin);
    } else {
      R(x, cx - tw - 3, 20 + bob + swing, 4, 8, torso);
      R(x, cx - tw - 3, 27 + bob + swing, 4, 3, skin);
      R(x, cx + tw - 1, 20 + bob - swing, 4, 8, shade(torso, -0.08));
      R(x, cx + tw - 1, 27 + bob - swing, 4, 3, skin);
    }

    /* ---- 머리 ---- */
    const hy = 8 + bob;
    if (sp.hairStyle === 'hat') {
      // 얼굴
      R(x, cx - 5, hy + 2, 10, 9, skin);
      R(x, cx + 3, hy + 2, 2, 9, skinD);
      // 챙
      R(x, cx - 9, hy, 18, 3, sp.hat);
      R(x, cx - 9, hy + 2, 18, 1, shade(sp.hat, -0.25));
      // 원뿔
      R(x, cx - 5, hy - 2, 10, 2, sp.hat);
      R(x, cx - 3, hy - 5, 6, 3, shade(sp.hat, 0.08));
      R(x, cx - 1, hy - 8, 3, 3, shade(sp.hat, 0.16));
      R(x, cx - 5, hy + 1, 10, 1, sp.trim);
      // 별 장식
      R(x, cx - 1, hy - 1, 2, 2, sp.trim);
    } else if (sp.hairStyle === 'hood') {
      R(x, cx - 6, hy - 1, 12, 11, sp.hood);
      R(x, cx - 6, hy - 1, 12, 2, shade(sp.hood, 0.2));
      R(x, cx - 4, hy + 2, 8, 8, skin);
      R(x, cx - 6, hy + 1, 2, 9, sp.hood);
      R(x, cx + 4, hy + 1, 2, 9, sp.hood);
      R(x, cx - 6, hy + 8, 12, 2, shade(sp.hood, -0.2));
      if (!side) { R(x, cx + 2, hy, 4, 5, sp.hood); }
      // 머리카락 살짝
      R(x, cx - 3, hy + 2, 6, 1, hair);
    } else {
      R(x, cx - 5, hy, 10, 10, skin);
      R(x, cx - 5, hy, 2, 10, skinD);
      R(x, cx + 3, hy, 2, 10, skinD);
      if (dir === 'up') {
        R(x, cx - 5, hy, 10, 9, hair);
        if (sp.hairStyle === 'long') { R(x, cx - 5, hy + 6, 10, 10, hair); R(x, cx - 4, hy + 8, 8, 1, shade(hair, -0.18)); }
        if (sp.hairStyle === 'short') R(x, cx - 5, hy + 6, 10, 2, shade(hair, -0.15));
      } else if (side) {
        R(x, cx - 5, hy, 9, 4, hair);
        R(x, cx - 5, hy, 3, 9, hair);
        R(x, cx - 5, hy, 9, 1, shade(hair, 0.2));
        if (sp.hairStyle === 'long') R(x, cx - 6, hy + 4, 4, 12, hair);
        if (sp.hairStyle === 'bald') R(x, cx - 5, hy, 9, 2, hair);
        if (sp.hairStyle === 'beard') { R(x, cx - 1, hy + 6, 5, 5, hair); R(x, cx, hy + 9, 4, 2, shade(hair, -0.12)); }
      } else {
        R(x, cx - 5, hy, 10, 4, hair);
        R(x, cx - 5, hy, 2, 6, hair); R(x, cx + 3, hy, 2, 6, hair);
        R(x, cx - 4, hy, 6, 1, shade(hair, 0.2));
        if (sp.hairStyle === 'long') { R(x, cx - 6, hy + 3, 3, 12, hair); R(x, cx + 3, hy + 3, 3, 12, hair); }
        if (sp.hairStyle === 'bald') { R(x, cx - 5, hy, 10, 1, shade(hair, 0.25)); }
        if (sp.hairStyle === 'beard') { R(x, cx - 4, hy + 6, 8, 5, hair); R(x, cx - 2, hy + 9, 4, 2, shade(hair, -0.12)); R(x, cx - 2, hy + 6, 4, 1, shade(skin, -0.3)); }
      }
    }

    /* ---- 얼굴 (정면/측면) ---- */
    if (dir === 'down') {
      R(x, cx - 3, hy + 4, 2, 2, '#2a1f2e'); R(x, cx + 1, hy + 4, 2, 2, '#2a1f2e');
      R(x, cx - 3, hy + 4, 1, 1, '#ffffff'); R(x, cx + 1, hy + 4, 1, 1, '#ffffff');
      R(x, cx - 1, hy + 7, 2, 1, shade(skin, -0.28));
    } else if (dir === 'side') {
      R(x, cx + 1, hy + 4, 2, 2, '#2a1f2e'); R(x, cx + 1, hy + 4, 1, 1, '#ffffff');
      R(x, cx + 4, hy + 5, 1, 2, skinD);
    }

    /* ---- 무기 / 방패 ---- */
    const w = sp.weapon;
    const armY = 20 + bob;
    if (w === 'sword') {
      const sx = side ? cx + 5 : cx + tw + 0;
      const sy = side ? 6 + bob + swing : 7 + bob;
      R(x, sx, sy, 3, 17, '#dfe6f0'); R(x, sx, sy, 1, 17, '#ffffff'); R(x, sx + 2, sy, 1, 17, '#9aa6ba');
      R(x, sx - 2, sy + 16, 7, 2, trim); R(x, sx + 0, sy + 18, 3, 3, '#5a3a22');
    }
    if (sp.shield) {
      if (side) {
        ell(x, cx - 4, armY + 6, 5, 6, trim); ell(x, cx - 4, armY + 6, 3.5, 4.5, sp.accent); R(x, cx - 5, armY + 4, 2, 4, trim);
      } else {
        const shx = cx - tw - 4;
        R(x, shx, armY + 1, 7, 10, trim); R(x, shx + 1, armY + 2, 5, 8, sp.accent);
        R(x, shx + 2, armY + 3, 3, 1, trim); R(x, shx + 3, armY + 1, 1, 7, trim);
        R(x, shx + 1, armY + 9, 5, 1, shade(trim, -0.25));
      }
    }
    if (w === 'bow') {
      const bx = side ? cx + 5 : cx + tw + 2, by = 21 + bob;
      x.strokeStyle = '#8a5a2c'; x.lineWidth = 2; x.beginPath(); x.arc(bx - 2, by, 10, -1.05, 1.05); x.stroke();
      x.strokeStyle = '#d8d2c0'; x.lineWidth = 1; x.beginPath(); x.moveTo(bx - 2 + Math.cos(-1.05) * 10, by + Math.sin(-1.05) * 10); x.lineTo(bx - 2 + Math.cos(1.05) * 10, by + Math.sin(1.05) * 10); x.stroke();
      R(x, bx - 3, by - 1, 2, 2, '#e6c86a');
    }
    if (w === 'staff' || w === 'herb') {
      const sx = side ? cx + 6 : cx + tw + 1;
      R(x, sx, 8 + bob, 2, 31, '#6b4a2c'); R(x, sx, 8 + bob, 1, 31, '#8a6238');
      if (w === 'staff') {
        circ(x, sx + 1, 6 + bob, 4, shade(sp.accent, -0.35)); circ(x, sx + 1, 6 + bob, 3, sp.accent); circ(x, sx, 5 + bob, 1.2, '#ffffff');
      } else {
        ell(x, sx + 1, 6 + bob, 4, 2.5, '#4f9a6a'); ell(x, sx + 3, 4 + bob, 2, 2, '#6fc08a');
      }
    }
    if (w === 'stick') {
      const sx = side ? cx + 5 : cx + tw + 1;
      R(x, sx, 16 + bob, 2, 23, '#6b4a2c'); R(x, sx - 1, 15 + bob, 4, 2, '#8a6238');
    }
    if (w === 'hammer') {
      const sx = side ? cx + 5 : cx + tw + 0;
      R(x, sx + 1, 12 + bob, 2, 24, '#7a5230'); R(x, sx - 2, 9 + bob, 8, 5, '#9aa6ba'); R(x, sx - 2, 9 + bob, 8, 1, '#d7dee8'); R(x, sx - 2, 13 + bob, 8, 1, '#5c6678');
    }
    return c;
  }

  function buildCharSet(spec) {
    const set = { down: [], up: [], left: [], right: [] };
    for (let f = 0; f < 4; f++) {
      set.down.push(outline(drawChar(spec, 'down', f)));
      set.up.push(outline(drawChar(spec, 'up', f)));
      set.right.push(outline(drawChar(spec, 'side', f)));
      set.left.push(mirror(set.right[f]));
    }
    return set;
  }

  /* =====================================================================
   * 몬스터
   * ===================================================================== */
  function drawSlime(f) {
    const c = cv(30, 26), x = ctxOf(c);
    const w = [21, 18, 24, 19][f], h = [16, 20, 13, 18][f];
    const bx = 15, by = 24;
    const cy = by - h / 2;
    ell(x, bx, cy, w / 2, h / 2, '#2b8a70');
    ell(x, bx, cy - 1, w / 2 - 1, h / 2 - 1, '#3fbf96');
    ell(x, bx - 2, cy - 3, w / 4, h / 4, '#8ff0d0');
    ell(x, bx - 4, cy - 4, 2, 1.5, '#ffffff');
    // eyes
    const ey = cy - 1;
    R(x, bx - 5, ey, 2, 3, '#10231e'); R(x, bx + 3, ey, 2, 3, '#10231e');
    R(x, bx - 5, ey, 1, 1, '#ffffff'); R(x, bx + 3, ey, 1, 1, '#ffffff');
    if (f % 2 === 0) R(x, bx - 1, ey + 4, 2, 1, '#10231e');
    R(x, bx - w / 2 + 2, by - 2, w - 4, 2, '#1c5c4c');
    return outline(c, '#0c2a22');
  }

  function drawGoblin(f) {
    const c = cv(28, 34), x = ctxOf(c);
    const step = [0, 1, 0, -1][f], bob = (f % 2) ? 1 : 0, cx = 14;
    const skin = '#6fae4a', dk = '#3f6e2e', lt = '#93cc68';
    R(x, cx - 5, 26, 4, 6, dk); R(x, cx + 1, 26, 4, 6, dk);
    R(x, cx - 6, 31 - Math.max(0, step), 5, 2, '#3a2a1c'); R(x, cx + 1, 31 + Math.max(0, -step), 5, 2, '#3a2a1c');
    // torso
    R(x, cx - 6, 17 + bob, 12, 10, skin); R(x, cx - 6, 17 + bob, 2, 10, lt); R(x, cx + 4, 17 + bob, 2, 10, dk);
    R(x, cx - 6, 24 + bob, 12, 2, '#7a5230'); R(x, cx - 1, 24 + bob, 3, 2, '#c9a25a');
    // arms
    R(x, cx - 9, 18 + bob + step, 3, 7, skin); R(x, cx + 6, 18 + bob - step, 3, 7, dk);
    // head
    R(x, cx - 5, 8 + bob, 10, 9, skin); R(x, cx - 5, 8 + bob, 10, 2, lt);
    // ears
    tri(x, cx - 5, 10 + bob, cx - 11, 7 + bob, cx - 5, 14 + bob, skin);
    tri(x, cx + 5, 10 + bob, cx + 11, 7 + bob, cx + 5, 14 + bob, skin);
    R(x, cx - 3, 11 + bob, 2, 2, '#ffd23e'); R(x, cx + 1, 11 + bob, 2, 2, '#ffd23e');
    R(x, cx - 2, 14 + bob, 4, 1, '#2a1a12'); R(x, cx - 1, 14 + bob, 1, 1, '#ffffff'); R(x, cx + 1, 14 + bob, 1, 1, '#ffffff');
    // dagger
    R(x, cx + 8, 12 + bob - step, 2, 11, '#c9d1dd'); R(x, cx + 7, 21 + bob - step, 4, 2, '#7a5230');
    return outline(c, '#132414');
  }

  function drawSpirit(f) {
    const c = cv(30, 34), x = ctxOf(c);
    const bob = [0, -2, 0, 2][f], cx = 15, cy = 16 + bob;
    // tail wisps
    ell(x, cx, cy + 9, 4, 6, 'rgba(90,220,190,0.55)');
    ell(x, cx - 3, cy + 12, 2, 4, 'rgba(90,220,190,0.35)');
    ell(x, cx + 3, cy + 12, 2, 4, 'rgba(90,220,190,0.35)');
    // body
    ell(x, cx, cy, 9, 10, '#2c8f7a');
    ell(x, cx, cy - 1, 7.5, 8.5, '#52d6b4');
    ell(x, cx - 2, cy - 3, 4, 4, '#b4ffe8');
    // leaf crown
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI + i * (Math.PI / 4);
      const lx = cx + Math.cos(a) * 9, ly = cy - 3 + Math.sin(a) * 7;
      ell(x, lx, ly, 3, 2, i % 2 ? '#3f9a4f' : '#57b85f');
    }
    // face
    ell(x, cx - 3, cy, 1.6, 2.4, '#0c2a24'); ell(x, cx + 3, cy, 1.6, 2.4, '#0c2a24');
    ell(x, cx - 3, cy - 0.5, 0.8, 1, '#ffffff'); ell(x, cx + 3, cy - 0.5, 0.8, 1, '#ffffff');
    // floating mote
    R(x, cx - 12, cy - 8 + (f % 2) * 2, 2, 2, '#aef7e2'); R(x, cx + 10, cy - 4 - (f % 2) * 2, 2, 2, '#aef7e2');
    return outline(c, '#0e3029');
  }

  function drawSkeleton(f, archer) {
    const c = cv(28, 40), x = ctxOf(c);
    const step = [0, 1, 0, -1][f], bob = (f % 2) ? 1 : 0, cx = 14;
    const bone = '#e6e2d0', dk = '#a8a290', sh = '#6f6a5c';
    // legs
    R(x, cx - 4, 27, 2, 10, bone); R(x, cx + 2, 27, 2, 10, dk);
    R(x, cx - 5, 36 - Math.max(0, step), 4, 2, bone); R(x, cx + 1, 36 + Math.max(0, -step), 4, 2, dk);
    // pelvis + spine + ribs
    R(x, cx - 4, 25 + bob, 8, 2, bone);
    R(x, cx - 1, 16 + bob, 2, 9, dk);
    for (let i = 0; i < 3; i++) { R(x, cx - 5, 17 + bob + i * 3, 10, 2, bone); R(x, cx - 5, 17 + bob + i * 3 + 2, 10, 1, sh); }
    // arms
    R(x, cx - 8, 18 + bob + step, 2, 8, bone); R(x, cx + 6, 18 + bob - step, 2, 8, dk);
    // skull
    R(x, cx - 5, 6 + bob, 10, 9, bone); R(x, cx - 5, 13 + bob, 10, 2, sh);
    R(x, cx - 4, 15 + bob, 2, 2, bone); R(x, cx - 1, 15 + bob, 2, 2, bone); R(x, cx + 2, 15 + bob, 2, 2, bone);
    ell(x, cx - 2.5, 10 + bob, 1.8, 2.2, '#1a1420'); ell(x, cx + 2.5, 10 + bob, 1.8, 2.2, '#1a1420');
    R(x, cx - 2, 10 + bob, 1, 1, '#ff5a4a'); R(x, cx + 3, 10 + bob, 1, 1, '#ff5a4a');
    R(x, cx - 1, 13 + bob, 2, 1, sh);
    if (archer) {
      // bow + quiver
      x.strokeStyle = '#7a5230'; x.lineWidth = 2; x.beginPath(); x.arc(cx + 5, 21 + bob, 10, -1.05, 1.05); x.stroke();
      x.strokeStyle = '#d8d2c0'; x.lineWidth = 1; x.beginPath(); x.moveTo(cx + 5 + Math.cos(-1.05) * 10, 21 + bob + Math.sin(-1.05) * 10); x.lineTo(cx + 5 + Math.cos(1.05) * 10, 21 + bob + Math.sin(1.05) * 10); x.stroke();
      R(x, cx - 8, 14 + bob, 3, 9, '#5a3a22'); R(x, cx - 9, 12 + bob, 1, 3, '#e6e2d0'); R(x, cx - 7, 12 + bob, 1, 3, '#e6e2d0'); R(x, cx - 5, 13 + bob, 1, 3, '#e6e2d0');
    } else {
      // rusty sword
      R(x, cx + 7, 8 + bob - step, 2, 16, '#a8a290'); R(x, cx + 7, 8 + bob - step, 1, 16, '#d0cbc0');
      R(x, cx + 5, 23 + bob - step, 6, 2, '#6b4a2c'); R(x, cx + 7, 25 + bob - step, 2, 3, '#3a2a1a');
    }
    return outline(c, '#16121c');
  }

  function drawNecromancer(f) {
    const c = cv(30, 42), x = ctxOf(c);
    const bob = [0, 1, 0, -1][f], cx = 15;
    const robe = '#2e1f4a', robeL = '#45306e', rune = '#c05cff';
    // robe
    tri(x, cx - 6, 19 + bob, cx + 6, 19 + bob, cx, 5 + bob, robe);
    R(x, cx - 6, 17 + bob, 12, 22, robe);
    R(x, cx - 8, 35 + bob, 16, 4, shade(robe, -0.15));
    R(x, cx - 6, 17 + bob, 2, 21, robeL);
    R(x, cx + 4, 17 + bob, 2, 22, shade(robe, -0.2));
    // runes
    R(x, cx - 1, 24 + bob, 2, 2, rune); R(x, cx - 3, 29 + bob, 2, 2, rune); R(x, cx + 2, 31 + bob, 2, 2, rune);
    // hood
    ell(x, cx, 13 + bob, 7, 7, robe);
    R(x, cx - 7, 14 + bob, 14, 4, robe);
    ell(x, cx, 15 + bob, 4.5, 4, '#120a20');
    R(x, cx - 3, 14 + bob, 2, 2, rune); R(x, cx + 1, 14 + bob, 2, 2, rune);
    R(x, cx - 2, 14 + bob, 1, 1, '#ffffff'); R(x, cx + 2, 14 + bob, 1, 1, '#ffffff');
    // arms + staff
    R(x, cx - 10, 21 + bob, 3, 8, robe); R(x, cx - 11, 28 + bob, 3, 2, '#d8d0e8');
    R(x, cx + 8, 10 + bob, 2, 30, '#3a2a50');
    circ(x, cx + 9, 9 + bob, 4, '#6a2a9a'); circ(x, cx + 9, 9 + bob, 2.6, rune); circ(x, cx + 8, 8 + bob, 1, '#ffffff');
    R(x, cx + 7, 19 + bob, 3, 8, robe);
    return outline(c, '#0e0818');
  }

  function drawBlackKnight(f) {
    const c = cv(34, 46), x = ctxOf(c);
    const step = [0, 1, 0, -1][f], bob = (f % 2) ? 1 : 0, cx = 17;
    const steel = '#3a3d55', lt = '#666c8e', dk = '#22243a', red = '#c0392b', gold = '#c9a54a';
    // legs
    R(x, cx - 6, 33, 5, 9, steel); R(x, cx + 1, 33, 5, 9, dk);
    R(x, cx - 7, 41 - Math.max(0, step), 6, 3, dk); R(x, cx + 1, 41 + Math.max(0, -step), 6, 3, dk);
    // torso
    R(x, cx - 8, 20 + bob, 16, 14, steel); R(x, cx - 8, 20 + bob, 2, 14, lt); R(x, cx + 6, 20 + bob, 2, 14, dk);
    R(x, cx - 8, 29 + bob, 16, 2, gold); R(x, cx - 2, 21 + bob, 4, 8, red);
    // pauldrons
    R(x, cx - 12, 18 + bob, 6, 5, lt); R(x, cx - 12, 22 + bob, 6, 1, dk);
    R(x, cx + 6, 18 + bob, 6, 5, steel); R(x, cx + 6, 22 + bob, 6, 1, dk);
    // arms
    R(x, cx - 12, 23 + bob + step, 4, 9, steel); R(x, cx + 8, 23 + bob - step, 4, 9, dk);
    // helm
    R(x, cx - 6, 7 + bob, 12, 12, steel); R(x, cx - 6, 7 + bob, 12, 2, lt);
    R(x, cx - 5, 12 + bob, 10, 2, '#0a0a12');
    R(x, cx - 4, 12 + bob, 2, 2, '#ff5a4a'); R(x, cx + 2, 12 + bob, 2, 2, '#ff5a4a');
    R(x, cx - 1, 16 + bob, 2, 3, dk);
    // plume
    R(x, cx - 1, 3 + bob, 4, 4, red); R(x, cx, 2 + bob, 2, 2, shade(red, 0.2));
    // greatsword
    const sy = 6 + bob - step * 0;
    R(x, cx + 9, sy, 3, 22, '#8d93a8'); R(x, cx + 9, sy, 1, 22, '#c9d0e2'); R(x, cx + 11, sy, 1, 22, '#5a6078');
    R(x, cx + 6, sy + 21, 9, 2, gold); R(x, cx + 9, sy + 23, 3, 4, '#3a2a1a');
    return outline(c, '#0c0c16');
  }

  function drawFireImp(f) {
    const c = cv(26, 30), x = ctxOf(c);
    const bob = [0, -1, 0, 1][f], cx = 13;
    const red = '#d9482b', dk = '#8a2618', lt = '#f5854a', belly = '#f5a142';
    // wings
    const wy = -2 + (f % 2);
    tri(x, cx - 4, 14 + bob, cx - 12, 9 + bob + wy, cx - 5, 20 + bob, dk);
    tri(x, cx + 4, 14 + bob, cx + 12, 9 + bob + wy, cx + 5, 20 + bob, dk);
    // tail flame
    R(x, cx + 4, 24 + bob, 4, 2, red); ell(x, cx + 9, 24 + bob, 2.5, 2.5, '#ffb347'); ell(x, cx + 9, 23 + bob, 1.2, 1.2, '#ffe08a');
    // legs
    R(x, cx - 4, 24 + bob, 3, 5, dk); R(x, cx + 1, 24 + bob, 3, 5, dk);
    R(x, cx - 5, 28, 4, 2, '#3a1a12'); R(x, cx + 1, 28, 4, 2, '#3a1a12');
    // body
    ell(x, cx, 19 + bob, 6.5, 7, red); ell(x, cx, 21 + bob, 4, 4.5, belly); ell(x, cx - 2, 16 + bob, 3, 2.5, lt);
    // arms
    R(x, cx - 9, 17 + bob, 3, 6, red); R(x, cx + 6, 17 + bob, 3, 6, red);
    // head
    ell(x, cx, 10 + bob, 6, 5.5, red); ell(x, cx - 1.5, 8 + bob, 3, 2, lt);
    // horns
    tri(x, cx - 5, 7 + bob, cx - 7, 1 + bob, cx - 2, 6 + bob, '#f2d7a8');
    tri(x, cx + 5, 7 + bob, cx + 7, 1 + bob, cx + 2, 6 + bob, '#f2d7a8');
    // eyes + mouth
    R(x, cx - 4, 10 + bob, 2, 2, '#ffe45a'); R(x, cx + 2, 10 + bob, 2, 2, '#ffe45a');
    R(x, cx - 2, 13 + bob, 4, 1, '#3a0e0a'); R(x, cx - 1, 13 + bob, 1, 1, '#ffffff'); R(x, cx + 1, 13 + bob, 1, 1, '#ffffff');
    return outline(c, '#2a0a08');
  }

  /* =====================================================================
   * 보스
   * ===================================================================== */
  function drawTreant(f) {
    const c = cv(78, 90), x = ctxOf(c);
    const sway = [0, 1, 0, -1][f], cx = 39, bob = f % 2;
    const bark = '#5b432a', barkD = '#3a2a1a', barkL = '#7a5c3c', moss = '#4f8a44', mossL = '#6fb056';
    // roots
    ell(x, cx - 20, 84, 12, 5, barkD); ell(x, cx + 20, 84, 12, 5, barkD); ell(x, cx, 85, 18, 5, bark);
    // trunk
    R(x, cx - 15, 36, 30, 48, bark);
    R(x, cx - 15, 36, 5, 48, barkD); R(x, cx + 10, 36, 5, 48, barkD);
    for (let i = 0; i < 8; i++) R(x, cx - 10 + (i % 3) * 8, 42 + i * 5, 2, 4 + (i % 2) * 2, barkL);
    for (let i = 0; i < 6; i++) R(x, cx - 14 + (i * 7) % 26, 38 + i * 8, 2, 5, barkD);
    // moss
    ell(x, cx - 10, 76, 8, 5, moss); ell(x, cx + 12, 66, 6, 4, moss); R(x, cx - 8, 78, 4, 3, mossL);
    // face
    const fy = 54 + bob;
    tri(x, cx - 12, fy, cx - 3, fy + 3, cx - 8, fy + 8, '#1c3018');
    tri(x, cx + 12, fy, cx + 3, fy + 3, cx + 8, fy + 8, '#1c3018');
    circ(x, cx - 8, fy + 4, 2.6, '#b8f078'); circ(x, cx + 8, fy + 4, 2.6, '#b8f078');
    circ(x, cx - 8, fy + 4, 1.2, '#ffffff'); circ(x, cx + 8, fy + 4, 1.2, '#ffffff');
    R(x, cx - 6, fy + 13, 12, 5, '#170e0a'); R(x, cx - 4, fy + 13, 2, 2, mossL); R(x, cx + 1, fy + 13, 2, 2, mossL); R(x, cx - 1, fy + 16, 2, 2, mossL);
    // arms
    const ay = 46 + bob;
    R(x, cx - 36, ay + 4 - sway, 22, 7, bark); R(x, cx - 38, ay - 2 - sway, 12, 12, barkD); ell(x, cx - 36, ay + 2 - sway, 8, 8, moss);
    R(x, cx + 14, ay + 4 + sway, 22, 7, bark); R(x, cx + 26, ay - 2 + sway, 12, 12, barkD); ell(x, cx + 36, ay + 2 + sway, 8, 8, moss);
    // canopy
    const cs = sway;
    ell(x, cx - 16 + cs, 24, 16, 14, '#2b6236'); ell(x, cx + 16 + cs, 24, 16, 14, '#2b6236'); ell(x, cx + cs, 16, 22, 15, '#357a40');
    ell(x, cx - 10 + cs, 20, 12, 10, '#46964c'); ell(x, cx + 12 + cs, 18, 12, 10, '#46964c'); ell(x, cx + cs, 12, 14, 9, '#57aa58');
    ell(x, cx - 8 + cs, 12, 6, 4, '#79c46e'); ell(x, cx + 10 + cs, 22, 5, 3, '#79c46e');
    // hanging moss
    R(x, cx - 24 + cs, 32, 3, 8, '#3f7a4a'); R(x, cx + 20 + cs, 33, 3, 7, '#3f7a4a'); R(x, cx - 2 + cs, 30, 3, 6, '#3f7a4a');
    return outline(c, '#0f1a10');
  }

  function drawGolem(f) {
    const c = cv(82, 92), x = ctxOf(c);
    const bob = [0, 1, 0, -1][f], cx = 41;
    const st = '#5a5f72', stD = '#33374a', stL = '#8288a0', rune = '#7de0ff';
    // feet
    R(x, cx - 24, 82 + bob, 18, 8, stD); R(x, cx + 6, 82 - bob, 18, 8, stD);
    R(x, cx - 24, 82 + bob, 18, 2, st); R(x, cx + 6, 82 - bob, 18, 2, st);
    // legs
    R(x, cx - 20, 70 + bob, 12, 13, st); R(x, cx + 8, 70 - bob, 12, 13, st);
    // pelvis + torso
    R(x, cx - 18, 62 + bob, 36, 10, stD);
    R(x, cx - 20, 34 + bob, 40, 30, st);
    R(x, cx - 20, 34 + bob, 5, 30, stL); R(x, cx + 13, 34 + bob, 7, 30, stD);
    R(x, cx - 12, 40 + bob, 24, 2, stD); R(x, cx - 12, 50 + bob, 24, 2, stD);
    // cracks + runes
    R(x, cx - 6, 38 + bob, 2, 8, stD); R(x, cx - 2, 44 + bob, 2, 6, stD); R(x, cx + 2, 46 + bob, 6, 2, rune);
    R(x, cx - 10, 54 + bob, 4, 4, rune); R(x, cx + 4, 56 + bob, 4, 4, rune); R(x, cx - 2, 58 + bob, 4, 2, rune);
    R(x, cx + 6, 36 + bob, 2, 6, rune);
    // shoulders + arms + fists
    const sw = [0, -1, 0, 1][f];
    R(x, cx - 32, 32 + bob, 14, 14, stD); R(x, cx + 18, 32 + bob, 14, 14, stD);
    R(x, cx - 32, 32 + bob, 14, 3, stL); R(x, cx + 18, 32 + bob, 14, 3, st);
    R(x, cx - 34, 46 + bob - sw, 14, 20, st); R(x, cx + 20, 46 + bob + sw, 14, 20, st);
    R(x, cx - 36, 64 + bob - sw, 18, 16, stD); R(x, cx + 18, 64 + bob + sw, 18, 16, stD);
    R(x, cx - 36, 64 + bob - sw, 18, 3, st); R(x, cx + 18, 64 + bob + sw, 18, 3, st);
    R(x, cx - 32, 70 + bob - sw, 4, 4, rune); R(x, cx + 28, 70 + bob + sw, 4, 4, rune);
    // head
    R(x, cx - 11, 16 + bob, 22, 18, st); R(x, cx - 11, 16 + bob, 22, 3, stL); R(x, cx + 7, 16 + bob, 4, 18, stD);
    R(x, cx - 7, 23 + bob, 5, 4, '#0c1420'); R(x, cx + 2, 23 + bob, 5, 4, '#0c1420');
    R(x, cx - 6, 24 + bob, 3, 2, rune); R(x, cx + 3, 24 + bob, 3, 2, rune);
    R(x, cx - 5, 29 + bob, 10, 2, stD);
    return outline(c, '#10121c');
  }

  function drawMalachai(f, phase) {
    const c = cv(66, 88), x = ctxOf(c);
    const bob = [0, 1, 0, -1][f], fy = f % 2, cx = 33;
    const armor = '#1f1b2e', armorL = '#4b3f6e', edge = '#6a5a9a', cape = '#7a1626', capeD = '#4a0c18', gold = '#e8c15a';
    const glow = phase >= 2 ? '#ff7a3d' : '#ff4a4a', eye = phase >= 2 ? '#ffd25a' : '#ff5a4a';
    // cape
    tri(x, cx - 20, 22 + bob, cx + 20, 22 + bob, cx - 26 + fy, 84, cape);
    tri(x, cx - 20, 22 + bob, cx + 22, 22 + bob, cx + 26 - fy, 84, capeD);
    R(x, cx - 22, 40 + bob, 44, 44, capeD);
    // legs
    R(x, cx - 12, 62, 9, 20, armor); R(x, cx + 3, 62, 9, 20, '#15121f');
    R(x, cx - 14, 80, 12, 5, armorL); R(x, cx + 2, 80, 12, 5, '#2a2440');
    // torso
    R(x, cx - 14, 28 + bob, 28, 36, armor);
    R(x, cx - 14, 28 + bob, 4, 36, armorL); R(x, cx + 9, 28 + bob, 5, 36, '#15121f');
    R(x, cx - 14, 56 + bob, 28, 4, gold);
    R(x, cx - 4, 30 + bob, 8, 14, shade(cape, 0.05));
    // chest embers / cracks
    R(x, cx - 2, 34 + bob, 2, 8, glow); R(x, cx - 6, 40 + bob, 4, 2, glow); R(x, cx + 3, 44 + bob, 4, 2, glow);
    if (phase >= 2) { R(x, cx - 10, 46 + bob, 3, 3, glow); R(x, cx + 7, 36 + bob, 3, 3, glow); R(x, cx - 8, 30 + bob, 2, 5, glow); }
    // pauldrons (spiked)
    tri(x, cx - 24, 30 + bob, cx - 12, 24 + bob, cx - 10, 34 + bob, armorL);
    tri(x, cx + 24, 30 + bob, cx + 12, 24 + bob, cx + 10, 34 + bob, armor);
    R(x, cx - 24, 30 + bob, 14, 6, armorL); R(x, cx + 10, 30 + bob, 14, 6, armor);
    tri(x, cx - 22, 30 + bob, cx - 20, 22 + bob, cx - 16, 30 + bob, edge);
    tri(x, cx + 22, 30 + bob, cx + 20, 22 + bob, cx + 16, 30 + bob, edge);
    // arms
    R(x, cx - 26, 36 + bob, 7, 18, armor); R(x, cx + 19, 36 + bob, 7, 18, armor);
    R(x, cx - 26, 53 + bob, 7, 5, armorL); R(x, cx + 19, 53 + bob, 7, 5, armorL);
    // helm
    R(x, cx - 9, 8 + bob, 18, 18, armor); R(x, cx - 9, 8 + bob, 18, 3, armorL);
    R(x, cx - 7, 15 + bob, 14, 3, '#07060c');
    R(x, cx - 5, 15 + bob, 4, 3, eye); R(x, cx + 1, 15 + bob, 4, 3, eye);
    R(x, cx - 1, 18 + bob, 2, 8, '#2a2440');
    // crown
    R(x, cx - 9, 5 + bob, 18, 3, gold);
    for (let i = 0; i < 4; i++) tri(x, cx - 9 + i * 5, 5 + bob, cx - 6.5 + i * 5, 0 + bob - (i === 1 || i === 2 ? 1 : 0), cx - 4 + i * 5, 5 + bob, gold);
    R(x, cx - 2, 6 + bob, 4, 2, phase >= 2 ? '#ff7a3d' : '#e04040');
    // greatsword
    const sx = cx + 22, sy = 4 + bob;
    R(x, sx, sy, 5, 54, '#2a2440'); R(x, sx + 1, sy, 2, 54, '#6a5a9a'); R(x, sx + 4, sy, 1, 54, glow);
    tri(x, sx, sy, sx + 5, sy, sx + 2.5, sy - 8, '#6a5a9a');
    R(x, sx - 4, sy + 52, 13, 3, gold); R(x, sx + 1, sy + 55, 3, 8, '#3a2a1a');
    if (phase >= 2) {
      // aura flames
      ell(x, cx - 18, 22 + bob + fy, 4, 7, 'rgba(255,122,61,0.55)'); ell(x, cx + 18, 22 + bob - fy, 4, 7, 'rgba(255,122,61,0.55)');
      ell(x, sx + 2, sy - 10, 4, 6, 'rgba(255,122,61,0.6)');
    }
    return outline(c, '#08060e');
  }

  /* =====================================================================
   * 오브젝트
   * ===================================================================== */
  function drawChest(open) {
    const c = cv(32, 30), x = ctxOf(c);
    const wood = '#8a5a2c', woodL = '#b07a40', woodD = '#5c3a1a', iron = '#d8b45a', ironD = '#8a6a2a';
    R(x, 3, 14, 26, 14, wood); R(x, 3, 14, 26, 2, woodL); R(x, 3, 26, 26, 2, woodD);
    R(x, 5, 14, 3, 14, iron); R(x, 24, 14, 3, 14, iron); R(x, 5, 14, 1, 14, ironD);
    if (!open) {
      R(x, 3, 6, 26, 9, wood); R(x, 3, 6, 26, 2, woodL); R(x, 3, 13, 26, 2, woodD);
      R(x, 5, 6, 3, 9, iron); R(x, 24, 6, 3, 9, iron);
      R(x, 14, 12, 4, 5, iron); R(x, 15, 14, 2, 2, '#3a2a1a');
    } else {
      R(x, 4, 3, 24, 6, wood); R(x, 4, 3, 24, 2, woodL); R(x, 4, 8, 24, 1, woodD);
      R(x, 6, 3, 3, 6, iron); R(x, 23, 3, 3, 6, iron);
      const g = x.createLinearGradient(0, 12, 0, 20); g.addColorStop(0, '#fff3a8'); g.addColorStop(1, '#f2c14a');
      x.fillStyle = g; x.fillRect(6, 12, 20, 6);
      R(x, 14, 11, 4, 2, '#fffbe0');
    }
    return outline(c, '#1c1008');
  }

  function drawJar() {
    const c = cv(22, 26), x = ctxOf(c);
    ell(x, 11, 15, 8, 8.5, '#4a5568'); ell(x, 11, 14, 7, 7, '#687690'); ell(x, 8, 11, 2.5, 3, '#9fb0c8');
    R(x, 6, 5, 10, 4, '#3a4456'); R(x, 5, 4, 12, 2, '#7a8aa8');
    R(x, 9, 3, 4, 2, '#55627a');
    R(x, 12, 13, 2, 5, '#3a4456'); R(x, 13, 17, 3, 2, '#3a4456');
    return outline(c, '#141a26');
  }

  function drawShrine() {
    const c = cv(38, 52), x = ctxOf(c);
    const st = '#5b5f74', stD = '#33364a', stL = '#868ba4', gold = '#e8c15a';
    R(x, 4, 44, 30, 6, stD); R(x, 6, 40, 26, 5, st);
    R(x, 12, 22, 14, 20, st); R(x, 12, 22, 3, 20, stL); R(x, 23, 22, 3, 20, stD);
    R(x, 15, 28, 2, 2, '#ffb85a'); R(x, 21, 32, 2, 2, '#ffb85a'); R(x, 18, 24, 2, 6, '#ffb85a');
    // bowl
    R(x, 6, 16, 26, 5, st); R(x, 6, 16, 26, 2, stL); R(x, 8, 21, 22, 3, stD);
    ell(x, 19, 16, 10, 3.5, '#ff9a3d'); ell(x, 19, 15, 6, 2.2, '#ffe08a'); ell(x, 19, 15, 3, 1.2, '#ffffff');
    // top ornaments
    R(x, 4, 12, 3, 4, gold); R(x, 31, 12, 3, 4, gold); R(x, 17, 10, 4, 4, gold);
    return outline(c, '#14121c');
  }

  function drawSpring() {
    const c = cv(72, 64), x = ctxOf(c);
    // rim
    ell(x, 36, 44, 34, 17, '#5b5f74'); ell(x, 36, 40, 34, 17, '#868ba4'); ell(x, 36, 40, 30, 14, '#3a3f54');
    // water
    ell(x, 36, 41, 28, 12, '#1f6a9a'); ell(x, 36, 40, 26, 10.5, '#3aa6d8'); ell(x, 36, 39, 20, 7.5, '#7fd8f5');
    ell(x, 30, 37, 8, 3, '#c8f2ff');
    // spout
    R(x, 32, 14, 8, 22, '#868ba4'); R(x, 32, 14, 3, 22, '#b8bdd4'); R(x, 37, 14, 3, 22, '#5b5f74');
    R(x, 28, 10, 16, 6, '#868ba4'); R(x, 28, 10, 16, 2, '#c8cde0');
    ell(x, 36, 12, 6, 2.5, '#bff0ff');
    // runes on rim
    R(x, 10, 48, 3, 3, '#7fd8f5'); R(x, 58, 48, 3, 3, '#7fd8f5'); R(x, 34, 54, 3, 3, '#7fd8f5');
    return outline(c, '#10141e');
  }

  function drawPortalArch() {
    const c = cv(52, 70), x = ctxOf(c);
    const st = '#3a3550', stL = '#5f587e', stD = '#211d33', rune = '#a48bff';
    // pillars
    R(x, 2, 20, 10, 50, st); R(x, 2, 20, 3, 50, stL); R(x, 9, 20, 3, 50, stD);
    R(x, 40, 20, 10, 50, st); R(x, 40, 20, 3, 50, stL); R(x, 47, 20, 3, 50, stD);
    // arch
    R(x, 2, 12, 48, 10, st); R(x, 2, 12, 48, 3, stL); R(x, 8, 6, 36, 8, st); R(x, 8, 6, 36, 2, stL);
    R(x, 0, 64, 14, 6, stD); R(x, 38, 64, 14, 6, stD);
    // runes
    const rs = [12, 20, 28, 36]; rs.forEach((rx, i) => R(x, rx + 3, 15, 3, 3, rune));
    R(x, 24, 7, 4, 4, '#d8c8ff'); R(x, 6, 30, 2, 4, rune); R(x, 44, 30, 2, 4, rune); R(x, 6, 44, 2, 4, rune); R(x, 44, 44, 2, 4, rune);
    return outline(c, '#0e0a18');
  }

  function drawCampfire() {
    const c = cv(36, 28), x = ctxOf(c);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ell(x, 18 + Math.cos(a) * 12, 21 + Math.sin(a) * 5, 3.5, 2.5, i % 2 ? '#6b6f84' : '#4a4d60'); }
    R(x, 6, 18, 24, 4, '#5a3a22'); R(x, 8, 15, 20, 4, '#7a5230'); R(x, 8, 15, 20, 1, '#9a6a40'); R(x, 12, 20, 14, 3, '#3a2414');
    return outline(c, '#1a0e08');
  }

  function drawLamp() {
    const c = cv(16, 44), x = ctxOf(c);
    R(x, 6, 16, 3, 26, '#3a3048'); R(x, 6, 16, 1, 26, '#5a4a70'); R(x, 5, 40, 5, 3, '#2a2238');
    R(x, 3, 6, 9, 10, '#4a3f60'); R(x, 3, 6, 9, 2, '#7a6a9a'); R(x, 4, 8, 7, 6, '#ffd97a'); R(x, 5, 9, 5, 3, '#fff3c4');
    R(x, 5, 3, 5, 3, '#4a3f60'); R(x, 6, 2, 3, 1, '#7a6a9a');
    return outline(c, '#150f20');
  }

  function drawBarrel() {
    const c = cv(22, 26), x = ctxOf(c);
    ell(x, 11, 15, 8, 9, '#6b4423'); ell(x, 11, 15, 6.5, 8, '#8a5a30'); ell(x, 8, 11, 2, 3, '#b07a48');
    R(x, 3, 10, 16, 2, '#3a3d52'); R(x, 3, 19, 16, 2, '#3a3d52'); ell(x, 11, 8, 6.5, 2.5, '#9a6a3c');
    return outline(c, '#1a1008');
  }

  function drawSign() {
    const c = cv(24, 28), x = ctxOf(c);
    R(x, 10, 12, 3, 14, '#5a3a22'); R(x, 4, 4, 16, 10, '#8a5a30'); R(x, 4, 4, 16, 2, '#b07a48'); R(x, 4, 12, 16, 2, '#5c3a1a');
    R(x, 7, 7, 10, 2, '#3a2414'); R(x, 7, 10, 7, 1, '#3a2414');
    return outline(c, '#1a1008');
  }

  function drawThrone() {
    const c = cv(62, 80), x = ctxOf(c);
    const st = '#241c34', stL = '#4a3a6e', gold = '#c9a54a', crimson = '#7a1626';
    R(x, 4, 60, 54, 16, st); R(x, 4, 60, 54, 3, stL);
    R(x, 10, 22, 42, 42, st); R(x, 10, 22, 5, 42, stL); R(x, 47, 22, 5, 42, '#150f22');
    // backrest points
    tri(x, 10, 22, 16, 4, 24, 22, st); tri(x, 24, 22, 31, 0, 38, 22, st); tri(x, 38, 22, 46, 4, 52, 22, st);
    R(x, 16, 30, 30, 22, crimson); R(x, 19, 33, 24, 16, shade(crimson, -0.12));
    circ(x, 31, 41, 6, gold); circ(x, 31, 41, 4, '#ff5a4a');
    R(x, 8, 56, 46, 5, gold); R(x, 10, 62, 8, 10, stL); R(x, 44, 62, 8, 10, stL);
    return outline(c, '#0c0816');
  }

  function drawTorch() {
    const c = cv(12, 24), x = ctxOf(c);
    R(x, 5, 8, 2, 12, '#4a3a2a'); R(x, 4, 8, 4, 2, '#6b6f84'); R(x, 2, 12, 8, 2, '#3a3d52');
    R(x, 4, 4, 4, 5, '#ff9a3d'); R(x, 5, 2, 2, 3, '#ffe08a');
    return outline(c, '#1a0e08');
  }

  function drawSeal(open) {
    const c = cv(104, 76), x = ctxOf(c);
    if (open) {
      // 열린 아치: 어두운 통로
      x.fillStyle = '#08060e'; x.fillRect(8, 6, 88, 70);
      R(x, 0, 0, 12, 76, '#2a2238'); R(x, 92, 0, 12, 76, '#2a2238'); R(x, 0, 0, 104, 10, '#2a2238');
      R(x, 0, 0, 12, 76, '#3d3050'); R(x, 4, 10, 2, 60, '#5a4878'); R(x, 96, 10, 2, 60, '#5a4878');
      R(x, 0, 0, 104, 3, '#5a4878');
      R(x, 12, 10, 80, 2, '#4a3a6e');
      return outline(c, '#0c0816');
    }
    const st = '#2a2238', stL = '#54447a', stD = '#150f24', gold = '#c9a54a';
    R(x, 6, 2, 92, 74, st);
    R(x, 6, 2, 92, 4, stL); R(x, 6, 72, 92, 4, stD);
    // door halves
    R(x, 14, 10, 36, 58, '#1c1630'); R(x, 54, 10, 36, 58, '#1c1630');
    R(x, 14, 10, 4, 58, stL); R(x, 50, 10, 2, 58, stD); R(x, 54, 10, 2, 58, stL); R(x, 86, 10, 4, 58, stD);
    for (let i = 0; i < 6; i++) { R(x, 20 + i * 10, 14, 2, 54, '#120e22'); }
    // chains
    R(x, 10, 34, 84, 5, '#6a6f84'); R(x, 10, 34, 84, 1, '#9aa0b8'); for (let i = 0; i < 14; i++) R(x, 12 + i * 6, 33, 3, 7, '#3a3d52');
    // 3 sockets
    [[28, 46, '#ffd05a'], [52, 46, '#7de0ff'], [76, 46, '#ff6a4a']].forEach(([sx, sy, col]) => {
      circ(x, sx, sy, 7, gold); circ(x, sx, sy, 5, '#1a1428'); circ(x, sx, sy, 3, col); circ(x, sx - 1, sy - 1, 1, '#ffffff');
    });
    // purple barrier sheen
    const g = x.createLinearGradient(0, 10, 0, 68); g.addColorStop(0, 'rgba(164,139,255,0.28)'); g.addColorStop(0.5, 'rgba(164,139,255,0.08)'); g.addColorStop(1, 'rgba(164,139,255,0.28)');
    x.fillStyle = g; x.fillRect(14, 10, 76, 58);
    return outline(c, '#0c0816');
  }

  function drawAltar() {
    const c = cv(36, 42), x = ctxOf(c);
    const st = '#2a2238', stL = '#54447a', gold = '#e8c15a';
    R(x, 4, 34, 28, 7, '#150f24'); R(x, 7, 30, 22, 5, st); R(x, 12, 16, 12, 15, st); R(x, 12, 16, 3, 15, stL);
    R(x, 5, 12, 26, 5, st); R(x, 5, 12, 26, 2, stL);
    R(x, 16, 18, 4, 4, gold); R(x, 17, 19, 2, 2, '#fff3c4');
    R(x, 6, 9, 3, 3, gold); R(x, 27, 9, 3, 3, gold);
    return outline(c, '#0c0816');
  }

  /* =====================================================================
   * 건물 (타일 32px 기준)
   * ===================================================================== */
  function drawBuilding(style, tw, th) {
    const W = tw * 32, H = th * 32 + 44, c = cv(W + 16, H + 8), x = ctxOf(c);
    const ox = 8, oy = 4;
    function rect(px, py, w, h, col) { R(x, ox + px, oy + py, w, h, col); }
    const roofH = 56 + 10;
    function windows(list) {
      list.forEach(([wx, wy, ww, wh]) => {
        rect(wx - 4, wy - 4, ww + 8, wh + 8, '#4a2f18');
        rect(wx, wy, ww, wh, '#ffd97a'); rect(wx, wy, ww, 3, '#fff0b0'); rect(wx + Math.floor(ww / 2) - 1, wy, 2, wh, '#4a2f18'); rect(wx, wy + Math.floor(wh / 2) - 1, ww, 2, '#4a2f18');
        rect(wx - 4, wy + wh + 4, ww + 8, 4, '#5c3a1a');
      });
    }
    if (style === 'elder') {
      const wallY = 56, wallH = H - wallY - 6;
      // roof (thatched)
      tri(x, ox + 4, oy + wallY + 6, ox + W / 2, oy + 2, ox + W - 4, oy + wallY + 6, '#b07a30');
      tri(x, ox + 4, oy + wallY + 6, ox + W / 2, oy + 2, ox + W - 4, oy + wallY + 6, '#c98f3e');
      rect(10, wallY + 2, W - 20, 8, '#8a5c22'); rect(10, wallY + 2, W - 20, 2, '#e0aa54');
      for (let i = 0; i < 9; i++) rect(22 + i * ((W - 44) / 8), 16 + (i % 3) * 6, 4, 26, 'rgba(90,60,20,0.30)');
      // chimney
      rect(W - 58, 10, 20, 34, '#6b6f84'); rect(W - 58, 10, 20, 4, '#9aa0b8'); rect(W - 58, 10, 5, 34, '#868ba4');
      // wall
      rect(0, wallY + 6, W, wallH, '#d8c7a0'); rect(0, wallY + 6, W, 6, '#b8a47c'); rect(0, H - 12, W, 6, '#9a8660');
      // timber frame
      [0, W / 2 - 20, W - 8].forEach(fx => rect(fx, wallY + 6, 8, wallH, '#6b4423'));
      rect(0, wallY + 6, W, 8, '#6b4423'); rect(0, H - 22, W, 6, '#6b4423');
      // door
      rect(W / 2 - 20, H - 62, 40, 56, '#4a2f18'); rect(W / 2 - 16, H - 58, 32, 52, '#7a4a24'); rect(W / 2 - 16, H - 58, 32, 4, '#9a6a3c');
      rect(W / 2 + 8, H - 34, 4, 4, '#e8c15a'); rect(W / 2 - 2, H - 58, 4, 52, '#5c3a1a');
      // windows
      windows([[W / 2 - 86, wallY + 28, 30, 24], [W / 2 + 56, wallY + 28, 30, 24]]);
      // flower boxes
      rect(W / 2 - 90, wallY + 56, 38, 6, '#5c3a1a'); rect(W / 2 + 52, wallY + 56, 38, 6, '#5c3a1a');
      for (let i = 0; i < 6; i++) { rect(W / 2 - 88 + i * 6, wallY + 52, 3, 4, i % 2 ? '#e88ab0' : '#f2d35a'); rect(W / 2 + 54 + i * 6, wallY + 52, 3, 4, i % 2 ? '#f2d35a' : '#e88ab0'); }
      // emblem sign above door
      rect(W / 2 - 14, H - 70, 28, 12, '#e8c15a'); rect(W / 2 - 10, H - 67, 20, 6, '#7a4a24');
      // ivy
      for (let i = 0; i < 9; i++) ell(x, ox + 6 + (i % 3) * 5, oy + wallY + 14 + i * 11, 5, 4, i % 2 ? '#4f8a44' : '#3f7538');
    } else if (style === 'forge') {
      const wallY = 54, wallH = H - wallY - 6;
      rect(0, wallY + 4, W, wallH, '#5a5664'); rect(0, wallY + 4, W, 8, '#7a7688');
      for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { if ((i + j) % 2 === 0) rect(6 + i * 23, wallY + 16 + j * 18, 18, 13, '#4c4858'); else rect(6 + i * 23, wallY + 16 + j * 18, 18, 13, '#67637a'); }
      // slate roof
      rect(0, wallY - 10, W, 18, '#3c3a4a'); rect(0, wallY - 10, W, 4, '#5a586e'); rect(0, wallY + 4, W, 4, '#262430');
      for (let i = 0; i < 10; i++) rect(6 + i * 19, wallY - 6, 2, 12, '#2e2c3a');
      // chimney
      rect(W - 46, 8, 26, 48, '#4c4858'); rect(W - 46, 8, 26, 5, '#7a7688'); rect(W - 46, 8, 6, 48, '#67637a'); rect(W - 50, 4, 34, 6, '#2e2c3a');
      // furnace opening
      rect(14, H - 66, 44, 60, '#1c1a22'); rect(18, H - 62, 36, 56, '#2a1a14');
      const g = x.createLinearGradient(0, oy + H - 56, 0, oy + H - 6); g.addColorStop(0, '#ffdf7a'); g.addColorStop(0.4, '#ff8a2a'); g.addColorStop(1, '#a32a10');
      x.fillStyle = g; x.fillRect(ox + 22, oy + H - 50, 28, 42);
      rect(22, H - 66, 28, 5, '#3a3d52');
      // door
      rect(W / 2 - 16, H - 62, 36, 56, '#2a1a14'); rect(W / 2 - 12, H - 58, 28, 52, '#6b4423'); rect(W / 2 - 12, H - 58, 28, 4, '#8a5a30'); rect(W / 2 + 8, H - 34, 4, 4, '#c9a54a');
      // anvil sign + hammer
      rect(W - 64, H - 68, 34, 26, '#3a2a1a'); rect(W - 60, H - 64, 26, 18, '#c9a54a'); rect(W - 54, H - 60, 14, 5, '#3a2a1a'); rect(W - 50, H - 55, 6, 7, '#3a2a1a');
      // weapon rack on right
      rect(W - 22, H - 46, 14, 40, '#6b4423'); rect(W - 20, H - 40, 3, 26, '#c9d1dd'); rect(W - 14, H - 42, 3, 28, '#c9d1dd'); rect(W - 22, H - 34, 14, 3, '#3a2a1a');
    } else if (style === 'healer') {
      const wallY = 54, wallH = H - wallY - 6;
      // mossy green roof
      tri(x, ox + 0, oy + wallY + 8, ox + W / 2, oy + 4, ox + W, oy + wallY + 8, '#3f7a4a');
      tri(x, ox + 12, oy + wallY + 4, ox + W / 2, oy + 10, ox + W - 12, oy + wallY + 4, '#58a064');
      rect(6, wallY + 2, W - 12, 8, '#2c5a36'); rect(6, wallY + 2, W - 12, 2, '#7bc487');
      for (let i = 0; i < 7; i++) ell(x, ox + 16 + i * ((W - 32) / 6), oy + 22 + (i % 2) * 8, 9, 4, i % 2 ? '#4f9a56' : '#357a40');
      // wall (white plaster)
      rect(0, wallY + 6, W, wallH, '#e6e0cf'); rect(0, wallY + 6, W, 6, '#bfb79f'); rect(0, H - 12, W, 6, '#a8a08a');
      [0, W / 2 - 18, W - 6].forEach(fx => rect(fx, wallY + 6, 6, wallH, '#7a5c3c'));
      // round window
      circ(x, ox + W / 2, oy + wallY + 34, 15, '#4a2f18'); circ(x, ox + W / 2, oy + wallY + 34, 11, '#bfe8ff'); circ(x, ox + W / 2 - 4, oy + wallY + 30, 4, '#ffffff');
      rect(W / 2 - 1, wallY + 24, 2, 20, '#4a2f18'); rect(W / 2 - 11, wallY + 33, 22, 2, '#4a2f18');
      // door
      rect(W / 2 - 15, H - 58, 30, 52, '#4a2f18'); rect(W / 2 - 11, H - 54, 22, 48, '#4f9a6a'); rect(W / 2 - 11, H - 54, 22, 4, '#7bc487'); rect(W / 2 + 5, H - 32, 3, 4, '#e8c15a');
      // leaf cross sign
      rect(W / 2 - 12, H - 68, 24, 10, '#e6e0cf'); rect(W / 2 - 2, H - 66, 4, 6, '#3f8a4a'); rect(W / 2 - 7, H - 64, 14, 3, '#3f8a4a');
      // herb bundles
      [[18, wallY + 16], [W - 22, wallY + 16], [18, wallY + 44], [W - 22, wallY + 44]].forEach(([hx, hy], i) => { rect(hx - 2, hy, 4, 12, '#b98b4a'); ell(x, ox + hx, oy + hy + 16, 6, 5, i % 2 ? '#6fb056' : '#4f9a56'); rect(hx - 3, hy - 2, 6, 3, '#7a5c3c'); });
    } else if (style === 'inn') {
      const wallY = 58, wallH = H - wallY - 6;
      // roof
      tri(x, ox + 2, oy + wallY + 8, ox + W / 2, oy + 2, ox + W - 2, oy + wallY + 8, '#9a4a2c');
      tri(x, ox + 16, oy + wallY + 4, ox + W / 2, oy + 10, ox + W - 16, oy + wallY + 4, '#b85c38');
      rect(6, wallY + 2, W - 12, 8, '#6b2f1c');
      for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) rect(14 + i * 18 + (r % 2) * 9, 12 + r * 14, 2, 10, 'rgba(60,25,15,0.4)');
      // chimney
      rect(W - 52, 6, 22, 40, '#6b6f84'); rect(W - 52, 6, 22, 4, '#9aa0b8');
      // wall upper (timber & plaster) + lower stone
      rect(0, wallY + 6, W, wallH, '#d8c7a0');
      rect(0, wallY + 6, W, 6, '#6b4423');
      [0, W / 3 - 4, 2 * W / 3 - 4, W - 8].forEach(fx => rect(fx, wallY + 6, 8, wallH, '#6b4423'));
      rect(0, wallY + Math.floor(wallH / 2), W, 6, '#6b4423');
      for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) rect(8 + i * 24 + (j % 2) * 10, wallY + Math.floor(wallH / 2) + 10 + j * 13, 18, 9, (i + j) % 2 ? '#8f8a96' : '#77727e');
      // windows (2 rows)
      windows([[W / 3 - 26, wallY + 20, 26, 20], [2 * W / 3 - 16, wallY + 20, 26, 20]]);
      // door
      rect(W / 2 - 18, H - 58, 36, 52, '#4a2f18'); rect(W / 2 - 14, H - 54, 28, 48, '#7a4a24'); rect(W / 2 - 14, H - 54, 28, 4, '#9a6a3c'); rect(W / 2 + 8, H - 32, 4, 4, '#e8c15a'); rect(W / 2 - 2, H - 54, 4, 48, '#5c3a1a');
      // hanging sign (mug)
      rect(W / 2 + 26, H - 60, 4, 14, '#3a2a1a'); rect(W / 2 + 18, H - 50, 22, 16, '#3a2a1a'); rect(W / 2 + 20, H - 48, 18, 12, '#e8c15a'); rect(W / 2 + 24, H - 45, 8, 7, '#7a4a24'); rect(W / 2 + 32, H - 44, 3, 5, '#7a4a24');
      // lanterns
      rect(W / 2 - 44, H - 58, 6, 8, '#ffd97a'); rect(W / 2 + 38, H - 58, 6, 8, '#ffd97a');
    }
    return outline(c, '#140d1c', 2);
  }

  /* =====================================================================
   * 타일 (32x32) — 지역별
   * ===================================================================== */
  function speckle(x, base, cols, n, seed) {
    const r = rng(seed);
    R(x, 0, 0, 32, 32, base);
    for (let i = 0; i < n; i++) {
      const px = Math.floor(r() * 30), py = Math.floor(r() * 30);
      R(x, px, py, 1 + Math.floor(r() * 2), 1 + Math.floor(r() * 2), cols[Math.floor(r() * cols.length)]);
    }
  }

  function tileVillage(ch, v, frame) {
    const c = cv(32, 32), x = ctxOf(c);
    const seed = 100 + v * 17;
    if (ch === '.') { speckle(x, '#4e8c3a', ['#438032', '#5c9e44', '#3d7630', '#69ab4d'], 26, seed); for (let i = 0; i < 4; i++) R(x, 4 + ((i * 9 + v * 5) % 24), 6 + ((i * 13 + v * 3) % 22), 1, 3, '#7dba5a'); }
    else if (ch === ',') { speckle(x, '#4e8c3a', ['#438032', '#5c9e44'], 22, seed); R(x, 8, 10, 2, 2, '#e88ab0'); R(x, 10, 9, 1, 1, '#f8c0d8'); R(x, 20, 20, 2, 2, '#f2d35a'); R(x, 6, 24, 2, 2, '#f4f0e0'); }
    else if (ch === '=') {
      R(x, 0, 0, 32, 32, '#6f5d42');
      for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) {
        const px = gx * 16 + 1, py = gy * 16 + 1;
        const m = (gx + gy + v) % 3;
        const col = m === 0 ? '#a58e64' : m === 1 ? '#b09868' : '#9c865c';
        R(x, px, py, 14, 14, col);
        R(x, px, py, 14, 1, '#cbb487'); R(x, px, py, 1, 14, '#c2aa7c');
        R(x, px, py + 13, 14, 1, '#766446'); R(x, px + 13, py, 1, 14, '#7d6a4a');
        if (((gx * 7 + gy * 3 + v) % 4) === 0) { R(x, px + 3, py + 5, 4, 1, '#857049'); R(x, px + 6, py + 9, 3, 1, '#857049'); }
      }
    }
    else if (ch === '#') {
      R(x, 0, 0, 32, 32, '#15301f');
      const blobs = [[8, 8, 11], [24, 10, 11], [16, 22, 12], [3, 24, 9], [29, 25, 9]];
      blobs.forEach(([bx, by, br], i) => { ell(x, bx, by, br, br * 0.9, i % 2 ? '#1c4127' : '#234d2e'); });
      ell(x, 9, 9, 6, 4.5, '#2f5f3a'); ell(x, 22, 21, 6, 4.5, '#2f5f3a'); ell(x, 3, 22, 4, 3, '#356a41');
    }
    else if (ch === 'g') { speckle(x, '#4e8c3a', ['#438032', '#5c9e44'], 20, seed); ell(x, 16, 20, 11, 9, '#2a5c35'); ell(x, 13, 16, 7, 6, '#3a7a45'); ell(x, 20, 15, 6, 5, '#48914f'); ell(x, 11, 13, 3, 2.4, '#69b46a'); R(x, 12, 22, 2, 2, '#c23a4a'); R(x, 21, 20, 2, 2, '#c23a4a'); }
    else if (ch === 'f') { speckle(x, '#4e8c3a', ['#438032', '#5c9e44'], 22, seed); const cols = ['#e88ab0', '#f2d35a', '#f6f2e6', '#c88ae8']; for (let i = 0; i < 4; i++) { const px = 5 + ((i * 8 + v * 3) % 22), py = 6 + ((i * 11 + v * 5) % 20); R(x, px, py + 2, 1, 3, '#3a7a30'); R(x, px - 1, py, 3, 2, cols[(i + v) % 4]); R(x, px, py, 1, 1, '#fff6c0'); } }
    else if (ch === 'W') {
      const t = frame || 0;
      R(x, 0, 0, 32, 32, '#2a6fa8'); R(x, 0, 0, 32, 6, '#3a84bc');
      for (let i = 0; i < 4; i++) { const wy = 6 + i * 7 + ((t + i) % 2); R(x, 2 + ((i * 7 + t * 3) % 10), wy, 10, 2, '#5aa6d8'); R(x, 18 + ((t * 5 + i * 3) % 8), wy + 3, 8, 1, '#7fc2ea'); }
      R(x, 0, 28, 32, 4, '#1f5686');
    }
    else if (ch === 'B') {
      R(x, 0, 0, 32, 32, '#8a5a30'); for (let i = 0; i < 4; i++) { R(x, 0, i * 8, 32, 7, i % 2 ? '#96663a' : '#845428'); R(x, 0, i * 8, 32, 1, '#b07a48'); R(x, 0, i * 8 + 7, 32, 1, '#5c3a1a'); } R(x, 0, 0, 3, 32, '#5c3a1a'); R(x, 29, 0, 3, 32, '#5c3a1a'); R(x, 14, 4, 2, 2, '#c9a54a'); R(x, 14, 20, 2, 2, '#c9a54a');
    }
    else { speckle(x, '#4e8c3a', ['#438032'], 20, seed); }
    return c;
  }

  function tileForest(ch, v, frame) {
    const c = cv(32, 32), x = ctxOf(c);
    const seed = 300 + v * 13;
    if (ch === '.') { speckle(x, '#2c5733', ['#234729', '#3a6e3f', '#254e2d', '#4a8048'], 24, seed); for (let i = 0; i < 3; i++) { const px = 4 + ((i * 11 + v * 7) % 24), py = 5 + ((i * 13 + v * 5) % 22); R(x, px, py, 4, 2, '#5c8a3a'); R(x, px + 1, py - 2, 2, 2, '#6b9a42'); } }
    else if (ch === ',') { speckle(x, '#2c5733', ['#234729', '#3a6e3f'], 20, seed); ell(x, 10, 12, 3, 2, '#4a5a52'); ell(x, 22, 22, 4, 2.5, '#3f4f48'); R(x, 21, 21, 2, 1, '#6b7a70'); R(x, 14, 24, 3, 2, '#6b5a2a'); }
    else if (ch === '=') { speckle(x, '#6e6b45', ['#625f3c', '#7a7750'], 22, seed); for (let i = 0; i < 4; i++) { const px = 3 + ((i * 9 + v * 5) % 22), py = 4 + ((i * 15 + v * 7) % 22); ell(x, px + 2, py + 1.5, 3, 2, '#55522f'); ell(x, px + 1.5, py + 1, 2.2, 1.3, '#8a8760'); } R(x, 6, 8, 2, 2, '#c9863a'); R(x, 22, 18, 2, 1, '#b8762a'); }
    else if (ch === '#') { R(x, 0, 0, 32, 32, '#0c1d14'); const blobs = [[8, 8, 11], [24, 10, 11], [16, 22, 12], [3, 24, 9], [29, 25, 9]]; blobs.forEach(([bx, by, br], i) => { ell(x, bx, by, br, br * 0.9, i % 2 ? '#122e1e' : '#173a26'); }); ell(x, 9, 9, 6, 4.5, '#1f4a31'); ell(x, 22, 21, 6, 4.5, '#1f4a31'); }
    else if (ch === 's') {
      R(x, 0, 0, 32, 32, '#58685a'); R(x, 0, 0, 32, 2, '#6d7e6b'); R(x, 0, 0, 2, 32, '#6d7e6b'); R(x, 0, 30, 32, 2, '#3a463c'); R(x, 30, 0, 2, 32, '#3a463c');
      for (let i = 0; i < 5; i++) { const px = 4 + ((i * 9 + v * 7) % 20), py = 5 + ((i * 11 + v * 3) % 20); ell(x, px, py, 3.2, 2.4, '#4a7a44'); ell(x, px - 1, py - 1, 1.6, 1, '#69a05c'); }
      R(x, 8 + (v * 5) % 12, 9, 5, 1, '#44504a'); R(x, 14, 22 + (v % 3) * 2, 4, 1, '#44504a');
    }
    else if (ch === 'g') { speckle(x, '#2c5733', ['#234729', '#3a6e3f'], 20, seed); for (let i = 0; i < 5; i++) { R(x, 12 + (i - 2) * 3, 16, 2, 10, '#3f8a4a'); ell(x, 13 + (i - 2) * 4, 12 + (i % 2) * 2, 3, 2, '#57a85c'); } }
    else if (ch === 'f') { speckle(x, '#2c5733', ['#234729', '#3a6e3f'], 20, seed); R(x, 10, 12, 2, 6, '#c8f5e8'); ell(x, 11, 11, 5, 3, '#4fc8b0'); ell(x, 11, 10, 2.5, 1.5, '#bff5ea'); R(x, 22, 20, 2, 5, '#c8f5e8'); ell(x, 23, 19, 4, 2.5, '#4fc8b0'); ell(x, 23, 18, 2, 1.2, '#e8fffa'); R(x, 4, 22, 2, 2, '#8ff0e0'); R(x, 27, 8, 2, 2, '#8ff0e0'); }
    else if (ch === 'W') {
      const t = frame || 0;
      R(x, 0, 0, 32, 32, '#1c476e'); R(x, 0, 0, 32, 5, '#2a5c88');
      for (let i = 0; i < 4; i++) { const wy = 6 + i * 7 + ((t + i) % 2); R(x, 2 + ((i * 9 + t * 4) % 12), wy, 10, 2, '#4a8cc0'); R(x, 18 + ((t * 3 + i * 5) % 8), wy + 3, 7, 1, '#6fb0e0'); }
      R(x, 0, 28, 32, 4, '#153a5c');
    }
    else if (ch === 'B') { R(x, 0, 0, 32, 32, '#734a26'); for (let i = 0; i < 4; i++) { R(x, 0, i * 8, 32, 7, i % 2 ? '#805430' : '#6b4422'); R(x, 0, i * 8, 32, 1, '#96663a'); R(x, 0, i * 8 + 7, 32, 1, '#4a3016'); } R(x, 0, 0, 3, 32, '#4a3016'); R(x, 29, 0, 3, 32, '#4a3016'); ell(x, 8, 12, 4, 2, '#4f8a44'); ell(x, 24, 26, 5, 2, '#4f8a44'); }
    else { speckle(x, '#2c5733', ['#234729'], 20, seed); }
    return c;
  }

  function tileCatacombs(ch, v, frame) {
    const c = cv(32, 32), x = ctxOf(c);
    const seed = 500 + v * 19;
    if (ch === 's' || ch === 'x' || ch === ',' || ch === 'f') {
      speckle(x, '#343a4c', ['#2f3546', '#3a4156', '#2c3242'], 20, seed);
      R(x, 0, 0, 32, 2, '#454d63'); R(x, 0, 0, 2, 32, '#40475c'); R(x, 0, 30, 32, 2, '#1d212e'); R(x, 30, 0, 2, 32, '#1d212e');
      R(x, 15, 2, 1, 28, '#232838'); R(x, 2, 15, 28, 1, '#232838');
      const r = rng(seed + 7);
      for (let i = 0; i < 3; i++) { const px = 3 + Math.floor(r() * 24), py = 3 + Math.floor(r() * 24); R(x, px, py, 3, 1, '#2a2f40'); }
      if (ch === 'x') { R(x, 6, 8, 1, 8, '#151824'); R(x, 7, 16, 5, 1, '#151824'); R(x, 12, 17, 1, 5, '#151824'); R(x, 20, 10, 4, 1, '#151824'); R(x, 16, 24, 3, 2, '#d8d2c0'); R(x, 24, 6, 2, 2, '#d8d2c0'); }
      if (ch === ',') { ell(x, 8, 12, 3, 2, '#4c5468'); ell(x, 22, 22, 4, 2.5, '#4c5468'); R(x, 21, 21, 2, 1, '#6b7490'); R(x, 12, 22, 2, 2, '#5c6478'); }
      if (ch === 'f') { R(x, 15, 14, 2, 5, '#c8f5ff'); ell(x, 16, 13, 5, 3, '#3fa8d8'); ell(x, 16, 12, 2.5, 1.4, '#bff0ff'); R(x, 4, 24, 2, 2, '#7de0ff'); R(x, 26, 8, 2, 2, '#7de0ff'); ell(x, 16, 20, 6, 2.5, 'rgba(125,224,255,0.15)'); }
      // subtle moss
      if (v % 3 === 0) { ell(x, 26, 6, 3, 1.5, '#3f5a4a'); ell(x, 6, 26, 2.5, 1.2, '#3f5a4a'); }
    }
    else if (ch === '#') {
      R(x, 0, 0, 32, 32, '#232838');
      for (let r = 0; r < 4; r++) {
        for (let b = 0; b < 2; b++) {
          const bx = (r % 2 ? -8 : 0) + b * 16, by = r * 8;
          R(x, bx + 1, by + 1, 14, 6, (r + b + v) % 2 ? '#2b3144' : '#262c3e');
          R(x, bx + 1, by + 1, 14, 1, '#3a4258');
        }
        R(x, 0, r * 8, 32, 1, '#12151f');
      }
      R(x, 0, 31, 32, 1, '#12151f');
      if (v % 4 === 0) { R(x, 6, 10, 1, 6, '#3a5a52'); ell(x, 8, 12, 3, 2, '#3f6a52'); }
    }
    else { R(x, 0, 0, 32, 32, '#1a1e2a'); }
    return c;
  }

  function tileCitadel(ch, v, frame) {
    const c = cv(32, 32), x = ctxOf(c);
    const seed = 700 + v * 23;
    if (ch === 's' || ch === ',' || ch === 'f') {
      speckle(x, '#292231', ['#251e2c', '#2e2637', '#241d2b'], 18, seed);
      R(x, 0, 0, 32, 2, '#3a3046'); R(x, 0, 0, 2, 32, '#352b40'); R(x, 0, 30, 32, 2, '#17121d'); R(x, 30, 0, 2, 32, '#17121d');
      R(x, 15, 2, 1, 28, '#1c1623'); R(x, 2, 15, 28, 1, '#1c1623');
      R(x, 4 + (v * 7) % 10, 5 + (v * 3) % 6, 6, 1, '#42364f');
      if (ch === ',') { R(x, 8, 12, 6, 1, '#7a3524'); R(x, 13, 13, 1, 5, '#7a3524'); ell(x, 13, 18, 2, 1.2, 'rgba(255,130,50,0.30)'); }
      if (ch === 'f') { R(x, 14, 10, 4, 12, '#5a1c22'); ell(x, 16, 10, 3.5, 4, '#ff5a3d'); ell(x, 16, 9, 1.6, 2, '#ffd07a'); ell(x, 16, 20, 5, 2, 'rgba(255,90,50,0.25)'); }
    }
    else if (ch === '#') {
      R(x, 0, 0, 32, 32, '#181320');
      for (let r = 0; r < 4; r++) {
        for (let b = 0; b < 2; b++) {
          const bx = (r % 2 ? -8 : 0) + b * 16, by = r * 8;
          R(x, bx + 1, by + 1, 14, 6, (r + b + v) % 2 ? '#21192c' : '#1d1627');
          R(x, bx + 1, by + 1, 14, 1, '#33264a');
        }
        R(x, 0, r * 8, 32, 1, '#0b0812');
      }
      R(x, 0, 31, 32, 1, '#0b0812');
      if (v % 3 === 0) { R(x, 5 + (v * 5) % 20, 9, 1, 7, '#5a2030'); R(x, 14, 20 + (v * 3) % 6, 8, 1, '#5a2030'); }
    }
    else if (ch === 'L') {
      const t = frame || 0;
      R(x, 0, 0, 32, 32, '#3a0f0a');
      ell(x, 16, 16, 18, 18, '#a3260c');
      // crust plates
      for (let i = 0; i < 4; i++) { const px = 2 + ((i * 9 + v * 5) % 20), py = 2 + ((i * 13 + v * 3) % 20); ell(x, px + 2, py + 2, 4, 3, '#4a150c'); }
      // glowing cracks (animated)
      for (let i = 0; i < 4; i++) { const px = 3 + ((i * 8 + t * 3) % 20), py = 4 + ((i * 11 + t * 2) % 18); ell(x, px + 3, py + 3, 5, 3.5, '#ff7a1f'); ell(x, px + 3, py + 3, 2.6, 1.8, '#ffd25a'); }
      if (t === 1) { ell(x, 22, 8, 2, 2, '#fff3b0'); ell(x, 8, 24, 2, 1.5, '#fff3b0'); }
    }
    else { R(x, 0, 0, 32, 32, '#12101a'); }
    return c;
  }

  /* ---------- 소품(나무·바위·기둥) ---------- */
  function propTree(theme, v) {
    const forest = theme === 'forest';
    const W = 48, H = 66;
    const c = cv(W, H), x = ctxOf(c);
    const cx = W / 2;
    const trunk = forest ? '#3f2f22' : '#5a3d22', trunkD = forest ? '#241a12' : '#3a2614', trunkL = forest ? '#5a4530' : '#7a5632';
    // shadow
    ell(x, cx, H - 5, 14, 4, 'rgba(0,0,0,0.28)');
    // trunk
    R(x, cx - 5, 38, 10, 24, trunk); R(x, cx - 5, 38, 2, 24, trunkL); R(x, cx + 3, 38, 2, 24, trunkD);
    R(x, cx - 8, 58, 16, 4, trunkD);
    if (!forest) { R(x, cx - 12, 34, 24, 10, trunk); R(x, cx - 12, 34, 24, 2, trunkL); R(x, cx - 10, 42, 20, 2, trunkD); }
    else {
      // twisted vines
      R(x, cx - 9, 44, 2, 12, trunkD); R(x, cx + 7, 40, 2, 14, trunkD); ell(x, cx - 10, 50, 4, 3, '#3f7a4a');
    }
    // canopy clusters
    const palette = forest ? ['#173d2a', '#235638', '#2f6f46', '#3f8a55', '#5aa868'] : ['#2a5a2c', '#3a7a38', '#4f9646', '#68b058', '#8cc86a'];
    const blobs = [[-10, 30, 12], [10, 30, 12], [0, 24, 14], [-8, 18, 11], [8, 16, 11], [0, 10, 12], [-14, 38, 8], [14, 38, 8]];
    const off = (v % 2) * 2 - 1;
    blobs.forEach(([bx, by, br], i) => ell(x, cx + bx + off, by, br, br * 0.88, palette[Math.min(2, Math.floor(i / 3))]));
    ell(x, cx - 6 + off, 12, 9, 7, palette[3]); ell(x, cx + 8 + off, 24, 8, 6, palette[3]); ell(x, cx - 10 + off, 28, 6, 5, palette[4]); ell(x, cx + 2 + off, 8, 5, 4, palette[4]);
    if (forest) { R(x, cx - 12 + off, 40, 2, 8, '#3f7a4a'); R(x, cx + 10 + off, 42, 2, 7, '#3f7a4a'); }
    return outline(c, '#0c1810');
  }

  function propRock(theme, v) {
    const c = cv(30, 26), x = ctxOf(c);
    const base = theme === 'village' ? '#7a7a86' : theme === 'forest' ? '#4f5a58' : theme === 'catacombs' ? '#4a4f64' : '#3a3046';
    ell(x, 15, 22, 11, 3.5, 'rgba(0,0,0,0.28)');
    ell(x, 15, 15, 11, 8, shade(base, -0.25)); ell(x, 14, 13, 10, 7, base); ell(x, 11, 10, 5, 3.5, shade(base, 0.22));
    R(x, 8, 18, 6, 2, shade(base, -0.3)); R(x, 18, 16, 5, 2, shade(base, -0.3));
    if (theme === 'forest') { ell(x, 10, 9, 4, 2, '#4f8a44'); ell(x, 21, 17, 3, 1.5, '#4f8a44'); }
    if (theme === 'catacombs') { R(x, 13, 12, 2, 4, '#7de0ff'); }
    if (theme === 'citadel') { R(x, 12, 10, 2, 5, '#ff6a3d'); R(x, 18, 15, 4, 1, '#ff6a3d'); }
    return outline(c, '#120e1a');
  }

  function propPillar(theme, v) {
    const c = cv(34, 62), x = ctxOf(c);
    const st = theme === 'catacombs' ? '#5a5f74' : '#2e2540', stL = theme === 'catacombs' ? '#868ba4' : '#5a4a78', stD = theme === 'catacombs' ? '#33364a' : '#150f22';
    ell(x, 17, 57, 14, 4, 'rgba(0,0,0,0.3)');
    R(x, 3, 52, 28, 7, stD); R(x, 5, 49, 24, 4, st); R(x, 5, 49, 24, 1, stL);
    R(x, 8, 12, 18, 38, st); R(x, 8, 12, 4, 38, stL); R(x, 22, 12, 4, 38, stD);
    for (let i = 0; i < 3; i++) R(x, 14, 18 + i * 10, 6, 4, stD);
    R(x, 4, 8, 26, 5, st); R(x, 4, 8, 26, 2, stL); R(x, 6, 5, 22, 4, st); R(x, 6, 5, 22, 1, stL);
    if (theme === 'citadel') { R(x, 16, 14, 2, 8, '#ff5a3d'); R(x, 15, 32, 4, 4, '#ff5a3d'); R(x, 16, 33, 2, 2, '#ffd07a'); }
    else { R(x, 15, 30, 2, 6, '#7de0ff'); R(x, 19, 22, 2, 2, '#7de0ff'); }
    if (theme === 'catacombs') { ell(x, 12, 46, 5, 2.5, '#3f6a52'); }
    return outline(c, '#0c0a16');
  }

  function propTombstone(theme) {
    const c = cv(26, 32), x = ctxOf(c);
    ell(x, 13, 28, 10, 3, 'rgba(0,0,0,0.3)');
    R(x, 5, 10, 16, 18, '#5a5f74'); ell(x, 13, 10, 8, 6, '#6b7088'); R(x, 5, 10, 3, 18, '#868ba4'); R(x, 18, 10, 3, 18, '#3a3d52');
    R(x, 11, 8, 4, 12, '#3a3d52'); R(x, 8, 11, 10, 4, '#3a3d52');
    R(x, 3, 26, 20, 3, '#3a3d52');
    return outline(c, '#12101c');
  }

  /* =====================================================================
   * 아이콘 (스킬 / 아이템 / 클래스 문장)
   * ===================================================================== */
  function icoBg(x, c1, c2, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, c1); g.addColorStop(1, c2);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,0.12)'; x.lineWidth = 1; x.strokeRect(1.5, 1.5, w - 3, h - 3);
  }
  const SKILL_ICONS = {
    smite(x) { icoBg(x, '#5a3a12', '#2a1a08', 48, 48); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; tri(x, 24, 24, 24 + Math.cos(a - 0.18) * 20, 24 + Math.sin(a - 0.18) * 20, 24 + Math.cos(a + 0.18) * 20, 24 + Math.sin(a + 0.18) * 20, i % 2 ? '#ffe08a' : '#ffc23e'); } circ(x, 24, 24, 9, '#fff3c4'); circ(x, 24, 24, 5, '#ffd05a'); R(x, 22, 10, 4, 28, '#fffbf0'); R(x, 14, 20, 20, 4, '#fffbf0'); },
    oath(x) { icoBg(x, '#3a2e12', '#141008', 48, 48); x.fillStyle = '#e8c15a'; x.beginPath(); x.moveTo(24, 6); x.lineTo(40, 12); x.lineTo(38, 30); x.lineTo(24, 42); x.lineTo(10, 30); x.lineTo(8, 12); x.closePath(); x.fill(); x.fillStyle = '#3457a8'; x.beginPath(); x.moveTo(24, 10); x.lineTo(36, 15); x.lineTo(34, 29); x.lineTo(24, 38); x.lineTo(14, 29); x.lineTo(12, 15); x.closePath(); x.fill(); R(x, 22, 14, 4, 18, '#fff3c4'); R(x, 15, 20, 18, 4, '#fff3c4'); },
    volley(x) { icoBg(x, '#14361f', '#08180e', 48, 48); [[-8, 0], [0, -3], [8, 0]].forEach(([dx, dy], i) => { R(x, 8 + i * 3 + dx, 34 - i * 3, 3, 22, '#c9d1dd'); tri(x, 8 + i * 3 + dx, 34 - i * 3, 9.5 + i * 3 + dx, 28 - i * 3, 11 + i * 3 + dx, 34 - i * 3, '#e8f0fa'); R(x, 8 + i * 3 + dx, 46 - i * 3 + dy, 5, 2, '#6fd18a'); }); circ(x, 36, 12, 4, '#6fd18a'); },
    snare(x) { icoBg(x, '#2a2412', '#100e08', 48, 48); for (let i = 0; i < 3; i++) { x.strokeStyle = i % 2 ? '#c98f3e' : '#8a5c22'; x.lineWidth = 3; x.beginPath(); x.ellipse(24, 30, 16 - i * 4, 8 - i * 2, 0, 0, Math.PI * 2); x.stroke(); } R(x, 22, 8, 4, 14, '#c9d1dd'); R(x, 18, 10, 12, 3, '#c9a54a'); R(x, 20, 22, 8, 4, '#6fd18a'); },
    storm(x) { icoBg(x, '#1c1440', '#0a0820', 48, 48); x.fillStyle = '#ffe45a'; x.beginPath(); x.moveTo(28, 4); x.lineTo(12, 26); x.lineTo(22, 26); x.lineTo(18, 44); x.lineTo(38, 20); x.lineTo(27, 20); x.closePath(); x.fill(); x.fillStyle = '#fffbe0'; x.beginPath(); x.moveTo(27, 6); x.lineTo(18, 22); x.lineTo(24, 22); x.lineTo(22, 34); x.closePath(); x.fill(); R(x, 6, 8, 2, 2, '#a48bff'); R(x, 40, 38, 2, 2, '#a48bff'); R(x, 40, 10, 2, 2, '#e0d4ff'); },
    nova(x) { icoBg(x, '#10304a', '#081624', 48, 48); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 6; x.strokeStyle = '#8fe4ff'; x.lineWidth = 3; x.beginPath(); x.moveTo(24 - Math.cos(a) * 17, 24 - Math.sin(a) * 17); x.lineTo(24 + Math.cos(a) * 17, 24 + Math.sin(a) * 17); x.stroke(); } circ(x, 24, 24, 6, '#d8f6ff'); circ(x, 24, 24, 3, '#ffffff'); x.strokeStyle = '#4fb8e8'; x.beginPath(); x.arc(24, 24, 18, 0, Math.PI * 2); x.stroke(); }
  };

  function drawItemIcon(id) {
    const c = cv(40, 40), x = ctxOf(c);
    const it = RPG.ITEMS[id];
    icoBg(x, '#2a2238', '#14101e', 40, 40);
    const slot = it.slot;
    const cls = it.cls;
    if (slot === 'weapon') {
      if (cls === 'paladin') { R(x, 28, 5, 5, 24, '#dfe6f0'); R(x, 28, 5, 2, 24, '#ffffff'); R(x, 31, 5, 2, 24, '#9aa6ba'); R(x, 22, 28, 14, 4, it.tier === 3 ? '#ffd05a' : '#e8c15a'); R(x, 27, 32, 6, 6, '#5a3a22'); if (it.tier === 3) { circ(x, 30, 8, 4, 'rgba(255,200,90,0.6)'); circ(x, 30, 8, 2, '#fff3c4'); } }
      else if (cls === 'ranger') { x.strokeStyle = it.tier === 3 ? '#8fe4ff' : '#c98f3e'; x.lineWidth = 4; x.beginPath(); x.arc(18, 20, 14, -1.15, 1.15); x.stroke(); x.strokeStyle = '#e8e2d0'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(18 + Math.cos(-1.15) * 14, 20 + Math.sin(-1.15) * 14); x.lineTo(18 + Math.cos(1.15) * 14, 20 + Math.sin(1.15) * 14); x.stroke(); R(x, 6, 19, 24, 3, '#8a5a2c'); tri(x, 34, 20, 26, 16, 26, 24, '#dfe6f0'); }
      else { R(x, 26, 6, 4, 30, '#6b4a2c'); R(x, 26, 6, 1, 30, '#8a6238'); circ(x, 28, 8, 6, it.tier === 3 ? '#e0c8ff' : '#a48bff'); circ(x, 28, 7, 2.5, '#ffffff'); R(x, 22, 20, 12, 3, '#e6c86a'); }
    } else if (slot === 'armor') {
      const col = ['#8a7a5a', '#9a6a3a', '#7a8296', '#c2d0e8'][Math.min(3, it.tier - 1)];
      x.fillStyle = col; x.beginPath(); x.moveTo(12, 8); x.lineTo(28, 8); x.lineTo(34, 14); x.lineTo(30, 18); x.lineTo(28, 16); x.lineTo(28, 34); x.lineTo(12, 34); x.lineTo(12, 16); x.lineTo(10, 18); x.lineTo(6, 14); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(13, 9, 5, 24); R(x, 12, 22, 16, 3, '#e8c15a');
      x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(20, 9); x.lineTo(20, 34); x.stroke();
    } else if (slot === 'relic') {
      const col = { rel_1: '#ff9a3d', rel_2: '#8fe4c8', rel_3: '#6fd18a', rel_4: '#a48bff' }[id] || '#e8c15a';
      circ(x, 20, 20, 13, 'rgba(255,255,255,0.08)');
      if (id === 'rel_2') { tri(x, 20, 5, 32, 30, 20, 24, col); tri(x, 20, 5, 8, 30, 20, 24, shade(col, -0.15)); R(x, 19, 20, 2, 16, '#e8e2d0'); }
      else if (id === 'rel_4') { ell(x, 20, 20, 13, 8, '#e8e2d0'); circ(x, 20, 20, 6, col); circ(x, 20, 20, 3, '#ffffff'); circ(x, 20, 20, 2, '#221a33'); }
      else if (id === 'rel_3') { tri(x, 20, 4, 32, 16, 20, 36, col); tri(x, 20, 4, 8, 16, 20, 36, shade(col, -0.2)); R(x, 13, 14, 14, 3, 'rgba(255,255,255,0.45)'); }
      else { x.strokeStyle = '#e8c15a'; x.lineWidth = 2; x.beginPath(); x.arc(20, 12, 9, Math.PI * 0.15, Math.PI * 0.85); x.stroke(); circ(x, 20, 25, 8, '#c9a54a'); circ(x, 20, 25, 5.5, col); circ(x, 18, 23, 2, '#fff3c4'); }
    } else if (slot === 'potion') {
      const col = id === 'pot_hp' ? '#e04a4a' : '#4a8ae0';
      R(x, 16, 6, 8, 5, '#c9a54a'); R(x, 15, 10, 10, 3, '#8a6a2a');
      ell(x, 20, 25, 10, 11, 'rgba(200,230,255,0.35)'); ell(x, 20, 27, 7.5, 8, col); ell(x, 17, 22, 3, 4, 'rgba(255,255,255,0.5)'); R(x, 18, 13, 4, 6, 'rgba(220,235,255,0.5)');
    }
    return outline(c, '#0c0814');
  }

  function drawClassEmblem(cls) {
    const c = cv(120, 132), x = ctxOf(c);
    const C = RPG.CLASSES[cls];
    // background plaque
    const g = x.createLinearGradient(0, 0, 120, 132); g.addColorStop(0, C.colors.dark); g.addColorStop(1, '#120e1c');
    x.fillStyle = g; x.fillRect(0, 0, 120, 132);
    // radial glow
    const rg = x.createRadialGradient(60, 64, 4, 60, 64, 62); rg.addColorStop(0, C.colors.main + '88'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(0, 0, 120, 132);
    // decorative ring
    x.strokeStyle = 'rgba(232,193,90,0.45)'; x.lineWidth = 2; x.beginPath(); x.arc(60, 62, 48, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(232,193,90,0.2)'; x.lineWidth = 1; x.beginPath(); x.arc(60, 62, 54, 0, Math.PI * 2); x.stroke();
    // sprite scaled up
    const spr = S.char[cls].down[0];
    x.imageSmoothingEnabled = false;
    x.drawImage(spr, Math.round(60 - spr.width * 2.2), Math.round(128 - spr.height * 2.2), spr.width * 4.4, spr.height * 4.4);
    // floor line
    ell(x, 60, 122, 40, 6, 'rgba(0,0,0,0.4)');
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
  S.tileVariants = function (ch) { return (ch === 's' || ch === '.') ? 4 : (ch === '=' ? 3 : 2); };
  S.isAnimatedTile = function (ch) { return ch === 'W' || ch === 'L'; };

  S.prop = function (theme, ch, v) {
    const key = theme + '|prop|' + ch + '|' + v;
    if (S.tileCache[key]) return S.tileCache[key];
    let c, ay;
    if (ch === 'T') { c = propTree(theme, v); ay = c.height - 2; }
    else if (ch === 'r') { c = theme === 'catacombs' ? propTombstone(theme) : propRock(theme, v); ay = c.height - 2; }
    else if (ch === 'p') { c = propPillar(theme, v); ay = c.height - 2; }
    else { c = propRock(theme, v); ay = c.height - 2; }
    const o = { c: c, ax: c.width / 2, ay: ay };
    S.tileCache[key] = o;
    return o;
  };

  S.init = function () {
    // characters
    for (const k of Object.keys(CHAR_SPECS)) S.char[k] = buildCharSet(CHAR_SPECS[k]);
    for (const cid of RPG.CLASS_LIST) { /* already in CHAR_SPECS */ }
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
    S.ready = true;
  };

  RPG.Sprites = S;
})();
