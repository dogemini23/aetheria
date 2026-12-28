/* =====================================================================
 * 에테리아 연대기: 잔불의 성배 — world.js (v2)
 * Area 빌드: 타일 프리렌더 + 유기적 경계 블렌딩 · 디테일 데칼 · AO · 데코 · 조명
 * ===================================================================== */
(function () {
  const RPG = window.RPG;
  const S = RPG.Sprites;
  const TILE = 32;
  const W = {};

  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function rng(seed) { let s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function aoEllipse(gx, px, py, rx, ry, a) {
    const g = gx.createRadialGradient(px, py, 1, px, py, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(6,8,18,' + a + ')');
    g.addColorStop(0.62, 'rgba(6,8,18,' + (a * 0.5) + ')');
    g.addColorStop(1, 'rgba(6,8,18,0)');
    gx.save(); gx.translate(px, py); gx.scale(1, ry / Math.max(rx, ry)); gx.translate(-px, -py);
    gx.fillStyle = g; gx.beginPath(); gx.arc(px, py, Math.max(rx, ry), 0, Math.PI * 2); gx.fill(); gx.restore();
  }

  /* 바닥 종류 분류 */
  const GROUND_GRASS = { village: ['.', ','], forest: ['.', ','], catacombs: ['s', 'x', ','], citadel: ['s', ','] };
  const PATH_CH = { village: ['=', 'B'], forest: ['=', 'B'], catacombs: ['s', 'x', ','], citadel: ['s', ','] };

  W.build = function (areaId, flags) {
    const def = RPG.MAPS[areaId];
    const w = def.w, h = def.h;
    const grid = def.rows.map(r => r.split(''));
    const theme = def.theme;
    const area = {
      id: areaId, def: def, theme: theme, w: w, h: h, tw: w * TILE, th: h * TILE,
      grid: grid, solids: [], objects: [], props: [], torches: [], lights: [], decor: [], decals: [],
      animated: [], arena: def.boss ? {
        trigger: def.boss.trigger, arena: def.boss.arena,
        px: def.boss.trigger.x * TILE, py: def.boss.trigger.y * TILE, pw: def.boss.trigger.w * TILE, ph: def.boss.trigger.h * TILE
      } : null
    };
    const tileAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= w || ty >= h) ? '#' : grid[ty][tx];
    const walkAt = (tx, ty) => !!RPG.WALK_CHARS[tileAt(tx, ty)];

    /* ---------- 1. 정적 타일 프리렌더 ---------- */
    const ground = document.createElement('canvas'); ground.width = w * TILE; ground.height = h * TILE;
    const gx = ground.getContext('2d'); gx.imageSmoothingEnabled = false;
    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        const ch = grid[ty][tx];
        const nv = S.tileVariants(ch);
        const v = Math.floor(hash(tx, ty, 7) * nv);
        gx.drawImage(S.tile(theme, ch, v, 0), tx * TILE, ty * TILE);
        if (S.isAnimatedTile(ch)) area.animated.push({ tx: tx, ty: ty, ch: ch, v: v });
        if (ch === 'T' || ch === 'r' || ch === 'p') {
          const pr = S.prop(theme, ch, Math.floor(hash(tx, ty, 3) * 2));
          area.props.push({ x: tx * TILE + TILE / 2, y: (ty + 1) * TILE, sortY: (ty + 1) * TILE, c: pr.c, ax: pr.ax, ay: pr.ay });
          if (ch === 'p' && theme === 'citadel') area.lights.push({ x: tx * TILE + 16, y: ty * TILE + 26, r: 64, color: [255, 110, 60], a: 0.55, flicker: true, phase: tx * 1.7 });
          // 발밑 AO
          aoEllipse(gx, tx * TILE + 16, (ty + 1) * TILE - 4, ch === 'T' ? 20 : 15, ch === 'T' ? 7 : 5, ch === 'T' ? 0.34 : 0.30);
        }
      }
    }

    /* ---------- 1a. 큰 스케일의 지면 얼룩 (타일 반복감 파괴) ---------- */
    {
      const rb = rng(4242 + areaId.length * 31);
      const mott = theme === 'village' ? ['rgba(96,84,60,0.16)', 'rgba(176,154,112,0.12)', 'rgba(60,92,62,0.12)']
        : theme === 'forest' ? ['rgba(14,44,40,0.20)', 'rgba(78,122,96,0.12)', 'rgba(20,64,54,0.16)']
        : theme === 'catacombs' ? ['rgba(12,18,40,0.20)', 'rgba(70,90,130,0.10)', 'rgba(30,24,48,0.14)']
        : ['rgba(30,8,16,0.20)', 'rgba(120,40,30,0.12)', 'rgba(60,26,34,0.14)'];
      const nblob = Math.floor((w * h) / 14);
      for (let i = 0; i < nblob; i++) {
        const bx = rb() * w * TILE, by = rb() * h * TILE, rad = 26 + rb() * 46;
        const col = mott[Math.floor(rb() * mott.length)];
        const gr = gx.createRadialGradient(bx, by, 2, bx, by, rad);
        gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
        gx.fillStyle = gr; gx.beginPath(); gx.ellipse(bx, by, rad, rad * (0.55 + rb() * 0.3), rb() * 3, 0, Math.PI * 2); gx.fill();
      }
    }

    /* ---------- 1b. 유기적 경계 블렌딩 (격자감 제거) ---------- */
    const r = rng(1337 + areaId.length * 77);
    if (theme !== 'catacombs' && theme !== 'citadel') {
      // 흙길 주변 잔디 침투 / 잔디→흙 부드러운 가장자리
      for (let ty = 1; ty < h - 1; ty++) for (let tx = 1; tx < w - 1; tx++) {
        const ch = grid[ty][tx];
        const isGrass = ch === '.' || ch === ',';
        const isPath = ch === '=';
        if (!isGrass && !isPath) continue;
        const nx = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dy] of nx) {
          const nch = tileAt(tx + dx, ty + dy);
          const nIsPath = nch === '=', nIsGrass = nch === '.' || nch === ',';
          if ((isGrass && nIsPath) || (isPath && nIsGrass)) {
            // 경계 쪽으로 부드러운 덮개 패치
            const bx = (tx + 0.5 + dx * 0.42) * TILE + (r() - 0.5) * 12, by = (ty + 0.5 + dy * 0.42) * TILE + (r() - 0.5) * 12;
            const col = theme === 'forest' ? (isGrass ? 'rgba(30,64,54,0.55)' : 'rgba(96,104,72,0.5)') : (isGrass ? 'rgba(66,98,58,0.55)' : 'rgba(126,112,86,0.5)');
            gx.fillStyle = col;
            gx.beginPath(); gx.ellipse(bx, by, 9 + r() * 5, 6 + r() * 4, r() * 3, 0, Math.PI * 2); gx.fill();
          }
        }
      }
    }

    /* ---------- 1c. 디테일 데칼 (풀숲·꽃·조약돌·이끼·낙엽·균열) ---------- */
    for (let ty = 1; ty < h - 1; ty++) for (let tx = 1; tx < w - 1; tx++) {
      const ch = grid[ty][tx];
      const hsh = hash(tx, ty, 41);
      if (theme === 'village' && ch === '.') {
        if (hsh < 0.08) { // 작은 꽃 군락
          const px = tx * TILE + 6 + r() * 20, py = ty * TILE + 6 + r() * 20;
          const cols = ['#d793a4', '#e8cf7e', '#ece6d6', '#b79ad4'];
          for (let i = 0; i < 3; i++) { gx.fillStyle = '#3d6a42'; gx.fillRect(px + i * 4 - 1, py + 2, 1, 3); gx.fillStyle = cols[Math.floor(r() * 4)]; gx.fillRect(px + i * 4 - 2, py, 3, 2); }
        } else if (hsh < 0.16) { gx.fillStyle = 'rgba(124,152,84,0.5)'; gx.beginPath(); gx.ellipse(tx * TILE + r() * 32, ty * TILE + r() * 32, 6, 3, r() * 3, 0, Math.PI * 2); gx.fill(); }
      } else if (theme === 'forest' && ch === '.') {
        if (hsh < 0.10) { gx.fillStyle = 'rgba(90,150,118,0.32)'; gx.beginPath(); gx.ellipse(tx * TILE + r() * 32, ty * TILE + r() * 32, 8, 4, r() * 3, 0, Math.PI * 2); gx.fill(); }
        else if (hsh < 0.17) { // 버섯/이끼
          const px = tx * TILE + 6 + r() * 20, py = ty * TILE + 6 + r() * 20;
          gx.fillStyle = '#b8e6dc'; gx.fillRect(px, py + 2, 2, 4); gx.fillStyle = '#3fa898'; gx.beginPath(); gx.ellipse(px + 1, py + 1, 4, 2.2, 0, 0, Math.PI * 2); gx.fill();
        }
      } else if (theme === 'catacombs' && (ch === 's' || ch === 'x')) {
        if (hsh < 0.10) { // 이끼/물얼룩
          gx.fillStyle = 'rgba(58,96,80,0.34)'; gx.beginPath(); gx.ellipse(tx * TILE + r() * 32, ty * TILE + r() * 32, 9, 4, r() * 3, 0, Math.PI * 2); gx.fill();
        } else if (hsh < 0.15) { // 무덤 자갈
          gx.fillStyle = 'rgba(30,32,46,0.5)'; gx.beginPath(); gx.ellipse(tx * TILE + r() * 32, ty * TILE + r() * 32, 5, 2.4, 0, 0, Math.PI * 2); gx.fill();
        }
      } else if (theme === 'citadel' && (ch === 's' || ch === ',')) {
        if (hsh < 0.09) { lineCrack(gx, tx, ty, r); }
        else if (hsh < 0.13) { gx.fillStyle = 'rgba(255,120,60,0.14)'; gx.beginPath(); gx.ellipse(tx * TILE + r() * 32, ty * TILE + r() * 32, 8, 4, 0, 0, Math.PI * 2); gx.fill(); }
      }
    }
    function lineCrack(g, tx, ty, rr) {
      g.strokeStyle = 'rgba(18,12,24,0.7)'; g.lineWidth = 1.2; g.beginPath();
      let px = tx * TILE + rr() * 32, py = ty * TILE + rr() * 32; g.moveTo(px, py);
      for (let i = 0; i < 3; i++) { px += (rr() - 0.5) * 12; py += (rr() - 0.5) * 12; g.lineTo(px, py); } g.stroke();
    }

    // dictionary walls (catacombs/citadel) — 벽 아래 바닥에 부드러운 그림자 띠
    if (theme === 'catacombs' || theme === 'citadel') {
      for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
        if (grid[ty][tx] !== '#') continue;
        if (ty + 1 < h && grid[ty + 1][tx] !== '#') {
          const g = gx.createLinearGradient(0, ty * TILE + TILE - 2, 0, ty * TILE + TILE + 14);
          g.addColorStop(0, 'rgba(4,4,12,0.62)'); g.addColorStop(1, 'rgba(4,4,12,0)');
          gx.fillStyle = g; gx.fillRect(tx * TILE, ty * TILE + TILE - 2, TILE, 16);
        }
        if (tx + 1 < w && grid[ty][tx + 1] !== '#') {
          const g = gx.createLinearGradient(tx * TILE + TILE, 0, tx * TILE + TILE + 8, 0);
          g.addColorStop(0, 'rgba(4,4,12,0.4)'); g.addColorStop(1, 'rgba(4,4,12,0)');
          gx.fillStyle = g; gx.fillRect(tx * TILE + TILE, ty * TILE, 8, TILE);
        }
      }
    }
    area.ground = ground;

    /* ---------- 2. 충돌 헬퍼 ---------- */
    W.tileSolid = function (area, tx, ty) {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) return true;
      return !!RPG.SOLID_CHARS[grid[ty][tx]];
    };
    W.addSolid = function (area, x0, y0, x1, y1, ref) { const s = { x0: x0, y0: y0, x1: x1, y1: y1, ref: ref || null }; area.solids.push(s); return s; };

    function blocked(area, x, y, r) {
      const tx0 = Math.floor((x - r) / TILE), tx1 = Math.floor((x + r) / TILE);
      const ty0 = Math.floor((y - r) / TILE), ty1 = Math.floor((y + r) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        if (!W.tileSolid(area, tx, ty)) continue;
        const cx = Math.max(tx * TILE, Math.min(x, (tx + 1) * TILE));
        const cy = Math.max(ty * TILE, Math.min(y, (ty + 1) * TILE));
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy < r * r) return true;
      }
      for (let i = 0; i < area.solids.length; i++) {
        const s = area.solids[i];
        if (s.disabled || (s.ref && (s.ref.disabled || s.ref.hidden))) continue;
        const cx = Math.max(s.x0, Math.min(x, s.x1));
        const cy = Math.max(s.y0, Math.min(y, s.y1));
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy < r * r) return true;
      }
      return false;
    }
    W.blocked = blocked;

    W.move = function (area, ent, dx, dy, r) {
      let hitX = false, hitY = false;
      if (dx !== 0) {
        if (!blocked(area, ent.x + dx, ent.y, r)) ent.x += dx; else hitX = true;
      }
      if (dy !== 0) {
        if (!blocked(area, ent.x, ent.y + dy, r)) ent.y += dy; else hitY = true;
      }
      return { hitX: hitX, hitY: hitY };
    };

    /* ---------- 3. 건물 ---------- */
    for (const b of (def.buildings || [])) {
      const key = b.style + '|' + b.tw + 'x' + b.th;
      const spr = S.buildings[key];
      const px = b.tx * TILE, py = b.ty * TILE, pw = b.tw * TILE, ph = b.th * TILE;
      const s = W.addSolid(area, px + 4, py + 10, px + pw - 4, py + ph);
      area.objects.push({
        kind: 'building', id: b.id, x: px + pw / 2, y: py + ph, sortY: py + ph, sprite: spr, anchor: 'bottomCenter', solid: s,
        interact: b.interact ? Object.assign({}, b.interact, { x: b.interact.x * TILE, y: b.interact.y * TILE }) : null
      });
      // 건물 하단 AO (지면에 미리 합성)
      aoEllipse(gx, px + pw / 2, py + ph + 2, pw * 0.62, 16, 0.42);
      // 창문 불빛
      area.lights.push({ x: px + pw * 0.22, y: py + ph * 0.68, r: 76, color: [255, 200, 110], a: 0.34, flicker: false });
      area.lights.push({ x: px + pw * 0.78, y: py + ph * 0.68, r: 76, color: [255, 200, 110], a: 0.34, flicker: false });
      if (b.style === 'forge') area.lights.push({ x: px + 36, y: py + ph - 30, r: 118, color: [255, 130, 50], a: 0.85, flicker: true, phase: 1.2 });
      if (b.style === 'healer') area.lights.push({ x: px + pw / 2, y: py + ph - 80, r: 70, color: [150, 240, 200], a: 0.3, flicker: false });
      if (b.style === 'elder' || b.style === 'inn') area.chimneys = (area.chimneys || []).concat([{ x: px + pw - 40, y: py - 26, sortY: 0 }]);
    }

    /* ---------- 3b. 데코 랜드마크 (판타지 프롭) ---------- */
    for (const dd of (def.decor || [])) {
      const px = dd.x * TILE, py = dd.y * TILE;
      if (dd.type === 'runeslab') {
        const spr = S.obj.runeslab;
        area.decals.push({ kind: 'runeslab', x: px, y: py, sprite: spr });
        area.lights.push({ x: px, y: py, r: 150, color: [255, 200, 110], a: 0.38, flicker: true, phase: 1.1 });
        continue;
      }
      let spr = null, solidRect = null, light = null, floatY = 0;
      if (dd.type === 'crystal') { spr = S.obj.crystal; if (theme === 'catacombs' || theme === 'citadel') spr = S.obj.crystalViolet; solidRect = [-8, -8, 8, 2]; light = { r: 100, color: theme === 'catacombs' ? [150, 190, 255] : [120, 230, 220], a: 0.5, flicker: true }; }
      else if (dd.type === 'brokestatue') { spr = S.obj.brokestatue; solidRect = [-9, -8, 9, 2]; }
      else if (dd.type === 'flag') { spr = (S.obj.flag && S.obj.flag[dd.banner]) || S.obj.flag['#7a2a3a']; solidRect = null; }
      else if (dd.type === 'brazier') { spr = dd.hue === 'red' ? S.obj.brazierRed : S.obj.brazier; solidRect = [-7, -6, 7, 2]; light = { r: 150, color: dd.hue === 'red' ? [255, 100, 60] : [255, 160, 80], a: 0.85, flicker: true, flame: true, yOff: -24 }; }
      else if (dd.type === 'sarcophagus') { spr = S.obj.sarcophagus; solidRect = [-18, -12, 18, 2]; light = { r: 60, color: [110, 200, 255], a: 0.3, flicker: true, yOff: -16 }; }
      else if (dd.type === 'soulfire') { spr = S.obj.soulfire; solidRect = null; light = { r: 130, color: [110, 190, 255], a: 0.8, flicker: true, flame: 'soul', yOff: -22 }; }
      else if (dd.type === 'floatdebris') { spr = S.obj.floatdebris; floatY = 34; }
      if (!spr) continue;
      const ob = { kind: 'decor', type: dd.type, x: px, y: py, sortY: py, sprite: spr, floatY: floatY, seed: hash(dd.x, dd.y, 5) };
      if (solidRect) ob.solid = W.addSolid(area, px + solidRect[0], py + solidRect[1], px + solidRect[2], py + solidRect[3], ob);
      if (light) { const L = Object.assign({ x: px, y: py + (light.yOff || -12), phase: px * 0.013 + py * 0.007 }, light); delete L.yOff; delete L.flame; if (light.flame) ob.flame = { kind: light.flame, x: px, y: py + (light.yOff || -12), seed: ob.seed }; area.lights.push(L); }
      if (solidRect) aoEllipse(gx, px, py - 2, 18, 6, 0.36);
      area.decor.push(ob);
    }

    /* ---------- 4. 오브젝트 ---------- */
    for (const o of (def.objects || [])) {
      const px = o.x * TILE, py = o.y * TILE;
      const ob = Object.assign({}, o, { kind: o.type, x: px, y: py, sortY: py });
      if (o.type === 'npc') {
        ob.w = 18; ob.h = 12;
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 28, r: 48, color: [255, 220, 160], a: 0.25, flicker: false });
      } else if (o.type === 'spring') {
        ob.solid = W.addSolid(area, px - 30, py - 34, px + 30, py + 2, ob);
        ob.sortY = py + 2;
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 22, r: 140, color: [120, 220, 255], a: 0.55, flicker: true, phase: 0.4 });
      } else if (o.type === 'campfire') {
        ob.solid = W.addSolid(area, px - 12, py - 8, px + 12, py + 4, ob);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 10, r: 178, color: [255, 160, 70], a: 0.85, flicker: true, phase: 0 });
        ob.flame = { kind: 'fire', x: px, y: py - 12, seed: 0.3 };
      } else if (o.type === 'lamp') {
        ob.solid = W.addSolid(area, px - 4, py - 5, px + 4, py + 2, ob);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 32, r: 120, color: [255, 200, 110], a: 0.62, flicker: true, phase: px * 0.01 });
      } else if (o.type === 'sign' || o.type === 'barrel') {
        if (o.type === 'barrel') ob.solid = W.addSolid(area, px - 8, py - 8, px + 8, py + 2, ob);
        if (o.type === 'sign') ob.solid = W.addSolid(area, px - 6, py - 6, px + 6, py + 2, ob);
        area.objects.push(ob);
      } else if (o.type === 'chest') {
        // 비밀 상자: 룬 스위치를 작동하기 전에는 숨겨져 있음
        if (o.secret && !(flags && flags.secrets && flags.secrets[o.secret])) ob.hidden = true;
        if (!ob.hidden) ob.solid = W.addSolid(area, px - 12, py - 10, px + 12, py + 2, ob);
        ob.revealT = 0;
        area.objects.push(ob);
        if (!ob.hidden) area.lights.push({ x: px, y: py - 12, r: 46, color: [255, 210, 120], a: 0.35, flicker: true, phase: px * 0.02 });
      } else if (o.type === 'jar') {
        ob.solid = W.addSolid(area, px - 8, py - 7, px + 8, py + 2, ob);
        area.objects.push(ob);
      } else if (o.type === 'shrine') {
        ob.solid = W.addSolid(area, px - 11, py - 8, px + 11, py + 2, ob);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 36, r: 138, color: [255, 150, 70], a: 0.78, flicker: true, phase: 0.8 });
        ob.flame = { kind: 'fire', x: px, y: py - 36, seed: 1.3, small: true };
      } else if (o.type === 'shard_altar') {
        ob.solid = W.addSolid(area, px - 12, py - 8, px + 12, py + 2, ob);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 30, r: 124, color: [255, 210, 110], a: 0.66, flicker: true, phase: 2.2 });
      } else if (o.type === 'seal') {
        const sx0 = 21 * TILE, sx1 = 24 * TILE, sy0 = 9 * TILE, sy1 = 11 * TILE;
        ob.sx0 = sx0; ob.sy0 = sy0; ob.sx1 = sx1; ob.sy1 = sy1;
        ob.x = (sx0 + sx1) / 2; ob.y = sy1; ob.sortY = sy1;
        ob.solid = W.addSolid(area, sx0, sy0, sx1, sy1, ob);
        ob.disabled = !!(flags && flags.sealOpen);
        if (ob.disabled) ob.solid.ref = null;
        area.objects.push(ob);
        area.lights.push({ x: ob.x, y: (sy0 + sy1) / 2, r: 120, color: [170, 120, 255], a: 0.5, flicker: true, phase: 3.1, ref: ob });
      } else if (o.type === 'throne') {
        ob.solid = W.addSolid(area, px - 26, py - 16, px + 26, py + 2, ob);
        area.objects.push(ob);
      } else if (o.type === 'lorestone') {
        ob.solid = W.addSolid(area, px - 9, py - 8, px + 9, py + 2, ob);
        ob.read = !!(flags && flags.lore && flags.lore[o.id]);
        ob.spriteUnread = S.obj.lorestone; ob.spriteRead = S.obj.lorestoneRead;
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 28, r: 96, color: [120, 215, 255], a: ob.read ? 0.25 : 0.62, flicker: true, phase: px * 0.02, ref: ob });
      } else if (o.type === 'runeswitch') {
        ob.solid = W.addSolid(area, px - 9, py - 6, px + 9, py + 2, ob);
        ob.activated = !!(flags && flags.secrets && flags.secrets[o.id]);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 30, r: ob.activated ? 150 : 92, color: ob.activated ? [255, 205, 120] : [140, 120, 230], a: ob.activated ? 0.78 : 0.46, flicker: true, phase: py * 0.01, ref: ob, secret: true });
      } else {
        area.objects.push(ob);
      }
    }

    /* ---------- 5. 포털 ---------- */
    area.portals = (def.portals || []).map(p => {
      const o = { kind: 'portal', id: p.id, x: p.x * TILE, y: p.y * TILE, to: p.to, spawn: p.spawn, label: p.label, dir: p.dir, sortY: p.y * TILE - 2, cooldown: 0 };
      area.lights.push({ x: o.x, y: o.y - 30, r: 115, color: [150, 120, 255], a: 0.7, flicker: true, phase: o.x * 0.02 });
      return o;
    });

    /* ---------- 6. 자동 횃불 ---------- */
    if (def.torches) {
      for (let ty = 1; ty < h - 1; ty++) for (let tx = 1; tx < w - 1; tx++) {
        if (grid[ty][tx] === '#' || RPG.SOLID_CHARS[grid[ty][tx]]) continue;
        const above = grid[ty - 1][tx] === '#';
        const left = grid[ty][tx - 1] === '#';
        const right = grid[ty][tx + 1] === '#';
        if (!above && !left && !right) continue;
        if (hash(tx, ty, 91) > 0.24) continue;
        const px = tx * TILE + 16, py = ty * TILE + (above ? 4 : 16);
        if (above) area.torches.push({ x: px, y: py + 10, sortY: py, tx: tx, ty: ty });
        else if (left) area.torches.push({ x: tx * TILE + 6, y: py + 6, sortY: ty * TILE + 16, tx: tx, ty: ty });
        else area.torches.push({ x: (tx + 1) * TILE - 6, y: py + 6, sortY: ty * TILE + 16, tx: tx, ty: ty });
        area.lights.push({ x: px, y: py + 8, r: theme === 'citadel' ? 140 : 155, color: theme === 'citadel' ? [255, 130, 70] : [255, 165, 80], a: 0.95, flicker: true, phase: tx * 1.3 + ty * 0.7 });
      }
    }

    /* ---------- 7. 용암 발광 ---------- */
    for (const a of area.animated) {
      if (a.ch === 'L' && ((a.tx + a.ty) % 2 === 0)) {
        area.lights.push({ x: a.tx * TILE + 16, y: a.ty * TILE + 16, r: 76, color: [255, 100, 44], a: 0.42, flicker: true, phase: (a.tx + a.ty) * 0.8 });
      }
      if (a.ch === 'W' && theme === 'forest' && ((a.tx + a.ty) % 5 === 0)) {
        area.lights.push({ x: a.tx * TILE + 16, y: a.ty * TILE + 16, r: 44, color: [110, 170, 255], a: 0.3, flicker: false });
      }
    }

    return area;
  };

  /* 스폰 좌표(px) */
  W.spawnPos = function (areaId, spawnKey) {
    const m = RPG.MAPS[areaId];
    const s = m.spawns[spawnKey] || m.spawns.default || Object.values(m.spawns)[0];
    return { x: s[0] * TILE, y: s[1] * TILE };
  };

  /* 조명 오버레이 — 어둠 컷아웃 + 유색 발광(가산) + 광원 깜빡임 노이즈 */
  W.drawLighting = function (ctx, area, cam, viewW, viewH, time, extraLights) {
    const darkness = area.def.darkness || 0;
    if (darkness <= 0.01 && (!extraLights || extraLights.length === 0)) return;
    const lc = area._lightCanvas || (area._lightCanvas = document.createElement('canvas'));
    if (lc.width !== viewW || lc.height !== viewH) { lc.width = viewW; lc.height = viewH; }
    const lx = lc.getContext('2d');
    lx.globalCompositeOperation = 'source-over';
    lx.clearRect(0, 0, viewW, viewH);
    const tint = area.def.tint || '#0a0a1c';
    const r = parseInt(tint.slice(1, 3), 16), g = parseInt(tint.slice(3, 5), 16), b = parseInt(tint.slice(5, 7), 16);
    lx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',' + darkness + ')';
    lx.fillRect(0, 0, viewW, viewH);

    lx.globalCompositeOperation = 'destination-out';
    const lights = area.lights.concat(extraLights || []);
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i];
      if (L.ref && L.ref.disabled) continue;
      const sx = L.x - cam.x, sy = L.y - cam.y;
      if (sx < -L.r - 30 || sy < -L.r - 30 || sx > viewW + L.r + 30 || sy > viewH + L.r + 30) continue;
      let k = 1;
      if (L.flicker) k = 0.84 + 0.16 * Math.sin(time * 8.3 + (L.phase || 0) * 3.1) * Math.sin(time * 4.9 + (L.phase || 0) * 1.7) + 0.05 * Math.sin(time * 17 + i);
      const R = L.r * (0.96 + 0.04 * Math.sin(time * 2.6 + i));
      const grad = lx.createRadialGradient(sx, sy, R * 0.06, sx, sy, R);
      const cut = Math.min(0.98, (L.a || 0.8) * (darkness + 0.15) * 1.25 * k);
      grad.addColorStop(0, 'rgba(0,0,0,' + cut + ')');
      grad.addColorStop(0.45, 'rgba(0,0,0,' + (cut * 0.62) + ')');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lx.fillStyle = grad;
      lx.beginPath(); lx.arc(sx, sy, R, 0, Math.PI * 2); lx.fill();
    }
    // 플레이어 발광
    const pl = { x: -9999, y: 0, r: area.theme === 'catacombs' ? 112 : 108 };
    if (extraLights && extraLights.player) { pl.x = extraLights.player.x - cam.x; pl.y = extraLights.player.y - cam.y; }
    const pg = lx.createRadialGradient(pl.x, pl.y, pl.r * 0.08, pl.x, pl.y, pl.r);
    pg.addColorStop(0, 'rgba(0,0,0,0.92)'); pg.addColorStop(0.6, 'rgba(0,0,0,0.5)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = pg; lx.beginPath(); lx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2); lx.fill();

    ctx.drawImage(lc, 0, 0);

    // 유색 발광 패스 (가산)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i];
      if (L.ref && L.ref.disabled) continue;
      if (!L.color) continue;
      const sx = L.x - cam.x, sy = L.y - cam.y;
      if (sx < -L.r - 30 || sy < -L.r - 30 || sx > viewW + L.r + 30 || sy > viewH + L.r + 30) continue;
      let k = 1;
      if (L.flicker) k = 0.8 + 0.2 * Math.sin(time * 7.6 + (L.phase || 0) * 2.7) * Math.sin(time * 4.3 + (L.phase || 0) * 1.3);
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, L.r * 0.95);
      const al = Math.min(0.5, (L.a || 0.6) * 0.36 * k) * Math.max(0.3, darkness);
      grad.addColorStop(0, 'rgba(' + L.color[0] + ',' + L.color[1] + ',' + L.color[2] + ',' + al + ')');
      grad.addColorStop(0.5, 'rgba(' + L.color[0] + ',' + L.color[1] + ',' + L.color[2] + ',' + (al * 0.4) + ')');
      grad.addColorStop(1, 'rgba(' + L.color[0] + ',' + L.color[1] + ',' + L.color[2] + ',0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(sx, sy, L.r * 0.95, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

  RPG.World = W;
})();
