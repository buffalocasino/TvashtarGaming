<script>
  import { onMount } from 'svelte';
  import { timeline, game, config, SYMBOLS, ui, symAnimConfig } from './store.svelte.js';

  let canvasEl = $state(null);
  let wrapEl   = $state(null);
  let ctx      = null;
  let dpr      = 1;
  let dragging = false;

  // Which track group to show
  let trackMode = $state('spin'); // 'spin' | 'anims'

  const REEL_STOP_DELAYS = $derived(
    Array.from({ length: config.cols }, (_, i) => 700 + i * 380)
  );
  const TOTAL_SPIN_MS = $derived(REEL_STOP_DELAYS[REEL_STOP_DELAYS.length - 1] + 400);

  function msToFrame(ms) {
    return Math.round((ms / TOTAL_SPIN_MS) * timeline.duration);
  }

  const REEL_COLORS = ['#e94560', '#7b2fff', '#4488ff', '#44cc88', '#f0a500', '#ff6b9d', '#00d4ff'];

  const ANIM_TRACKS = [
    { id: 'win',       label: 'Win Anim',       color: '#f0a500' },
    { id: 'big_win',   label: 'Big Win',         color: '#aa44ff' },
    { id: 'bonus',     label: 'Bonus',           color: '#44ff88' },
    { id: 'near_miss', label: 'Near Miss',       color: '#e94560' },
    { id: 'idle',      label: 'Idle (BG loop)',  color: '#4488ff' },
  ];

  // ── Draw ─────────────────────────────────────────────────────
  function draw() {
    if (!ctx || !canvasEl) return;
    const W = canvasEl.width / dpr;
    const H = canvasEl.height / dpr;
    ctx.clearRect(0, 0, W * dpr, H * dpr);
    ctx.save();
    ctx.scale(dpr, dpr);

    const LABEL_W = 80;
    const RULER_H = 18;
    const TRACK_H = 22;

    ctx.fillStyle = '#0d0d14';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#13131e';
    ctx.fillRect(0, 0, LABEL_W, H);
    ctx.strokeStyle = '#252540';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(LABEL_W, 0); ctx.lineTo(LABEL_W, H);
    ctx.stroke();

    // Ruler
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(LABEL_W, 0, W - LABEL_W, RULER_H);
    ctx.strokeStyle = '#252540';
    ctx.beginPath();
    ctx.moveTo(LABEL_W, RULER_H); ctx.lineTo(W, RULER_H);
    ctx.stroke();

    const trackW = W - LABEL_W;
    const frames = timeline.duration;

    for (let f = 0; f <= frames; f += 4) {
      const fx = LABEL_W + (f / frames) * trackW;
      const major = f % 16 === 0;
      ctx.strokeStyle = major ? '#2e2e50' : '#1f1f38';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fx, RULER_H); ctx.lineTo(fx, H);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#4a4a70';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(f, fx, RULER_H - 4);
      }
    }

    if (trackMode === 'spin') {
      drawSpinTracks(ctx, W, H, LABEL_W, RULER_H, TRACK_H, trackW, frames);
    } else {
      drawAnimTracks(ctx, W, H, LABEL_W, RULER_H, TRACK_H, trackW, frames);
    }

    // Playhead
    const pfX = LABEL_W + (timeline.currentFrame / frames) * trackW;
    ctx.strokeStyle = '#e94560';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(pfX, 0); ctx.lineTo(pfX, H);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#e94560';
    ctx.beginPath();
    ctx.moveTo(pfX - 5, 0); ctx.lineTo(pfX + 5, 0);
    ctx.lineTo(pfX + 5, 12); ctx.lineTo(pfX, 17); ctx.lineTo(pfX - 5, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e94560';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(Math.floor(timeline.currentFrame), pfX, 10);

    ctx.restore();
  }

  function drawSpinTracks(ctx, W, H, LABEL_W, RULER_H, TRACK_H, trackW, frames) {
    for (let t = 0; t < config.cols; t++) {
      const ty = RULER_H + t * TRACK_H;
      const col = REEL_COLORS[t % REEL_COLORS.length];
      ctx.fillStyle = t % 2 === 0 ? '#13131e' : '#111119';
      ctx.fillRect(LABEL_W, ty, trackW, TRACK_H);
      ctx.fillStyle = col;
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`Reel ${t + 1}`, 8, ty + TRACK_H / 2 + 4);

      drawKeyframe(ctx, LABEL_W + 0, ty + TRACK_H / 2, col, 0.5);
      const stopFrame = msToFrame(REEL_STOP_DELAYS[t]);
      const kfX = LABEL_W + (stopFrame / frames) * trackW;
      drawKeyframe(ctx, kfX, ty + TRACK_H / 2, col, 1);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(LABEL_W + 2, ty + TRACK_H / 2); ctx.lineTo(kfX, ty + TRACK_H / 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.font = '8px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${REEL_STOP_DELAYS[t]}ms`, kfX + 5, ty + TRACK_H / 2 + 3);
    }

    // Win eval track
    const winTy = RULER_H + config.cols * TRACK_H;
    ctx.fillStyle = '#11111a';
    ctx.fillRect(LABEL_W, winTy, trackW, TRACK_H);
    ctx.fillStyle = '#f0a500';
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('Win Eval', 8, winTy + TRACK_H / 2 + 4);
    const winFrame = msToFrame(TOTAL_SPIN_MS);
    const winX = LABEL_W + Math.min(winFrame / frames, 0.99) * trackW;
    drawKeyframe(ctx, winX, winTy + TRACK_H / 2, '#f0a500', 1);

    // Spin state indicators
    if (game.spinning) {
      ctx.strokeStyle = '#e94560';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.25;
      const spinEndX = LABEL_W + (msToFrame(TOTAL_SPIN_MS) / frames) * trackW;
      ctx.fillStyle = '#e94560';
      ctx.fillRect(LABEL_W, RULER_H, spinEndX - LABEL_W, config.cols * TRACK_H + TRACK_H);
      ctx.globalAlpha = 1;
    }
  }

  function drawAnimTracks(ctx, W, H, LABEL_W, RULER_H, TRACK_H, trackW, frames) {
    for (let i = 0; i < ANIM_TRACKS.length; i++) {
      const tr = ANIM_TRACKS[i];
      const ty = RULER_H + i * TRACK_H;
      const cfg = symAnimConfig[tr.id];
      const enabled = cfg?.enabled ?? false;

      ctx.fillStyle = i % 2 === 0 ? '#13131e' : '#111119';
      ctx.fillRect(LABEL_W, ty, trackW, TRACK_H);

      // Enabled indicator
      ctx.fillStyle = enabled ? tr.color : '#333355';
      ctx.beginPath();
      ctx.arc(6, ty + TRACK_H / 2, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = enabled ? tr.color : '#555577';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(tr.label, 16, ty + TRACK_H / 2 + 4);

      if (!enabled || !cfg) continue;

      // Draw duration bar
      const durFrames = Math.round((cfg.duration / 1000) * timeline.fps);
      const barW = Math.max(6, (durFrames / frames) * trackW);
      ctx.fillStyle = tr.color;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(LABEL_W + 2, ty + 4, barW, TRACK_H - 8);
      ctx.globalAlpha = 1;

      // Pulse count dots
      const pulses = cfg.pulses ?? 2;
      for (let p = 0; p <= pulses; p++) {
        const px = LABEL_W + 2 + (p / pulses) * barW;
        drawKeyframe(ctx, px, ty + TRACK_H / 2, tr.color, p === 0 || p === pulses ? 1 : 0.6);
      }

      // Scale label
      ctx.fillStyle = tr.color;
      ctx.font = '8px monospace';
      ctx.textAlign = 'left';
      ctx.globalAlpha = 0.7;
      ctx.fillText(`×${cfg.scale?.toFixed(2)} · ${cfg.duration}ms`, LABEL_W + barW + 6, ty + TRACK_H / 2 + 3);
      ctx.globalAlpha = 1;

      // Active highlight if current state matches
      if (game.animState === tr.id) {
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.5;
        ctx.strokeRect(LABEL_W, ty, trackW, TRACK_H);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawKeyframe(ctx, x, y, color, alpha = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fillRect(-4, -4, 8, 8);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(-4, -4, 8, 8);
    ctx.restore();
  }

  // ── Interaction ───────────────────────────────────────────────
  function getFrameFromEvent(e) {
    const rect = canvasEl.getBoundingClientRect();
    const LABEL_W = 80;
    const x = e.clientX - rect.left - LABEL_W;
    const trackW = rect.width - LABEL_W;
    return Math.max(0, Math.min(timeline.duration, Math.round((x / trackW) * timeline.duration)));
  }

  function onPointerDown(e) {
    dragging = true;
    timeline.currentFrame = getFrameFromEvent(e);
    canvasEl.setPointerCapture(e.pointerId);
    draw();
  }
  function onPointerMove(e) { if (!dragging) return; timeline.currentFrame = getFrameFromEvent(e); draw(); }
  function onPointerUp() { dragging = false; }

  // ── Playback ──────────────────────────────────────────────────
  let rafId = null, lastT = 0;
  function tick(t) {
    if (!timeline.playing) return;
    const dt = t - lastT; lastT = t;
    timeline.currentFrame = (timeline.currentFrame + dt * timeline.fps / 1000) % (timeline.duration + 1);
    draw();
    rafId = requestAnimationFrame(tick);
  }
  function togglePlay() {
    timeline.playing = !timeline.playing;
    if (timeline.playing) { lastT = performance.now(); rafId = requestAnimationFrame(tick); }
    else { if (rafId) cancelAnimationFrame(rafId); }
  }
  function stop() {
    timeline.playing = false;
    timeline.currentFrame = 0;
    if (rafId) cancelAnimationFrame(rafId);
    draw();
  }

  onMount(() => {
    dpr = window.devicePixelRatio || 1;
    ctx = canvasEl.getContext('2d');
    const ro = new ResizeObserver(() => {
      if (!wrapEl) return;
      canvasEl.width  = wrapEl.clientWidth * dpr;
      canvasEl.height = wrapEl.clientHeight * dpr;
      canvasEl.style.width  = wrapEl.clientWidth + 'px';
      canvasEl.style.height = wrapEl.clientHeight + 'px';
      draw();
    });
    ro.observe(wrapEl);
    return () => { ro.disconnect(); if (rafId) cancelAnimationFrame(rafId); };
  });

  $effect(() => {
    timeline.currentFrame;
    game.spinning;
    game.wins;
    game.animState;
    config.cols;
    trackMode;
    draw();
  });
</script>

<div class="timeline-wrap" bind:this={wrapEl}>
  <!-- Toolbar -->
  <div class="tl-toolbar">
    <button class="tl-btn" onclick={stop} title="Stop / Rewind">⏮</button>
    <button class="tl-btn" onclick={togglePlay} title="Play / Pause">
      {timeline.playing ? '⏸' : '▶'}
    </button>

    <div class="tl-divider"></div>

    <!-- Track mode selector -->
    <button class="mode-btn" class:active={trackMode === 'spin'} onclick={() => trackMode = 'spin'}>Spin</button>
    <button class="mode-btn" class:active={trackMode === 'anims'} onclick={() => trackMode = 'anims'}>Anim States</button>

    <div class="tl-divider"></div>

    <span class="tl-label">Frame</span>
    <span class="tl-val">{Math.floor(timeline.currentFrame)}</span>

    <div class="tl-divider"></div>

    <span class="tl-label">Duration</span>
    <input type="number" class="tl-input" value={timeline.duration} min="30" max="600" step="10"
      oninput={(e) => { timeline.duration = +e.target.value; draw(); }} />

    <span class="tl-label">FPS</span>
    <input type="number" class="tl-input" value={timeline.fps} min="12" max="60" step="1"
      oninput={(e) => { timeline.fps = +e.target.value; }} />

    <div class="tl-divider"></div>

    {#if game.spinning}
      <span class="spin-indicator">● SPINNING</span>
    {:else if game.animState && game.animState !== 'idle'}
      <span class="anim-indicator" style="color: {trackMode === 'anims' ? '#44ff88' : 'var(--gold)'}">
        ● {game.animState.toUpperCase().replace('_', ' ')}
      </span>
    {/if}

    {#if game.wins.length > 0 && !game.spinning}
      <span class="win-indicator">★ {game.wins.length} LINE{game.wins.length > 1 ? 'S' : ''}</span>
    {/if}

    <!-- Minimize toggle -->
    <button
      class="tl-btn collapse-btn"
      title={ui.timelineCollapsed ? 'Expand timeline' : 'Collapse timeline'}
      onclick={() => { ui.timelineCollapsed = !ui.timelineCollapsed; }}
    >{ui.timelineCollapsed ? '▲' : '▼'}</button>
  </div>

  <!-- Canvas (hidden when collapsed) -->
  {#if !ui.timelineCollapsed}
    <canvas
      bind:this={canvasEl}
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      style="display:block; cursor:col-resize;"
    ></canvas>
  {/if}
</div>

<style>
  .timeline-wrap {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--panel);
    overflow: hidden;
  }

  .tl-toolbar {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border-bottom: 1px solid var(--border);
    background: var(--panel2);
    flex-shrink: 0;
    height: 32px;
    overflow: hidden;
  }

  .tl-btn {
    background: none;
    border: 1px solid var(--border2);
    padding: 2px 7px;
    font-size: 12px;
    cursor: pointer;
    border-radius: var(--radius);
    color: var(--text);
    line-height: 1;
    flex-shrink: 0;
  }
  .tl-btn:hover { background: var(--panel3); border-color: var(--blue); }

  .mode-btn {
    padding: 2px 7px;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    background: none;
    border: 1px solid var(--border2);
    border-radius: var(--radius);
    color: var(--text2);
    cursor: pointer;
    flex-shrink: 0;
  }
  .mode-btn:hover { color: var(--text); background: var(--panel3); }
  .mode-btn.active { color: var(--blue); border-color: var(--blue); background: rgba(68,136,255,0.1); }

  .tl-divider { width: 1px; height: 16px; background: var(--border); margin: 0 1px; flex-shrink: 0; }

  .tl-label { font-size: 9px; color: var(--text2); text-transform: uppercase; letter-spacing: 0.5px; white-space: nowrap; }
  .tl-val   { font-size: 11px; color: var(--cyan); min-width: 28px; text-align: right; flex-shrink: 0; }

  .tl-input {
    width: 44px;
    background: var(--bg);
    border: 1px solid var(--border2);
    border-radius: var(--radius);
    color: var(--text);
    font-family: var(--mono);
    font-size: 11px;
    padding: 1px 4px;
    outline: none;
    flex-shrink: 0;
  }

  .spin-indicator  { font-size: 10px; color: var(--accent); animation: blink 0.8s infinite; margin-left: auto; white-space: nowrap; flex-shrink: 0; }
  .win-indicator   { font-size: 10px; color: var(--gold); font-weight: 700; margin-left: auto; white-space: nowrap; flex-shrink: 0; }
  .anim-indicator  { font-size: 10px; font-weight: 700; margin-left: auto; white-space: nowrap; flex-shrink: 0; }

  .collapse-btn { margin-left: auto; flex-shrink: 0; }

  @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0.3} }

  canvas { flex: 1; min-height: 0; }
</style>
