/* =====================================================================
 * 에테리아 연대기: 잔불의 성배 — world.js
 * Area 빌드: 정적 타일 프리렌더 · 충돌 그리드 · 오브젝트 · 소품 · 조명 · 횃불
 * ===================================================================== */
(function () {
  const RPG = window.RPG;
  const S = RPG.Sprites;
  const TILE = 32;
  const W = {};

  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  W.build = function (areaId, flags) {
    const def = RPG.MAPS[areaId];
    const w = def.w, h = def.h;
    const grid = def.rows.map(r => r.split(''));
    const theme = def.theme;
    const area = {
      id: areaId, def: def, theme: theme, w: w, h: h, tw: w * TILE, th: h * TILE,
      grid: grid, solids: [], objects: [], props: [], torches: [], lights: [],
      animated: [], arena: def.boss ? {
        trigger: def.boss.trigger, arena: def.boss.arena,
        px: def.boss.trigger.x * TILE, py: def.boss.trigger.y * TILE, pw: def.boss.trigger.w * TILE, ph: def.boss.trigger.h * TILE
      } : null
    };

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
          if (ch === 'p' && theme === 'citadel') area.lights.push({ x: tx * TILE + 16, y: ty * TILE + 26, r: 60, color: [255, 110, 60], a: 0.55, flicker: true, phase: tx * 1.7 });
        }
      }
    }
    // dictionary walls (catacombs/citadel) — add subtle inner shading along walls for depth
    if (theme === 'catacombs' || theme === 'citadel') {
      gx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
        if (grid[ty][tx] !== '#') continue;
        // wall tile directly below a floor tile → ambient occlusion strip
        if (ty + 1 < h && grid[ty + 1][tx] !== '#') gx.fillRect(tx * TILE, ty * TILE + TILE - 6, TILE, 6);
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
        if (s.disabled || (s.ref && s.ref.disabled)) continue;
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
      // window / chimney lights
      area.lights.push({ x: px + pw * 0.22, y: py + ph * 0.72, r: 70, color: [255, 200, 110], a: 0.35, flicker: false });
      area.lights.push({ x: px + pw * 0.78, y: py + ph * 0.72, r: 70, color: [255, 200, 110], a: 0.35, flicker: false });
      if (b.style === 'forge') area.lights.push({ x: px + 36, y: py + ph - 30, r: 110, color: [255, 130, 50], a: 0.8, flicker: true, phase: 1.2 });
      if (b.style === 'elder' || b.style === 'inn') area.chimneys = (area.chimneys || []).concat([{ x: px + pw - 40, y: py - 26, sortY: 0 }]);
    }

    /* ---------- 4. 오브젝트 ---------- */
    for (const o of (def.objects || [])) {
      const px = o.x * TILE, py = o.y * TILE;
      const ob = Object.assign({}, o, { kind: o.type, x: px, y: py, sortY: py });
      if (o.type === 'npc') {
        ob.w = 18; ob.h = 12;
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 28, r: 46, color: [255, 220, 160], a: 0.25, flicker: false });
      } else if (o.type === 'spring') {
        ob.solid = W.addSolid(area, px - 30, py - 34, px + 30, py + 2, ob);
        ob.sortY = py + 2;
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 22, r: 130, color: [120, 220, 255], a: 0.55, flicker: true, phase: 0.4 });
      } else if (o.type === 'campfire') {
        ob.solid = W.addSolid(area, px - 12, py - 8, px + 12, py + 4, ob);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 10, r: 170, color: [255, 160, 70], a: 0.85, flicker: true, phase: 0 });
      } else if (o.type === 'lamp') {
        ob.solid = W.addSolid(area, px - 4, py - 5, px + 4, py + 2, ob);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 32, r: 120, color: [255, 200, 110], a: 0.65, flicker: true, phase: px * 0.01 });
      } else if (o.type === 'sign' || o.type === 'barrel') {
        if (o.type === 'barrel') ob.solid = W.addSolid(area, px - 8, py - 8, px + 8, py + 2, ob);
        if (o.type === 'sign') ob.solid = W.addSolid(area, px - 6, py - 6, px + 6, py + 2, ob);
        area.objects.push(ob);
      } else if (o.type === 'chest') {
        ob.solid = W.addSolid(area, px - 12, py - 10, px + 12, py + 2, ob);
        area.objects.push(ob);
      } else if (o.type === 'jar') {
        ob.solid = W.addSolid(area, px - 8, py - 7, px + 8, py + 2, ob);
        area.objects.push(ob);
      } else if (o.type === 'shrine') {
        ob.solid = W.addSolid(area, px - 11, py - 8, px + 11, py + 2, ob);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 36, r: 130, color: [255, 150, 70], a: 0.75, flicker: true, phase: 0.8 });
      } else if (o.type === 'shard_altar') {
        ob.solid = W.addSolid(area, px - 12, py - 8, px + 12, py + 2, ob);
        area.objects.push(ob);
        area.lights.push({ x: px, y: py - 30, r: 120, color: [255, 210, 110], a: 0.65, flicker: true, phase: 2.2 });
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
      } else {
        area.objects.push(ob);
      }
    }

    /* ---------- 5. 포털 ---------- */
    area.portals = (def.portals || []).map(p => {
      const o = { kind: 'portal', id: p.id, x: p.x * TILE, y: p.y * TILE, to: p.to, spawn: p.spawn, label: p.label, dir: p.dir, sortY: p.y * TILE - 2, cooldown: 0 };
      area.lights.push({ x: o.x, y: o.y - 30, r: 110, color: [150, 120, 255], a: 0.7, flicker: true, phase: o.x * 0.02 });
      return o;
    });

    /* ---------- 6. 자동 횃불 (벽 인접 바닥 타일) ---------- */
    if (def.torches) {
      for (let ty = 1; ty < h - 1; ty++) for (let tx = 1; tx < w - 1; tx++) {
        if (grid[ty][tx] === '#' || RPG.SOLID_CHARS[grid[ty][tx]]) continue;
        // wall directly above or beside floor → sconce
        const above = grid[ty - 1][tx] === '#';
        const left = grid[ty][tx - 1] === '#';
        const right = grid[ty][tx + 1] === '#';
        if (!above && !left && !right) continue;
        if (hash(tx, ty, 91) > 0.22) continue;
        const px = tx * TILE + 16, py = ty * TILE + (above ? 4 : 16);
        if (above) area.torches.push({ x: px, y: py + 10, sortY: py });
        else if (left) area.torches.push({ x: tx * TILE + 6, y: py + 6, sortY: ty * TILE + 16 });
        else area.torches.push({ x: (tx + 1) * TILE - 6, y: py + 6, sortY: ty * TILE + 16 });
        area.lights.push({ x: px, y: py + 8, r: theme === 'citadel' ? 135 : 150, color: theme === 'citadel' ? [255, 130, 70] : [255, 165, 80], a: 0.95, flicker: true, phase: tx * 1.3 + ty * 0.7 });
      }
    }

    /* ---------- 7. 용암 발광 ---------- */
    for (const a of area.animated) {
      if (a.ch === 'L' && ((a.tx + a.ty) % 2 === 0)) {
        area.lights.push({ x: a.tx * TILE + 16, y: a.ty * TILE + 16, r: 86, color: [255, 110, 50], a: 0.8, flicker: true, phase: (a.tx + a.ty) * 0.8 });
      }
      if (a.ch === 'W' && theme === 'forest' && ((a.tx + a.ty) % 5 === 0)) {
        area.lights.push({ x: a.tx * TILE + 16, y: a.ty * TILE + 16, r: 40, color: [110, 170, 255], a: 0.3, flicker: false });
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

  /* 조명 오버레이 렌더 */
  W.drawLighting = function (ctx, area, cam, viewW, viewH, time, extraLights) {
    const darkness = area.def.darkness || 0;
    if (darkness <= 0.01 && (!extraLights || extraLights.length === 0)) return;
    const lc = area._lightCanvas || (area._lightCanvas = document.createElement('canvas'));
    if (lc.width !== viewW || lc.height !== viewH) { lc.width = viewW; lc.height = viewH; }
    const lx = lc.getContext('2d');
    lx.globalCompositeOperation = 'source-over';
    lx.clearRect(0, 0, viewW, viewH);
    // darkness layer
    let r = 6, g = 6, b = 16;
    const tint = area.def.tint || '#080818';
    r = parseInt(tint.slice(1, 3), 16); g = parseInt(tint.slice(3, 5), 16); b = parseInt(tint.slice(5, 7), 16);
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
      if (L.flicker) k = 0.86 + 0.14 * Math.sin(time * 9 + (L.phase || 0) * 3.1) * Math.sin(time * 5.3 + (L.phase || 0));
      const R = L.r * (0.96 + 0.04 * Math.sin(time * 3 + i));
      const grad = lx.createRadialGradient(sx, sy, R * 0.06, sx, sy, R);
      const cut = Math.min(0.98, (L.a || 0.8) * (darkness + 0.15) * 1.25 * k);
      grad.addColorStop(0, 'rgba(0,0,0,' + cut + ')');
      grad.addColorStop(0.45, 'rgba(0,0,0,' + (cut * 0.62) + ')');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lx.fillStyle = grad;
      lx.beginPath(); lx.arc(sx, sy, R, 0, Math.PI * 2); lx.fill();
    }
    // player personal light
    const pl = { x: 0, y: 0, r: area.def.theme === 'catacombs' ? 130 : 105, a: 0.9 };
    if (extraLights && extraLights.player) { pl.x = extraLights.player.x - cam.x; pl.y = extraLights.player.y - cam.y; }
    else { pl.x = -9999; }
    const pg = lx.createRadialGradient(pl.x, pl.y, pl.r * 0.08, pl.x, pl.y, pl.r);
    pg.addColorStop(0, 'rgba(0,0,0,0.92)'); pg.addColorStop(0.6, 'rgba(0,0,0,0.5)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = pg; lx.beginPath(); lx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2); lx.fill();

    ctx.drawImage(lc, 0, 0);

    // colored glow pass (additive)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i];
      if (L.ref && L.ref.disabled) continue;
      if (!L.color) continue;
      const sx = L.x - cam.x, sy = L.y - cam.y;
      if (sx < -L.r - 30 || sy < -L.r - 30 || sx > viewW + L.r + 30 || sy > viewH + L.r + 30) continue;
      let k = 1;
      if (L.flicker) k = 0.8 + 0.2 * Math.sin(time * 8 + (L.phase || 0) * 2.7) * Math.sin(time * 4.7 + (L.phase || 0));
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, L.r * 0.9);
      const al = Math.min(0.5, (L.a || 0.6) * 0.34 * k) * Math.max(0.25, darkness);
      grad.addColorStop(0, 'rgba(' + L.color[0] + ',' + L.color[1] + ',' + L.color[2] + ',' + al + ')');
      grad.addColorStop(1, 'rgba(' + L.color[0] + ',' + L.color[1] + ',' + L.color[2] + ',0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(sx, sy, L.r * 0.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

  RPG.World = W;
})();
