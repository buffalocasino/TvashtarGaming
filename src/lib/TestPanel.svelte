<script>
  import {
    SYMBOLS, game, config, freeSpin, autoSpin, winHistory,
    turbo, forcedNextGrid,
    startSpin, startAutoSpin, stopAutoSpin,
    triggerFreeSpins, endFreeSpins,
    setForcedGrid, clearForcedGrid,
  } from './store.svelte.js';

  // ── Force grid state ──────────────────────────────────────────
  // Editable grid — [col][row]
  let editGrid = $state(
    Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => 'seven'))
  );
  let forceEnabled = $state(false);

  // ── Presets ───────────────────────────────────────────────────
  const PRESETS = [
    { label: '3× Scatter', icon: '🎰',
      build: (c, r) => {
        const g = randomGrid();
        g[1][1] = 'scatter'; g[2][1] = 'scatter'; g[3][1] = 'scatter';
        return g;
      }
    },
    { label: '4× Scatter', icon: '🎰',
      build: () => {
        const g = randomGrid();
        g[0][1] = 'scatter'; g[1][1] = 'scatter'; g[3][1] = 'scatter'; g[4][1] = 'scatter';
        return g;
      }
    },
    { label: '5× Scatter', icon: '🎰',
      build: () => {
        const g = randomGrid();
        for (let c = 0; c < 5; c++) g[c][1] = 'scatter';
        return g;
      }
    },
    { label: '5× WILD', icon: '⚡',
      build: () => Array.from({ length: 5 }, () => Array(3).fill('wild'))
    },
    { label: '5× SEVEN', icon: '7️⃣',
      build: () => {
        const g = randomGrid();
        for (let c = 0; c < 5; c++) g[c][1] = 'seven';
        return g;
      }
    },
    { label: 'Near Miss', icon: '😬',
      build: () => {
        const g = randomGrid();
        for (let c = 0; c < 4; c++) g[c][1] = 'diamond';
        g[4][1] = 'cherry'; // miss on last reel
        return g;
      }
    },
    { label: 'Big Win', icon: '💰',
      build: () => {
        const g = randomGrid();
        for (let c = 0; c < 5; c++) g[c][1] = 'seven';
        for (let c = 0; c < 5; c++) g[c][0] = 'coin';
        for (let c = 0; c < 5; c++) g[c][2] = 'bell';
        return g;
      }
    },
    { label: 'Random', icon: '🎲',
      build: () => randomGrid()
    },
  ];

  function randomGrid() {
    return Array.from({ length: config.cols }, () =>
      Array.from({ length: config.rows }, () =>
        SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)].id
      )
    );
  }

  function applyPreset(preset) {
    const g = preset.build();
    // Resize to current config dimensions
    editGrid = Array.from({ length: config.cols }, (_, c) =>
      Array.from({ length: config.rows }, (_, r) => g[c]?.[r] ?? 'seven')
    );
    forceEnabled = true;
  }

  function syncForce() {
    if (forceEnabled) {
      setForcedGrid(editGrid);
    } else {
      clearForcedGrid();
    }
  }

  $effect(() => {
    if (forceEnabled) setForcedGrid(editGrid);
    else clearForcedGrid();
  });

  // Resize editGrid when config changes
  $effect(() => {
    const cols = config.cols, rows = config.rows;
    const newGrid = Array.from({ length: cols }, (_, c) =>
      Array.from({ length: rows }, (_, r) => editGrid[c]?.[r] ?? 'seven')
    );
    editGrid = newGrid;
  });

  // ── Free spins config ─────────────────────────────────────────
  let fsCount      = $state(10);
  let fsMultiplier = $state(2);

  // ── Auto-spin config ──────────────────────────────────────────
  let autoCount  = $state(100);
  let autoDelay  = $state(200);

  const AUTO_PRESETS = [10, 50, 100, 500, 1000];

  // ── Derived stats ─────────────────────────────────────────────
  const simRTP = $derived(
    autoSpin.stats.totalBet > 0
      ? ((autoSpin.stats.totalWon / autoSpin.stats.totalBet) * 100).toFixed(1)
      : '—'
  );
  const hitRate = $derived(
    autoSpin.stats.spins > 0
      ? ((autoSpin.stats.hits / autoSpin.stats.spins) * 100).toFixed(1)
      : '—'
  );
  const avgWin = $derived(
    autoSpin.stats.hits > 0
      ? (autoSpin.stats.totalWon / autoSpin.stats.hits).toFixed(1)
      : '—'
  );

  function doAutoSpin() {
    if (autoSpin.active) { stopAutoSpin(); return; }
    startAutoSpin(autoCount, turbo.active ? 50 : autoDelay);
    if (!game.spinning) startSpin();
  }

  const COL_COLORS = ['#e94560', '#7b2fff', '#4488ff', '#44cc88', '#f0a500', '#ff6b9d', '#00d4ff'];
