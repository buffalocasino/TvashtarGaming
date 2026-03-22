<script>
  import { onMount, onDestroy } from 'svelte';
  import { Application, Assets, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
  import {
    config, elements, selection, game, selectElement,
    SYMBOLS, reelLanded, sprites, symbolMap, background, symAnimConfig,
    forcedNextGrid, turbo, uiAssets, uiLayout,
  } from './store.svelte.js';

  // ── Texture cache ─────────────────────────────────────────────
  const texCache = new Map(); // spriteId → Texture

  async function loadTex(spriteId) {
    if (texCache.has(spriteId)) return texCache.get(spriteId);
    const spr = sprites.find(s => s.id === spriteId);
    if (!spr) return null;
    try {
      // When BG was removed the src data-URL changed — unload stale PixiJS cache entry
      if (spr._bgRemoved) {
        texCache.delete(spriteId);
        spr._bgRemoved = false;
        try { await Assets.unload(spriteId); } catch { /* not cached yet — ignore */ }
      }
      // PixiJS 8: pass an aliased asset descriptor; src auto-detected as image/png
      Assets.add({ alias: spriteId, src: spr.src });
      const tex = await Assets.load(spriteId);
      texCache.set(spriteId, tex);
      return tex;
    } catch { return null; }
  }

  function getTexForSym(symId) {
    const sid = symbolMap[symId];
    if (!sid) return null;
    return texCache.get(sid) ?? null;
  }

  // ── DOM refs ──────────────────────────────────────────────────
  let wrapEl  = $state(null);
  let canvasEl = $state(null);

  // ── PixiJS app ────────────────────────────────────────────────
  let app = null;

  // ── Reel layout ───────────────────────────────────────────────
  const BUFFER = 2;

  // ── Per-reel animation state ──────────────────────────────────
  let speed       = [];
  let scrollOff   = [];
  let topSlot     = [];
  let reelSyms    = [];
  let wasSpinning = [];

  // ── PixiJS objects ────────────────────────────────────────────
  let uiLayer       = null; // Container for UI overlay sprites
  let uiSprites     = {};   // elId → Sprite
  let uiHandleGfx   = null; // Graphics for selection handles
  let selectedUIEl  = $state(null); // currently selected UI element id

  // SDK virtual reference space (matches Stake Engine Web SDK)
  const SDK_W = 1920, SDK_H = 1080;

  // Internal drag state (not reactive — updated on every pointer move)
  let uiDrag = null;
  // { type: 'move'|'nw'|'ne'|'sw'|'se'|'n'|'s'|'e'|'w'
  //   startCanvasX, startCanvasY, origX, origY, origW, origH, elId }

  let tiles       = [];   // [col][tileIdx] → { gfx, txt, cont, sprImg }
  let masks       = [];
  let bgGfx       = null;
  let bgSprite    = null; // background image sprite
  let frameGfx    = null;
  let winGfx      = null;
  let selGfx      = null;

  let prevSymIds  = [];
  let rafId       = null;

  // Speed constants — turbo multiplies these
  const SPIN_MAX_NORMAL = 22;
  const SPIN_MAX_TURBO  = 55;
  const ACCEL_NORMAL    = 3;
  const ACCEL_TURBO     = 12;
  const DECEL_NORMAL    = 1.5;
  const DECEL_TURBO     = 4;

  function SPIN_MAX() { return turbo.active ? SPIN_MAX_TURBO  : SPIN_MAX_NORMAL; }
  function ACCEL()    { return turbo.active ? ACCEL_TURBO     : ACCEL_NORMAL; }
  function DECEL()    { return turbo.active ? DECEL_TURBO     : DECEL_NORMAL; }

  // ── Per-tile win/anim state ───────────────────────────────────
  // [col][tileIdx]: { type:'win'|'bonus'|'near_miss'|'none', t:number, duration:number, loop:bool }
  let tileAnim    = [];
  // Track the last set of wins we animated to avoid re-triggering
  let lastWinSet  = '';
  let lastAnimState = 'idle';

  // ── Helpers ───────────────────────────────────────────────────
  function tileH()     { return config.cellH + config.gap; }
  function tileCount() { return config.rows + BUFFER * 2; }

  function reelX(c) {
    const totalW = config.cols * config.cellW + (config.cols - 1) * config.gap;
    const sx = (app.screen.width - totalW) / 2;
    return sx + c * (config.cellW + config.gap);
  }

  function reelYTop() {
    const totalH = config.rows * config.cellH + (config.rows - 1) * config.gap;
    return (app.screen.height - totalH) / 2;
  }

  function randomSym() {
    return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)].id;
  }

  // ── Draw tile gfx ─────────────────────────────────────────────
  function drawTile(gfx, symId) {
    const sym = SYMBOLS.find(s => s.id === symId) ?? SYMBOLS[0];
    const w = config.cellW, h = config.cellH;
    gfx.clear();
    gfx.roundRect(1, 1, w - 2, h - 2, 10);
    gfx.fill({ color: sym.color, alpha: 0.15 });
    gfx.roundRect(1, 1, w - 2, h - 2, 10);
    gfx.stroke({ color: sym.color, width: 1.5, alpha: 0.55 });
    gfx.roundRect(5, 5, w - 10, Math.min(22, h * 0.22), 4);
    gfx.fill({ color: 0xffffff, alpha: 0.05 });
    gfx.circle(w - 10, 10, 2.5);
    gfx.fill({ color: sym.color, alpha: 0.4 });
  }

  function makeTileStyle(symId) {
    const sym = SYMBOLS.find(s => s.id === symId) ?? SYMBOLS[0];
    return new TextStyle({
      fontFamily: "'Cascadia Code','Fira Code','Consolas',monospace",
      fontSize: Math.min(22, config.cellH * 0.24),
      fontWeight: '800',
      fill: sym.color,
      dropShadow: { color: 0x000000, blur: 6, distance: 0, alpha: 0.9 },
    });
  }

  function updateTileVisual(c, t, symId) {
    const tile = tiles[c]?.[t];
    if (!tile) return;
    const tex   = getTexForSym(symId);
    const sprId = symbolMap[symId] ?? null;
    const cacheKey = symId + '|' + (sprId ?? '');
    if (prevSymIds[c]?.[t] === cacheKey) return;
    prevSymIds[c][t] = cacheKey;

    const sym = SYMBOLS.find(s => s.id === symId) ?? SYMBOLS[0];
    const cw = config.cellW, ch = config.cellH;

    if (tex) {
      if (!tile.sprImg) {
        tile.sprImg = new Sprite();
        tile.sprImg.anchor.set(0.5, 0.5);
        tile.cont.addChild(tile.sprImg);
      }
      tile.sprImg.texture = tex;
      tile.sprImg.x = cw / 2;
      tile.sprImg.y = ch / 2;
      const pad = 6;
      const maxW = cw - pad * 2, maxH = ch - pad * 2;
      const aspect = tex.width / tex.height;
      if (aspect > 1) { tile.sprImg.width = maxW; tile.sprImg.height = maxW / aspect; }
      else            { tile.sprImg.height = maxH; tile.sprImg.width  = maxH * aspect; }
      tile.sprImg.visible = true;
      tile.gfx.clear();
      tile.gfx.roundRect(1, 1, cw - 2, ch - 2, 10);
      tile.gfx.fill({ color: sym.color, alpha: 0.08 });
      tile.gfx.roundRect(1, 1, cw - 2, ch - 2, 10);
      tile.gfx.stroke({ color: sym.color, width: 1.2, alpha: 0.35 });
      tile.txt.visible = false;
    } else {
      if (tile.sprImg) tile.sprImg.visible = false;
      tile.txt.visible = true;
      drawTile(tile.gfx, symId);
      tile.txt.text = sym.label;
      tile.txt.style.fill = sym.color;
    }
  }

  // ── Background image ──────────────────────────────────────────
  function getCurrentBgImageId() {
    const state = game.animState ?? 'idle';
    const stateImg = background.states[state]?.imageId;
    if (stateImg) return stateImg;
    return background.states['idle']?.imageId ?? null;
  }

  async function updateBgSprite() {
    if (!bgSprite || !app) return;
    const imgId = getCurrentBgImageId();
    if (!imgId) {
      bgSprite.visible = false;
      return;
    }
    const bgAlias = 'bg_' + imgId;
    let tex = texCache.get(bgAlias);
    if (!tex) {
      const spr = sprites.find(s => s.id === imgId);
      if (spr) {
        try {
          Assets.add({ alias: bgAlias, src: spr.src });
          tex = await Assets.load(bgAlias);
          texCache.set(bgAlias, tex);
        } catch { /* ignore */ }
      }
    }
    if (tex) {
      bgSprite.texture = tex;
      bgSprite.width = app.screen.width;
      bgSprite.height = app.screen.height;
      bgSprite.visible = true;
    } else {
      bgSprite.visible = false;
    }
  }

  // ── Build scene ───────────────────────────────────────────────
  function buildScene() {
    if (!app) return;
    app.stage.removeChildren();
    tiles = []; masks = []; prevSymIds = []; tileAnim = [];

    // Background gfx (color fill)
    bgGfx = new Graphics(); app.stage.addChild(bgGfx);
    // Background image sprite (on top of color, below frame)
    bgSprite = new Sprite(); bgSprite.visible = false; app.stage.addChild(bgSprite);
    frameGfx = new Graphics(); app.stage.addChild(frameGfx);

    const cols = config.cols, rows = config.rows;
    const TC   = tileCount();
    const th   = tileH();
    const cw   = config.cellW, ch = config.cellH;
    const ry   = reelYTop();

    for (let c = 0; c < cols; c++) {
      const rx = reelX(c);
      const rh = rows * ch + (rows - 1) * config.gap;

      const mask = new Graphics();
      mask.rect(rx, ry, cw, rh);
      mask.fill(0xffffff);
      app.stage.addChild(mask);
      masks[c] = mask;

      const reelCont = new Container();
      reelCont.mask = mask;
      app.stage.addChild(reelCont);

      tiles[c] = [];
      prevSymIds[c] = [];
      tileAnim[c] = [];

      for (let t = 0; t < TC; t++) {
        const symId = reelSyms[c]?.[t] ?? randomSym();
        const cont = new Container();
        cont.x = rx;
        cont.y = ry + (t - BUFFER) * th;
        cont.pivot.set(cw / 2, ch / 2);
        cont.position.set(rx + cw / 2, cont.y + ch / 2);

        const gfx = new Graphics();
        drawTile(gfx, symId);
        cont.addChild(gfx);

        const style = makeTileStyle(symId);
        const sym = SYMBOLS.find(s => s.id === symId) ?? SYMBOLS[0];
        const txt = new Text({ text: sym.label, style });
        txt.anchor.set(0.5, 0.5);
        txt.x = cw / 2;
        txt.y = ch / 2;
        cont.addChild(txt);

        const col = c, row = t - BUFFER;
        if (row >= 0 && row < rows) {
          cont.eventMode = 'static';
          cont.cursor = 'pointer';
          cont.on('pointerdown', () => selectElement(`cell_${col}_${row}`));
        }

        reelCont.addChild(cont);
        tiles[c][t] = { gfx, txt, cont };
        prevSymIds[c][t] = symId;
        tileAnim[c][t] = { type: 'none', t: 0, duration: 1, loop: false };
      }
    }

    winGfx = new Graphics(); app.stage.addChild(winGfx);
    selGfx = new Graphics(); app.stage.addChild(selGfx);

    // UI overlay layer sits above everything
    uiLayer = new Container(); app.stage.addChild(uiLayer);
    uiHandleGfx = new Graphics(); uiLayer.addChild(uiHandleGfx);

    // Click on stage background → deselect UI element
    app.stage.eventMode = 'static';
    app.stage.hitArea   = { contains: () => true };
    app.stage.on('pointerdown', (e) => {
      if (e.target === app.stage) {
        selectedUIEl = null;
        drawUIHandles();
      }
    });

    renderBgFrame();
    updateBgSprite();
  }

  // ── Background + frame ────────────────────────────────────────
  function renderBgFrame() {
    if (!bgGfx || !app) return;
    const W = app.screen.width, H = app.screen.height;
    const cols = config.cols, rows = config.rows;
    const cw = config.cellW, ch = config.cellH, gap = config.gap;
    const totalW = cols * cw + (cols - 1) * gap;
    const totalH = rows * ch + (rows - 1) * gap;
    const sx = (W - totalW) / 2, sy = (H - totalH) / 2;
    const pad = 22;

    // Color background
    const bgColor = parseInt(background.color.replace('#', ''), 16);
    bgGfx.clear();
    bgGfx.rect(0, 0, W, H);
    bgGfx.fill(bgColor);

    // Grid dots
    for (let gx = 30; gx < W; gx += 30) {
      for (let gy = 30; gy < H; gy += 30) {
        bgGfx.circle(gx, gy, 0.7);
        bgGfx.fill({ color: 0x4488ff, alpha: 0.06 });
      }
    }

    frameGfx.clear();
    frameGfx.roundRect(sx - pad - 6, sy - pad - 6, totalW + (pad + 6) * 2, totalH + (pad + 6) * 2, 18);
    frameGfx.fill({ color: 0x7b2fff, alpha: 0.06 });
    frameGfx.roundRect(sx - pad, sy - pad, totalW + pad * 2, totalH + pad * 2, 14);
    frameGfx.fill(0x13131e);
    frameGfx.roundRect(sx - pad, sy - pad, totalW + pad * 2, totalH + pad * 2, 14);
    frameGfx.stroke({ color: 0x252545, width: 1.5 });
    frameGfx.roundRect(sx - pad + 2, sy - pad + 2, totalW + pad * 2 - 4, 40, 12);
    frameGfx.fill({ color: 0xffffff, alpha: 0.025 });
    for (let c2 = 1; c2 < cols; c2++) {
      const lx = sx + c2 * (cw + gap) - gap / 2;
      frameGfx.moveTo(lx, sy - 8); frameGfx.lineTo(lx, sy + totalH + 8);
      frameGfx.stroke({ color: 0x1f1f38, width: 1, alpha: 0.8 });
    }
    frameGfx.rect(sx - pad + 1, sy + totalH + 6, totalW + pad * 2 - 2, 22);
    frameGfx.fill({ color: 0x0d0d20, alpha: 0.6 });
    for (const [cx2, cy2] of [
      [sx - pad + 8, sy - pad + 8], [sx + totalW + pad - 8, sy - pad + 8],
      [sx - pad + 8, sy + totalH + pad - 8], [sx + totalW + pad - 8, sy + totalH + pad - 8],
    ]) {
      frameGfx.circle(cx2, cy2, 5); frameGfx.fill(0x252545);
      frameGfx.circle(cx2, cy2, 2.5); frameGfx.fill(0x5555aa);
    }
  }

  // ── Win line overlay ──────────────────────────────────────────
  function renderWinLines() {
    if (!winGfx || !app) return;
    winGfx.clear();
    const cols = config.cols, rows = config.rows;
    const cw = config.cellW, ch = config.cellH, gap = config.gap;
    const totalW = cols * cw + (cols - 1) * gap;
    const sx = (app.screen.width - totalW) / 2;
    const ry = reelYTop();
    const th = tileH();

    for (const win of game.wins) {
      if (win.line < 0) continue; // scatter — no line draw
      const cy = ry + win.row * th + ch / 2;
      winGfx.rect(sx - 14, cy - ch / 2 + 2, totalW + 28, ch - 4);
      winGfx.fill({ color: 0xe94560, alpha: 0.10 });
      winGfx.moveTo(sx - 14, cy); winGfx.lineTo(sx + totalW + 14, cy);
      winGfx.stroke({ color: 0xe94560, width: 2, alpha: 0.85 });
      for (const endX of [sx - 14, sx + totalW + 14]) {
        winGfx.circle(endX, cy, 4);
        winGfx.fill({ color: 0xe94560, alpha: 0.9 });
      }
    }

    // Near-miss highlight
    if (game.nearMiss.length > 0 && !game.spinning) {
      for (const { col, row } of game.nearMiss) {
        const rx2 = reelX(col);
        const ry2 = ry + row * th;
        winGfx.roundRect(rx2 + 1, ry2 + 1, cw - 2, ch - 2, 8);
        winGfx.stroke({ color: 0xe94560, width: 1.5, alpha: 0.5 });
      }
    }
  }

  // ── Selection overlay ─────────────────────────────────────────
  function renderSelection() {
    if (!selGfx || !app) return;
    selGfx.clear();
    const sel = selection.id;
    if (!sel?.startsWith('cell_')) return;
    const [, c, r] = sel.split('_').map(Number);
    const rx2 = reelX(c);
    const ry2 = reelYTop() + r * tileH();
    selGfx.roundRect(rx2, ry2, config.cellW, config.cellH, 10);
    selGfx.stroke({ color: 0x00d4ff, width: 2, alpha: 0.9 });
    selGfx.roundRect(rx2, ry2, config.cellW, config.cellH, 10);
    selGfx.fill({ color: 0x00d4ff, alpha: 0.07 });
  }

  // ── Trigger tile animations ───────────────────────────────────
  function triggerTileAnimations() {
    const animState = game.animState;
    const wins      = game.wins;
    const nearMiss  = game.nearMiss;
    const TC        = tileCount();

    // Clear all
    for (let c = 0; c < config.cols; c++) {
      for (let t = 0; t < TC; t++) {
        if (tileAnim[c]?.[t]) tileAnim[c][t] = { type: 'none', t: 0, duration: 1, loop: false };
        const tile = tiles[c]?.[t];
        if (tile) { tile.cont.scale.set(1); }
      }
    }

    if (wins.length > 0) {
      const animType = (animState === 'big_win' || animState === 'bonus') ? animState : 'win';
      const cfg = symAnimConfig[animType] ?? symAnimConfig.win;
      const duration = cfg.duration / 1000;

      for (const win of wins) {
        if (win.line < 0) continue; // scatter — animate all visible scatter tiles
        for (const pos of win.positions) {
          // Find which tile index in the reel strip shows this row
          const visibleTileIdx = BUFFER + pos.row;
          if (tileAnim[pos.col]?.[visibleTileIdx]) {
            tileAnim[pos.col][visibleTileIdx] = { type: animType, t: 0, duration, loop: true, cfg };
          }
        }
      }

      // Also animate scatter wins
      if (wins.some(w => w.symbol === 'scatter')) {
        for (let c = 0; c < config.cols; c++) {
          for (let r = 0; r < config.rows; r++) {
            if (game.grid[c]?.[r] === 'scatter') {
              const ti = BUFFER + r;
              if (tileAnim[c]?.[ti]) {
                const cfg2 = symAnimConfig.bonus ?? symAnimConfig.win;
                tileAnim[c][ti] = { type: 'bonus', t: 0, duration: (cfg2.duration ?? 800) / 1000, loop: true, cfg: cfg2 };
              }
            }
          }
        }
      }
    } else if (nearMiss.length > 0) {
      const cfg = symAnimConfig.near_miss;
      const duration = (cfg?.duration ?? 400) / 1000;
      for (const { col, row } of nearMiss) {
        const ti = BUFFER + row;
        if (tileAnim[col]?.[ti]) {
          tileAnim[col][ti] = { type: 'near_miss', t: 0, duration, loop: false, cfg };
        }
      }
    }
  }

  // ── Apply per-tile animation in tick ──────────────────────────
  function applyTileAnim(c, t) {
    const anim = tileAnim[c]?.[t];
    const tile = tiles[c]?.[t];
    if (!tile || !anim || anim.type === 'none') {
      tile?.cont.scale.set(1);
      return;
    }

    const cfg = anim.cfg ?? symAnimConfig[anim.type] ?? {};
    const targetScale = cfg.scale ?? 1.2;
    const pulses = cfg.pulses ?? 3;

    anim.t += 1 / 60;
    const progress = anim.t / anim.duration;

    if (progress >= 1) {
      if (anim.loop) { anim.t = 0; }
      else {
        anim.type = 'none';
        tile.cont.scale.set(1);
        return;
      }
    }

    if (anim.type === 'near_miss') {
      // Horizontal shake
      const shake = Math.sin(progress * Math.PI * 8 * pulses) * 4 * (1 - progress);
      tile.cont.position.x += shake * 0.5;
      const s = 1 + Math.sin(progress * Math.PI) * (targetScale - 1) * 0.5;
      tile.cont.scale.set(s);
    } else {
      // Scale pulse (win / bonus / big_win)
      const phase = Math.sin(progress * Math.PI * 2 * pulses);
      const s = 1 + phase * (targetScale - 1);
      tile.cont.scale.set(Math.max(0.85, s));
    }
  }

  // ── Init reel data ────────────────────────────────────────────
  function initReels() {
    const cols = config.cols, TC = tileCount();
    speed = Array(cols).fill(0);
    scrollOff = Array(cols).fill(0);
    topSlot = Array(cols).fill(0);
    wasSpinning = Array(cols).fill(false);
    reelSyms = Array.from({ length: cols }, () =>
      Array.from({ length: TC }, () => randomSym())
    );
  }

  // ── Main tick ─────────────────────────────────────────────────
  function tick() {
    rafId = requestAnimationFrame(tick);
    if (!app) return;

    const cols = config.cols, TC = tileCount();
    const th = tileH(), cw = config.cellW, ch = config.cellH;
    const ry = reelYTop();

    for (let c = 0; c < cols; c++) {
      const spinning = game.spinning && !game.stoppedReels[c];

      if (spinning) {
        speed[c] = Math.min(speed[c] + ACCEL(), SPIN_MAX());
      } else if (speed[c] > 0) {
        speed[c] = Math.max(0, speed[c] - DECEL());
        if (speed[c] === 0) {
          scrollOff[c] = 0;

          // ── Apply forced grid if active ──────────────────────
          if (forcedNextGrid.active && forcedNextGrid.grid?.[c]) {
            const forced = forcedNextGrid.grid[c];
            for (let r = 0; r < config.rows; r++) {
              const slot = (topSlot[c] + BUFFER + r) % TC;
              reelSyms[c][slot] = forced[r] ?? reelSyms[c][slot];
              if (prevSymIds[c]) prevSymIds[c][BUFFER + r] = '';  // force redraw
            }
          }

          const landed = [];
          for (let r = 0; r < config.rows; r++) {
            const slot = (topSlot[c] + BUFFER + r) % TC;
            landed.push(reelSyms[c][slot]);
          }
          reelLanded(c, landed);
        }
      }

      scrollOff[c] += speed[c];

      while (scrollOff[c] >= th) {
        scrollOff[c] -= th;
        topSlot[c] = (topSlot[c] - 1 + TC) % TC;
        if (spinning) reelSyms[c][topSlot[c]] = randomSym();
      }

      const rx2 = reelX(c);
      for (let t = 0; t < TC; t++) {
        const slot  = (topSlot[c] + t) % TC;
        const symId = reelSyms[c][slot];
        const tileY = ry + (t - BUFFER) * th + scrollOff[c];

        const tile = tiles[c]?.[t];
        if (!tile) continue;

        // Base position
        tile.cont.pivot.set(cw / 2, ch / 2);
        tile.cont.position.set(rx2 + cw / 2, tileY + ch / 2);

        updateTileVisual(c, t, symId);
        applyTileAnim(c, t);
      }

      // Mask
      if (masks[c]) {
        masks[c].clear();
        masks[c].rect(rx2, ry, cw, config.rows * ch + (config.rows - 1) * config.gap);
        masks[c].fill(0xffffff);
      }
    }

    renderWinLines();
    renderSelection();
  }

  // ── React: spin start — reinit symbols ───────────────────────
  $effect(() => {
    const spinning = game.spinning;
    if (spinning && !wasSpinning.every(Boolean)) {
      for (let c = 0; c < config.cols; c++) {
        const TC = tileCount();
        for (let t = 0; t < TC; t++) {
          reelSyms[c][t] = randomSym();
          prevSymIds[c][t] = '';
        }
        wasSpinning[c] = true;
      }
    }
    if (!spinning) wasSpinning = Array(config.cols).fill(false);
  });

  // ── React: trigger animations on win/animState change ─────────
  $effect(() => {
    const animState = game.animState;
    const wins      = game.wins;
    const spinning  = game.spinning;
    const winKey    = wins.map(w => `${w.symbol}_${w.count}`).join(',');

    if (!spinning && (winKey !== lastWinSet || animState !== lastAnimState)) {
      lastWinSet = winKey;
      lastAnimState = animState;
      triggerTileAnimations();
    }
    if (spinning) {
      // Clear all animations while spinning
      const TC = tileCount();
      for (let c = 0; c < config.cols; c++) {
        for (let t = 0; t < TC; t++) {
          if (tileAnim[c]?.[t]) tileAnim[c][t] = { type: 'none', t: 0, duration: 1, loop: false };
          const tile = tiles[c]?.[t];
          if (tile) tile.cont.scale.set(1);
        }
      }
      lastWinSet = '';
    }
  });

  // ── React: symbolMap changes → reload textures ───────────────
  $effect(() => {
    for (const sym of SYMBOLS) { const _ = symbolMap[sym.id]; }
    let anyPending = false;
    for (const sym of SYMBOLS) {
      const sid = symbolMap[sym.id];
      if (sid && !texCache.has(sid)) {
        anyPending = true;
        loadTex(sid).then(() => {
          for (let c = 0; c < (prevSymIds?.length ?? 0); c++) {
            for (let t = 0; t < (prevSymIds[c]?.length ?? 0); t++) {
              if (prevSymIds[c][t]?.startsWith(sym.id)) prevSymIds[c][t] = '';
            }
          }
        });
      } else if (!sid) {
        for (let c = 0; c < (prevSymIds?.length ?? 0); c++) {
          for (let t = 0; t < (prevSymIds[c]?.length ?? 0); t++) {
            if (prevSymIds[c][t]?.startsWith(sym.id)) prevSymIds[c][t] = '';
          }
        }
      }
    }
    if (!anyPending) {
      for (let c = 0; c < (prevSymIds?.length ?? 0); c++) {
        if (prevSymIds[c]) prevSymIds[c].fill('');
      }
    }
  });

  // ── React: background state change ────────────────────────────
  $effect(() => {
    const _animState = game.animState;
    const _bgStates = JSON.stringify(background.states);
    const _bgColor  = background.color;
    updateBgSprite();
    if (bgGfx) renderBgFrame();
  });

  // ── React: UI overlay layer ────────────────────────────────────
  $effect(() => {
    // Track all uiAssets + uiLayout changes
    const _assets  = JSON.stringify(uiAssets);
    const _layouts = JSON.stringify(uiLayout);
    if (!uiLayer || !app) return;
    updateUILayer();
  });

  async function updateUILayer() {
    if (!uiLayer || !app) return;
    const cw = app.screen.width;
    const ch = app.screen.height;
    // Uniform scale from SDK virtual space to actual canvas pixels
    const scale = Math.min(cw / SDK_W, ch / SDK_H);

    for (const [elId, spriteId] of Object.entries(uiAssets)) {
      const layout = uiLayout[elId];
      if (!layout) continue;

      // Load texture (alias-based, PixiJS 8 pattern)
      let tex = texCache.get('ui_' + spriteId);
      if (!tex) {
        const spr = sprites.find(s => s.id === spriteId);
        if (!spr) continue;
        try {
          Assets.add({ alias: 'ui_' + spriteId, src: spr.src });
          tex = await Assets.load('ui_' + spriteId);
          texCache.set('ui_' + spriteId, tex);
        } catch { continue; }
      }

      // Create or reuse the Sprite
      let overlay = uiSprites[elId];
      if (!overlay || overlay.destroyed) {
        overlay = new Sprite(tex);
        overlay.anchor.set(0.5, 0.5);
        overlay.eventMode = 'static';
        overlay.cursor    = 'move';
        overlay.on('pointerdown', (e) => onUIPointerDown(e, elId));
        uiLayer.addChild(overlay);
        uiSprites[elId] = overlay;
      } else {
        overlay.texture = tex;
      }

      // Scale SDK virtual dimensions → canvas pixels
      overlay.x       = (layout.x / 100) * cw;
      overlay.y       = (layout.y / 100) * ch;
      overlay.width   = layout.w * scale;
      overlay.height  = layout.h * scale;
      overlay.alpha   = layout.opacity;
      overlay.visible = layout.visible;
    }

    // Remove sprites whose asset was unassigned
    for (const elId of Object.keys(uiSprites)) {
      if (!uiAssets[elId]) {
        if (selectedUIEl === elId) selectedUIEl = null;
        uiSprites[elId]?.destroy();
        delete uiSprites[elId];
      }
    }

    drawUIHandles();
  }

  // ── UI element selection & drag ────────────────────────────────
  const HANDLE_R = 5; // handle half-size px

  function onUIPointerDown(e, elId) {
    e.stopPropagation();
    selectedUIEl = elId;
    // Also surface to inspector
    selectElement('ui_' + elId);
    drawUIHandles();

    const overlay = uiSprites[elId];
    if (!overlay) return;
    const cw = app.screen.width, ch = app.screen.height;
    const scale = Math.min(cw / SDK_W, ch / SDK_H);
    const layout = uiLayout[elId];
    const gp = e.global;

    // Hit-test handles first
    const handle = hitTestUIHandle(gp.x, gp.y, overlay);
    uiDrag = {
      type:         handle ?? 'move',
      startCanvasX: gp.x,
      startCanvasY: gp.y,
      origX:        layout.x,
      origY:        layout.y,
      origW:        layout.w,
      origH:        layout.h,
      scale,
      elId,
    };

    app.stage.on('pointermove',    onUIPointerMove);
    app.stage.on('pointerup',      onUIPointerUp);
    app.stage.on('pointerupoutside', onUIPointerUp);
  }

  function hitTestUIHandle(px, py, overlay) {
    const HS = HANDLE_R + 4;
    const hw = overlay.width / 2, hh = overlay.height / 2;
    const pts = {
      nw: [overlay.x - hw, overlay.y - hh], n: [overlay.x, overlay.y - hh], ne: [overlay.x + hw, overlay.y - hh],
      w:  [overlay.x - hw, overlay.y],                                        e: [overlay.x + hw, overlay.y],
      sw: [overlay.x - hw, overlay.y + hh], s: [overlay.x, overlay.y + hh],  se: [overlay.x + hw, overlay.y + hh],
    };
    for (const [id, [hx, hy]] of Object.entries(pts)) {
      if (Math.abs(px - hx) <= HS && Math.abs(py - hy) <= HS) return id;
    }
    return null;
  }

  function onUIPointerMove(e) {
    if (!uiDrag) return;
    const { type, startCanvasX, startCanvasY, origX, origY, origW, origH, scale, elId } = uiDrag;
    const layout = uiLayout[elId];
    if (!layout) return;
    const cw = app.screen.width, ch = app.screen.height;
    const dx = e.global.x - startCanvasX;
    const dy = e.global.y - startCanvasY;

    if (type === 'move') {
      layout.x = Math.max(0, Math.min(100, origX + (dx / cw) * 100));
      layout.y = Math.max(0, Math.min(100, origY + (dy / ch) * 100));
    } else {
      // Convert canvas-pixel delta → SDK virtual px
      const dvx = dx / scale, dvy = dy / scale;
      if (type === 'se') { layout.w = Math.max(10, origW + dvx); layout.h = Math.max(10, origH + dvy); }
      if (type === 'sw') { layout.w = Math.max(10, origW - dvx); layout.h = Math.max(10, origH + dvy); layout.x = origX + (dx / cw) * 100 / 2; }
      if (type === 'ne') { layout.w = Math.max(10, origW + dvx); layout.h = Math.max(10, origH - dvy); layout.y = origY + (dy / ch) * 100 / 2; }
      if (type === 'nw') { layout.w = Math.max(10, origW - dvx); layout.h = Math.max(10, origH - dvy); layout.x = origX + (dx / cw) * 100 / 2; layout.y = origY + (dy / ch) * 100 / 2; }
      if (type === 'e')  { layout.w = Math.max(10, origW + dvx); }
      if (type === 'w')  { layout.w = Math.max(10, origW - dvx); layout.x = origX + (dx / cw) * 100 / 2; }
      if (type === 's')  { layout.h = Math.max(10, origH + dvy); }
      if (type === 'n')  { layout.h = Math.max(10, origH - dvy); layout.y = origY + (dy / ch) * 100 / 2; }
    }
    updateUILayer();
  }

  function onUIPointerUp() {
    uiDrag = null;
    app.stage.off('pointermove',    onUIPointerMove);
    app.stage.off('pointerup',      onUIPointerUp);
    app.stage.off('pointerupoutside', onUIPointerUp);
  }

  // ── Draw selection handles ─────────────────────────────────────
  function drawUIHandles() {
    if (!uiHandleGfx) return;
    uiHandleGfx.clear();
    if (!selectedUIEl) return;
    const overlay = uiSprites[selectedUIEl];
    if (!overlay || !overlay.visible) return;

    const hw = overlay.width / 2, hh = overlay.height / 2;
    const x0 = overlay.x - hw, y0 = overlay.y - hh;
    const x1 = overlay.x + hw, y1 = overlay.y + hh;

    // Selection rect
    uiHandleGfx.setStrokeStyle({ width: 1.5, color: 0x00d4ff });
    uiHandleGfx.rect(x0, y0, x1 - x0, y1 - y0);
    uiHandleGfx.stroke();

    // 8 handles
    const pts = [
      [x0, y0], [overlay.x, y0], [x1, y0],
      [x0, overlay.y],            [x1, overlay.y],
      [x0, y1], [overlay.x, y1], [x1, y1],
    ];
    for (const [hx, hy] of pts) {
      uiHandleGfx.setFillStyle({ color: 0x00d4ff });
      uiHandleGfx.setStrokeStyle({ width: 1, color: 0x000e1a });
      uiHandleGfx.rect(hx - HANDLE_R, hy - HANDLE_R, HANDLE_R * 2, HANDLE_R * 2);
      uiHandleGfx.fill();
      uiHandleGfx.stroke();
    }
  }

  // ── Resize ────────────────────────────────────────────────────
  function onResize() {
    if (!app || !wrapEl) return;
    app.renderer.resize(wrapEl.clientWidth, wrapEl.clientHeight);
    renderBgFrame();
    if (bgSprite?.visible) {
      bgSprite.width  = app.screen.width;
      bgSprite.height = app.screen.height;
    }
    updateUILayer();
  }

  // ── Mount ─────────────────────────────────────────────────────
  onMount(async () => {
    app = new Application();
    await app.init({
      canvas: canvasEl,
      width: wrapEl.clientWidth,
      height: wrapEl.clientHeight,
      backgroundColor: 0x0d0d14,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    initReels();
    buildScene();
    const ro = new ResizeObserver(onResize);
    ro.observe(wrapEl);
    rafId = requestAnimationFrame(tick);
    return () => {
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      app?.destroy(false);
      app = null;
    };
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    app?.destroy(false);
    app = null;
  });
</script>

<div class="canvas-wrap" bind:this={wrapEl}>
  <canvas bind:this={canvasEl}></canvas>
</div>

<style>
  .canvas-wrap {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #0d0d14;
  }
  canvas { display: block; width: 100%; height: 100%; }
</style>