</script>

<div class="test-panel">

  <!-- ══ FORCE OUTCOME ══════════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">🎯</span>
      Force Outcome
      <label class="toggle-wrap">
        <input type="checkbox" bind:checked={forceEnabled} />
        <span class="toggle-label">{forceEnabled ? 'ON' : 'OFF'}</span>
      </label>
    </div>

    <!-- Quick presets -->
    <div class="preset-grid">
      {#each PRESETS as p}
        <button class="preset-btn" onclick={() => applyPreset(p)} title={p.label}>
          <span class="preset-icon">{p.icon}</span>
          <span class="preset-label">{p.label}</span>
        </button>
      {/each}
    </div>

    <!-- Grid editor -->
    {#if forceEnabled}
      <div class="force-grid" style="--cols:{config.cols};">
        {#each Array.from({ length: config.cols }, (_, c) => c) as c}
          <div class="force-col">
            <div class="force-col-label" style="color:{COL_COLORS[c % COL_COLORS.length]}">R{c+1}</div>
            {#each Array.from({ length: config.rows }, (_, r) => r) as r}
              <select
                class="force-sel"
                bind:value={editGrid[c][r]}
                style="border-color:{SYMBOLS.find(s=>s.id===editGrid[c][r])?.hex ?? '#333'};
                       color:{SYMBOLS.find(s=>s.id===editGrid[c][r])?.hex ?? '#aaa'};"
              >
                {#each SYMBOLS as sym}
                  <option value={sym.id}>{sym.label}</option>
                {/each}
              </select>
            {/each}
          </div>
        {/each}
      </div>

      <div class="force-status">
        {#if forcedNextGrid.active}
          <span class="badge-active">⚡ Force armed — next spin uses this grid</span>
        {:else}
          <span class="badge-inactive">Toggle ON to arm for next spin</span>
        {/if}
      </div>
    {/if}

    <button
      class="action-btn primary"
      onclick={() => { syncForce(); if (!game.spinning) startSpin(); }}
      disabled={game.spinning}
    >
      {forceEnabled ? '⚡ Force Spin' : '▶ Spin'}
    </button>
  </div>

  <!-- ══ FREE SPINS ══════════════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">🌀</span>
      Free Spins
      {#if freeSpin.active}
        <span class="fs-badge">{freeSpin.remaining}/{freeSpin.total} left</span>
      {/if}
    </div>

    {#if freeSpin.active}
      <!-- Active free spins display -->
      <div class="fs-active">
        <div class="fs-progress-bar">
          <div
            class="fs-progress-fill"
            style="width:{((freeSpin.total - freeSpin.remaining) / freeSpin.total) * 100}%"
          ></div>
        </div>
        <div class="fs-stats">
          <div class="fs-stat">
            <span class="fs-stat-lbl">Remaining</span>
            <span class="fs-stat-val cyan">{freeSpin.remaining}</span>
          </div>
          <div class="fs-stat">
            <span class="fs-stat-lbl">Multiplier</span>
            <span class="fs-stat-val gold">×{freeSpin.multiplier}</span>
          </div>
          <div class="fs-stat">
            <span class="fs-stat-lbl">Won So Far</span>
            <span class="fs-stat-val green">{freeSpin.totalWon.toFixed(0)}</span>
          </div>
        </div>
        <button class="action-btn danger" onclick={endFreeSpins}>✕ End Free Spins</button>
      </div>
    {:else}
      <!-- Config to trigger free spins -->
      <div class="fs-config">
        <div class="cfg-row">
          <span class="lbl">Spins</span>
          <input type="number" bind:value={fsCount} min="1" max="100" />
        </div>
        <div class="cfg-row">
          <span class="lbl">Multiplier</span>
          <div class="mult-btns">
            {#each [1, 2, 3, 5, 10] as m}
              <button class="mult-btn" class:active={fsMultiplier === m} onclick={() => fsMultiplier = m}>×{m}</button>
            {/each}
          </div>
        </div>
      </div>
      <button
        class="action-btn green"
        onclick={() => { triggerFreeSpins(fsCount, fsMultiplier); if (!game.spinning) startSpin(); }}
        disabled={game.spinning}
      >
        🌀 Trigger Free Spins ×{fsCount}
      </button>
    {/if}
  </div>

  <!-- ══ AUTO-SPIN / STATS ══════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">📊</span>
      Auto-Spin &amp; RTP Tester
      {#if autoSpin.active}
        <span class="fs-badge spin">{autoSpin.remaining} left</span>
      {/if}
    </div>

    {#if autoSpin.active}
      <!-- Active auto-spin progress -->
      <div class="autospin-progress">
        <div class="fs-progress-bar">
          <div
            class="fs-progress-fill purple"
            style="width:{((autoSpin.total - autoSpin.remaining) / autoSpin.total) * 100}%"
          ></div>
        </div>
        <div class="progress-label">
          {autoSpin.total - autoSpin.remaining} / {autoSpin.total} spins
        </div>
      </div>
    {:else}
      <div class="cfg-row">
        <span class="lbl">Spins</span>
        <div class="count-btns">
          {#each AUTO_PRESETS as n}
            <button class="count-btn" class:active={autoCount === n} onclick={() => autoCount = n}>{n}</button>
          {/each}
        </div>
      </div>
      {#if !turbo.active}
        <div class="cfg-row">
          <span class="lbl">Delay</span>
          <input type="range" min="50" max="1000" step="50" bind:value={autoDelay} style="flex:1;" />
          <span class="delay-val">{autoDelay}ms</span>
        </div>
      {/if}
    {/if}

    <button
      class="action-btn" class:danger={autoSpin.active}
      onclick={doAutoSpin}
      disabled={game.spinning && !autoSpin.active}
    >
      {autoSpin.active ? '⏹ Stop Auto-Spin' : `▶▶ Run ${autoCount} Spins`}
    </button>

    <!-- Stats display (always visible when data exists) -->
    {#if autoSpin.stats.spins > 0}
      <div class="stats-grid">
        <div class="stat-cell">
          <span class="stat-val cyan">{autoSpin.stats.spins}</span>
          <span class="stat-lbl">Spins</span>
        </div>
        <div class="stat-cell highlight">
          <span class="stat-val gold">{simRTP}%</span>
          <span class="stat-lbl">Sim RTP</span>
        </div>
        <div class="stat-cell">
          <span class="stat-val green">{hitRate}%</span>
          <span class="stat-lbl">Hit Rate</span>
        </div>
        <div class="stat-cell">
          <span class="stat-val">{avgWin}</span>
          <span class="stat-lbl">Avg Win</span>
        </div>
        <div class="stat-cell">
          <span class="stat-val gold">{autoSpin.stats.biggestWin.toFixed(0)}</span>
          <span class="stat-lbl">Biggest</span>
        </div>
        <div class="stat-cell">
          <span class="stat-val purple">{autoSpin.stats.bonusTriggers}</span>
          <span class="stat-lbl">Bonus Hits</span>
        </div>
        <div class="stat-cell">
          <span class="stat-val red">{autoSpin.stats.nearMisses}</span>
          <span class="stat-lbl">Near Miss</span>
        </div>
        <div class="stat-cell">
          <span class="stat-val">{autoSpin.stats.totalWon.toFixed(0)}</span>
          <span class="stat-lbl">Total Won</span>
        </div>
      </div>
    {/if}
  </div>

  <!-- ══ WIN HISTORY ════════════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">📋</span>
      Win History
      {#if winHistory.length > 0}
        <button class="clear-btn" onclick={() => winHistory.splice(0, winHistory.length)}>Clear</button>
      {/if}
    </div>

    {#if winHistory.length === 0}
      <div class="empty-history">Spin to start logging results.</div>
    {:else}
      <div class="history-list">
        {#each winHistory.slice(0, 20) as entry (entry.id)}
          <div class="history-row" class:win={entry.win > 0} class:bonus={entry.isBonus}>
            <span class="h-spin">#{entry.spin}</span>
            <span class="h-symbols">{entry.symbols}</span>
            <span class="h-win" class:positive={entry.win > 0}>
              {entry.win > 0 ? '+' : ''}{entry.win.toFixed(0)}
            </span>
            {#if entry.isBonus}
              <span class="h-tag bonus-tag">BONUS</span>
            {:else if entry.winTier === 'big_win'}
              <span class="h-tag bigwin-tag">BIG</span>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>

</div>

<style>
  .test-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow-y: auto;
    overflow-x: hidden;
  }

  /* ── Section ── */
  .section {
    border-bottom: 1px solid var(--border);
    padding: 0 0 10px;
  }
  .section-header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px 6px;
    font-size: 10px;
    font-weight: 700;
    color: var(--text);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    border-bottom: 1px solid var(--border);
    margin-bottom: 6px;
  }
  .section-icon { font-size: 12px; }

  /* ── Toggle ── */
  .toggle-wrap {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
    cursor: pointer;
  }
  .toggle-label { font-size: 9px; color: var(--cyan); font-weight: 700; }

  /* ── Presets ── */
  .preset-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 3px;
    padding: 0 8px 6px;
  }
  .preset-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 5px 3px;
    background: var(--panel2);
    border: 1px solid var(--border2);
    border-radius: var(--radius);
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s;
  }
  .preset-btn:hover { background: var(--panel3); border-color: var(--blue); }
  .preset-icon  { font-size: 14px; line-height: 1; }
  .preset-label { font-size: 7.5px; color: var(--text2); text-align: center; line-height: 1.2; }

  /* ── Force grid ── */
  .force-grid {
    display: grid;
    grid-template-columns: repeat(var(--cols), 1fr);
    gap: 3px;
    padding: 4px 8px;
  }
  .force-col { display: flex; flex-direction: column; gap: 3px; align-items: center; }
  .force-col-label { font-size: 8px; font-weight: 700; opacity: 0.8; }
  .force-sel {
    width: 100%;
    padding: 2px 2px;
    font-size: 9px;
    background: var(--panel2);
    border: 1.5px solid var(--border2);
    border-radius: 3px;
    color: var(--text);
    font-family: var(--mono);
    font-weight: 700;
    outline: none;
    cursor: pointer;
    text-align: center;
    appearance: none;
    -webkit-appearance: none;
  }
  .force-sel:focus { border-color: var(--blue); }

  .force-status { padding: 3px 8px 4px; }
  .badge-active   { font-size: 9px; color: var(--cyan); }
  .badge-inactive { font-size: 9px; color: var(--text3); }

  /* ── Action buttons ── */
  .action-btn {
    display: block;
    width: calc(100% - 16px);
    margin: 4px 8px 0;
    padding: 7px 12px;
    font-size: 11px;
    font-weight: 700;
    border-radius: var(--radius);
    cursor: pointer;
    transition: opacity 0.15s, transform 0.1s;
    border: 1px solid var(--border2);
    background: var(--panel2);
    color: var(--text);
    letter-spacing: 0.3px;
  }
  .action-btn:hover:not(:disabled) { background: var(--panel3); border-color: var(--blue); }
  .action-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .action-btn.primary { background: rgba(233,69,96,0.15); border-color: var(--accent); color: var(--accent); }
  .action-btn.primary:hover:not(:disabled) { background: rgba(233,69,96,0.25); }
  .action-btn.green   { background: rgba(68,204,136,0.1); border-color: var(--green); color: var(--green); }
  .action-btn.green:hover:not(:disabled) { background: rgba(68,204,136,0.2); }
  .action-btn.danger  { background: rgba(233,69,96,0.1); border-color: rgba(233,69,96,0.5); color: var(--accent); }

  /* ── Free spins ── */
  .fs-badge {
    margin-left: auto;
    font-size: 9px;
    background: rgba(68,204,136,0.15);
    border: 1px solid var(--green);
    color: var(--green);
    padding: 1px 6px;
    border-radius: 8px;
    font-weight: 700;
  }
  .fs-badge.spin {
    background: rgba(123,47,255,0.15);
    border-color: var(--accent2);
    color: var(--accent2);
  }

  .fs-active, .fs-config { padding: 4px 8px; }

  .fs-progress-bar {
    height: 4px;
    background: var(--panel3);
    border-radius: 2px;
    overflow: hidden;
    margin-bottom: 8px;
  }
  .fs-progress-fill {
    height: 100%;
    background: var(--green);
    border-radius: 2px;
    transition: width 0.3s ease;
  }
  .fs-progress-fill.purple { background: var(--accent2); }

  .fs-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-bottom: 8px; }
  .fs-stat { display: flex; flex-direction: column; align-items: center; background: var(--panel2); border-radius: var(--radius); padding: 5px 4px; }
  .fs-stat-lbl { font-size: 8px; color: var(--text3); text-transform: uppercase; }
  .fs-stat-val { font-size: 14px; font-weight: 700; color: var(--text); }
  .fs-stat-val.cyan   { color: var(--cyan); }
  .fs-stat-val.gold   { color: var(--gold); }
  .fs-stat-val.green  { color: var(--green); }

  .fs-config .cfg-row { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
  .lbl { font-size: 9px; color: var(--text2); text-transform: uppercase; letter-spacing: 0.3px; flex-shrink: 0; width: 52px; text-align: right; }

  .mult-btns, .count-btns { display: flex; gap: 2px; flex-wrap: wrap; }
  .mult-btn, .count-btn {
    padding: 2px 6px; font-size: 9px; border-radius: 3px;
    background: var(--panel2); border: 1px solid var(--border2); cursor: pointer; color: var(--text2);
  }
  .mult-btn:hover, .count-btn:hover { border-color: var(--blue); color: var(--text); }
  .mult-btn.active, .count-btn.active {
    background: rgba(123,47,255,0.2); border-color: var(--accent2); color: var(--accent2); font-weight: 700;
  }

  .cfg-row { display: flex; align-items: center; gap: 6px; padding: 2px 8px; }
  .cfg-row input[type="number"] { flex: 1; }
  .delay-val { font-size: 10px; color: var(--cyan); width: 36px; text-align: right; flex-shrink: 0; }

  /* ── Auto-spin progress ── */
  .autospin-progress { padding: 4px 8px 2px; }
  .progress-label { font-size: 9px; color: var(--text3); text-align: center; margin-top: 3px; }

  /* ── Stats grid ── */
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 3px;
    padding: 6px 8px 2px;
  }
  .stat-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    background: var(--panel2);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 5px 3px;
  }
  .stat-cell.highlight { border-color: rgba(240,165,0,0.3); background: rgba(240,165,0,0.05); }
  .stat-val  { font-size: 12px; font-weight: 700; color: var(--text); line-height: 1.2; }
  .stat-lbl  { font-size: 7px; color: var(--text3); text-transform: uppercase; letter-spacing: 0.3px; }
  .stat-val.cyan   { color: var(--cyan); }
  .stat-val.gold   { color: var(--gold); }
  .stat-val.green  { color: var(--green); }
  .stat-val.purple { color: var(--accent2); }
  .stat-val.red    { color: var(--accent); }

  /* ── Win history ── */
  .clear-btn {
    margin-left: auto;
    background: none; border: 1px solid var(--border2); border-radius: 3px;
    font-size: 8px; color: var(--text3); padding: 1px 5px; cursor: pointer;
  }
  .clear-btn:hover { color: var(--accent); border-color: var(--accent); }

  .empty-history { padding: 10px 12px; font-size: 10px; color: var(--text3); text-align: center; }

  .history-list {
    max-height: 220px;
    overflow-y: auto;
    padding: 0 8px;
  }
  .history-row {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 3px 6px;
    border-radius: 3px;
    border-bottom: 1px solid var(--border);
    font-size: 9px;
  }
  .history-row:hover { background: var(--panel2); }
  .history-row.win  { background: rgba(240,165,0,0.04); }
  .history-row.bonus { background: rgba(68,204,136,0.05); }

  .h-spin    { color: var(--text3); width: 30px; flex-shrink: 0; font-family: var(--mono); }
  .h-symbols { flex: 1; color: var(--text2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--mono); }
  .h-win     { font-weight: 700; color: var(--text3); min-width: 36px; text-align: right; flex-shrink: 0; }
  .h-win.positive { color: var(--gold); }
  .h-tag { font-size: 7px; font-weight: 700; padding: 1px 4px; border-radius: 3px; flex-shrink: 0; }
  .bonus-tag  { background: rgba(68,204,136,0.15); color: var(--green); border: 1px solid var(--green); }
  .bigwin-tag { background: rgba(123,47,255,0.15); color: var(--accent2); border: 1px solid var(--accent2); }
</style>
