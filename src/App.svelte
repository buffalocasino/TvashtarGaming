<script>
  import GameCanvas    from './lib/GameCanvas.svelte';
  import LayerPanel    from './lib/LayerPanel.svelte';
  import PropertiesPanel from './lib/PropertiesPanel.svelte';
  import Timeline      from './lib/Timeline.svelte';
  import AssetPanel    from './lib/AssetPanel.svelte';
  import TestPanel     from './lib/TestPanel.svelte';
  import MathPanel     from './lib/MathPanel.svelte';
  import ComfyPanel    from './lib/ComfyPanel.svelte';
  import {
    game, config, timeline, ui, startSpin,
    SYMBOLS, sprites, symbolMap, background, symAnimConfig,
    exportProject, exportSDKConfig, loadProject,
    downloadText, downloadDataURL,
    turbo, freeSpin, autoSpin, endFreeSpins,
  } from './lib/store.svelte.js';

  let activeTab    = $state('assets'); // 'layers' | 'assets' | 'config' | 'math'
  let rightTab     = $state('inspector'); // 'inspector' | 'test' | 'ai'
  let exportModal  = $state(false);
  let loadFileEl   = $state(null);

  const mappedCount = $derived(SYMBOLS.filter(s => symbolMap[s.id]).length);

  // ── Key handler ───────────────────────────────────────────────
  function handleKeydown(e) {
    const tag = e.target.tagName;
    const editable = e.target.isContentEditable;
    if (e.code === 'Space' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !editable) {
      e.preventDefault();
      if (!game.spinning) startSpin();
    }
    if (e.key === 'Escape' && exportModal) exportModal = false;
  }

  const BET_OPTIONS = [1, 5, 10, 25, 50, 100];

  // ── Export helpers ────────────────────────────────────────────
  function doExportProject() {
    downloadText(`${config.projectName}.tvashtar.json`, exportProject());
  }

  function doExportSDK() {
    downloadText(`${config.projectName}.sdk-config.json`, exportSDKConfig());
  }

  function doExportSymbolImages() {
    let count = 0;
    for (const sym of SYMBOLS) {
      const sid = symbolMap[sym.id];
      if (!sid) continue;
      const spr = sprites.find(s => s.id === sid);
      if (!spr) continue;
      downloadDataURL(`symbol_${sym.id}.png`, spr.src);
      count++;
    }
    if (count === 0) alert('No symbol images assigned yet. Go to Assets → Symbols to map images.');
  }

  function doExportBgImages() {
    let count = 0;
    for (const [state, val] of Object.entries(background.states)) {
      if (!val.imageId) continue;
      const spr = sprites.find(s => s.id === val.imageId);
      if (!spr) continue;
      downloadDataURL(`bg_${state}.png`, spr.src);
      count++;
    }
    if (count === 0) alert('No background images assigned. Go to Assets → Backgrounds.');
  }

  function doLoadProject() { loadFileEl?.click(); }

  async function handleLoadFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = loadProject(text);
    if (!ok) alert('Could not load project — invalid format.');
    e.target.value = '';
  }

  // ── Derived timeline height ───────────────────────────────────
  const tlHeight = $derived(ui.timelineCollapsed ? '32px' : '158px');
</script>

<svelte:window onkeydown={handleKeydown} />

<!-- Hidden load-file input -->
<input bind:this={loadFileEl} type="file" accept=".json" style="display:none" onchange={handleLoadFile} />

<div class="editor" style="grid-template-rows: 40px 1fr {tlHeight};">

  <!-- ── Top Bar ─────────────────────────────────────────────── -->
  <header class="topbar">
    <div class="topbar-left">
      <div class="logo">
        <span class="logo-icon">◈</span>
        <span class="logo-text">Tvashtar</span>
        <span class="logo-sub">Slot Editor</span>
      </div>
      <div class="divider-v"></div>
      <input class="project-name" type="text" bind:value={config.projectName} title="Project name" />
    </div>

    <div class="topbar-center">
      <span class="tb-label">Cols</span>
      <input class="tb-num" type="number" bind:value={config.cols} min="3" max="7" />
      <span class="tb-label">Rows</span>
      <input class="tb-num" type="number" bind:value={config.rows} min="1" max="5" />

      <div class="divider-v"></div>

      <span class="tb-label">Bet</span>
      <div class="bet-row">
        {#each BET_OPTIONS as b}
          <button class="bet-btn" class:active={game.bet === b} onclick={() => { game.bet = b; }}>{b}</button>
        {/each}
      </div>

      <div class="divider-v"></div>

      <div class="balance-display">
        <span class="bal-label">BAL</span>
        <span class="bal-val">{game.balance.toFixed(0)}</span>
      </div>

      {#if game.lastWin > 0 && !game.spinning}
        <div class="win-flash">WIN <span class="win-amount">+{game.lastWin.toFixed(0)}</span></div>
      {/if}

      {#if game.animState && game.animState !== 'idle' && !game.spinning}
        <div class="anim-state-badge anim-{game.animState}">{game.animState.replace('_',' ').toUpperCase()}</div>
      {/if}
    </div>

    <div class="topbar-right">
      <!-- Spin button -->
      <button
        class="spin-btn" class:spinning={game.spinning} class:freespin={freeSpin.active}
        disabled={game.spinning || (!freeSpin.active && game.balance < game.bet)}
        onclick={startSpin} title="Spin (Space)"
      >
        {#if freeSpin.active}
          🌀 FREE {freeSpin.remaining}
        {:else if game.spinning}
          <span class="spin-anim">◌</span> SPINNING…
        {:else}
          ▶ SPIN
        {/if}
      </button>

      <!-- Turbo toggle -->
      <button
        class="tb-icon-btn turbo-btn"
        class:turbo-on={turbo.active}
        onclick={() => { turbo.active = !turbo.active; }}
        title="Turbo mode — skip animation"
      >⚡ {turbo.active ? 'TURBO' : 'Turbo'}</button>

      <div class="divider-v"></div>

      <!-- Timeline controls -->
      <button class="tb-icon-btn" onclick={() => { timeline.playing = !timeline.playing; }} title="Play timeline">
        {timeline.playing ? '⏸' : '▶'}
      </button>
      <button class="tb-icon-btn" onclick={() => { timeline.currentFrame = 0; timeline.playing = false; }} title="Reset">⏮</button>

      <div class="divider-v"></div>

      <!-- Save / Export -->
      <button class="tb-icon-btn export-btn" onclick={() => exportModal = true} title="Save & Export">
        ↑ Export
      </button>
      <button class="tb-icon-btn" onclick={doLoadProject} title="Load project">↓ Load</button>
    </div>
  </header>

  <!-- ── Workspace ──────────────────────────────────────────── -->
  <div class="workspace">

    <!-- Left panel -->
    <aside class="panel panel-left">
      <div class="panel-tabs">
        <button class="panel-tab" class:active={activeTab === 'layers'} onclick={() => activeTab = 'layers'}>Layers</button>
        <button class="panel-tab" class:active={activeTab === 'assets'} onclick={() => activeTab = 'assets'}>
          Assets
          {#if sprites.length > 0}<span class="tab-badge">{sprites.length}</span>{/if}
        </button>
        <button class="panel-tab" class:active={activeTab === 'config'} onclick={() => activeTab = 'config'}>Config</button>
        <button class="panel-tab" class:active={activeTab === 'math'}   onclick={() => activeTab = 'math'}>Math</button>
      </div>
      <div class="panel-body">
        {#if activeTab === 'layers'}
          <LayerPanel />
        {:else if activeTab === 'assets'}
          <AssetPanel />
        {:else if activeTab === 'math'}
          <MathPanel />
        {:else}
          <!-- Config tab -->
          <div class="config-tab">
            <div class="section-title">Reel Setup</div>
            <div class="cfg-row"><span class="cfg-lbl">Columns</span><input type="number" bind:value={config.cols} min="3" max="7" /></div>
            <div class="cfg-row"><span class="cfg-lbl">Rows</span><input type="number" bind:value={config.rows} min="1" max="5" /></div>
            <div class="cfg-row"><span class="cfg-lbl">Cell W</span><input type="number" bind:value={config.cellW} min="40" max="200" /></div>
            <div class="cfg-row"><span class="cfg-lbl">Cell H</span><input type="number" bind:value={config.cellH} min="40" max="200" /></div>
            <div class="cfg-row"><span class="cfg-lbl">Gap</span><input type="number" bind:value={config.gap} min="0" max="20" /></div>

            <div class="section-title" style="margin-top:10px;">Game Math</div>
            <div class="cfg-row"><span class="cfg-lbl">RTP %</span><input type="number" bind:value={config.rtp} min="50" max="99" step="0.1" /></div>
            <div class="cfg-row">
              <span class="cfg-lbl">Volatility</span>
              <select bind:value={config.volatility}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div class="cfg-row"><span class="cfg-lbl">Min Bet</span><input type="number" bind:value={config.minBet} min="0.01" step="0.01" /></div>
            <div class="cfg-row"><span class="cfg-lbl">Max Bet</span><input type="number" bind:value={config.maxBet} min="1" step="1" /></div>
            <div class="cfg-row"><span class="cfg-lbl">Balance</span><input type="number" bind:value={game.balance} /></div>
            <div class="cfg-row"><span class="cfg-lbl">Bet</span><input type="number" bind:value={game.bet} min="1" /></div>

            <div class="section-title" style="margin-top:10px;">Symbol Animations</div>
            {#each ['win','big_win','bonus','near_miss'] as animId}
              {@const cfg2 = symAnimConfig[animId]}
              <div class="anim-cfg-block">
                <div class="anim-cfg-header">
                  <input type="checkbox" bind:checked={cfg2.enabled} style="accent-color:var(--blue);" />
                  <span class="anim-cfg-name">{animId.replace('_',' ').toUpperCase()}</span>
                </div>
                {#if cfg2.enabled}
                  <div class="cfg-row"><span class="cfg-lbl">Scale</span><input type="number" bind:value={cfg2.scale} min="0.8" max="2.0" step="0.05" /></div>
                  <div class="cfg-row"><span class="cfg-lbl">Pulses</span><input type="number" bind:value={cfg2.pulses} min="1" max="10" /></div>
                  <div class="cfg-row"><span class="cfg-lbl">Duration</span><input type="number" bind:value={cfg2.duration} min="100" max="3000" step="50" /></div>
                  <div class="cfg-row"><span class="cfg-lbl">Shake</span><input type="checkbox" bind:checked={cfg2.shake} style="accent-color:var(--blue);" /></div>
                {/if}
              </div>
            {/each}

            <div class="section-title" style="margin-top:10px;">SDK Symbols</div>
            {#each SYMBOLS as sym}
              <div class="sym-cfg-row">
                <span class="sym-dot" style="background:{sym.hex}"></span>
                <span class="sym-id-col">{sym.id}</span>
                <span class="sym-label-col">{sym.label}</span>
                <span class="sym-mapped" class:yes={!!symbolMap[sym.id]}>
                  {symbolMap[sym.id] ? '✓' : '—'}
                </span>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </aside>

    <!-- Canvas center -->
    <main class="canvas-area">
      <GameCanvas />

      <!-- Free-spins HUD overlay -->
      {#if freeSpin.active}
        <div class="fs-hud">
          <div class="fs-hud-inner">
            <span class="fs-hud-label">FREE SPINS</span>
            <span class="fs-hud-count">{freeSpin.remaining}</span>
            <span class="fs-hud-sub">remaining · ×{freeSpin.multiplier} multiplier</span>
            <div class="fs-hud-bar">
              <div class="fs-hud-fill" style="width:{((freeSpin.total - freeSpin.remaining) / freeSpin.total) * 100}%"></div>
            </div>
            <span class="fs-hud-won">Won: <strong>{freeSpin.totalWon.toFixed(0)}</strong></span>
            <button class="fs-hud-stop" onclick={endFreeSpins}>✕ Stop</button>
          </div>
        </div>
      {/if}

      <!-- Auto-spin progress overlay (subtle) -->
      {#if autoSpin.active}
        <div class="autospin-hud">
          <span class="as-icon">⚡</span>
          Auto-Spin · {autoSpin.remaining} left
          <div class="as-bar">
            <div class="as-fill" style="width:{((autoSpin.total - autoSpin.remaining) / autoSpin.total) * 100}%"></div>
          </div>
        </div>
      {/if}

      <!-- Turbo indicator -->
      {#if turbo.active}
        <div class="turbo-hud">⚡ TURBO</div>
      {/if}
    </main>

    <!-- Right panel -->
    <aside class="panel panel-right">
      <div class="panel-tabs">
        <button class="panel-tab" class:active={rightTab === 'inspector'} onclick={() => rightTab = 'inspector'}>Inspector</button>
        <button class="panel-tab" class:active={rightTab === 'test'} onclick={() => rightTab = 'test'}>
          Test
          {#if autoSpin.active || freeSpin.active}<span class="tab-badge">{autoSpin.active ? '⚡' : '🌀'}</span>{/if}
        </button>
        <button class="panel-tab" class:active={rightTab === 'ai'} onclick={() => rightTab = 'ai'}>AI Gen</button>
      </div>
      <div class="panel-body">
        {#if rightTab === 'inspector'}
          <PropertiesPanel />
        {:else if rightTab === 'ai'}
          <ComfyPanel />
        {:else}
          <TestPanel />
        {/if}
      </div>
    </aside>
  </div>

  <!-- ── Timeline ───────────────────────────────────────────── -->
  <div class="timeline-bar">
    <Timeline />
  </div>
</div>

<!-- ── Export Modal ─────────────────────────────────────────── -->
{#if exportModal}
  <div class="modal-overlay" onclick={() => exportModal = false} role="dialog" aria-modal="true">
    <div class="modal" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <span class="modal-title">◈ Save &amp; Export</span>
        <button class="modal-close" onclick={() => exportModal = false}>✕</button>
      </div>

      <div class="modal-body">

        <!-- Save section -->
        <div class="export-section">
          <div class="export-section-title">Project File</div>
          <div class="export-desc">Full project save including all images (base64). Load it back with ↓ Load.</div>
          <button class="export-btn-row primary" onclick={() => { doExportProject(); exportModal = false; }}>
            ↓ Save Project · <code>{config.projectName}.tvashtar.json</code>
          </button>
        </div>

        <!-- SDK Web export -->
        <div class="export-section">
          <div class="export-section-title">Stake Engine Web SDK Config</div>
          <div class="export-desc">
            Engine-compatible JSON: reelStrips, paytable, paylines, symbolMap paths, animation states.
            Place alongside your SDK app and import as <code>sdk-config.json</code>.
          </div>
          <button class="export-btn-row" onclick={() => { doExportSDK(); }}>
            ↓ Export SDK Config · <code>{config.projectName}.sdk-config.json</code>
          </button>
        </div>

        <!-- Symbol images -->
        <div class="export-section">
          <div class="export-section-title">Symbol Images ({mappedCount}/{SYMBOLS.length} mapped)</div>
          <div class="export-desc">
            Downloads each assigned symbol as <code>symbol_wild.png</code>, <code>symbol_seven.png</code>, etc.
            Place in your SDK app's <code>assets/</code> folder.
          </div>
          <div class="sym-export-grid">
            {#each SYMBOLS as sym}
              {@const sid = symbolMap[sym.id]}
              {@const spr = sid ? sprites.find(s => s.id === sid) : null}
              <div class="sym-exp-row" class:mapped={!!spr}>
                <span class="sym-dot-sm" style="background:{sym.hex}"></span>
                <span class="sym-exp-name">{sym.id}</span>
                {#if spr}
                  <img src={spr.src} class="sym-exp-thumb" alt={sym.id} />
                  <button class="sym-exp-dl" onclick={() => downloadDataURL(`symbol_${sym.id}.png`, spr.src)}>↓</button>
                {:else}
                  <span class="sym-exp-none">not mapped</span>
                {/if}
              </div>
            {/each}
          </div>
          <button class="export-btn-row" onclick={doExportSymbolImages} disabled={mappedCount === 0}>
            ↓ Download All Symbol Images ({mappedCount})
          </button>
        </div>

        <!-- Background images -->
        {#each [Object.values(background.states).filter(s => s.imageId).length] as bgCount}
        <div class="export-section">
          <div class="export-section-title">Background Images ({bgCount}/6 assigned)</div>
          <div class="export-desc">Downloads backgrounds as <code>bg_idle.png</code>, <code>bg_win.png</code>, etc.</div>
          <button class="export-btn-row" onclick={doExportBgImages} disabled={bgCount === 0}>
            ↓ Download All Background Images ({bgCount})
          </button>
        </div>
        {/each}

        <!-- Math SDK hint -->
        <div class="export-hint">
          <strong>Math SDK:</strong> Copy the <code>reelStrips</code>, <code>paytable</code>, and <code>paylines</code>
          sections from the SDK config JSON into your Math SDK game config.
          Symbol IDs match SDK standard names: <code>{SYMBOLS.map(s => s.id).join(', ')}</code>.
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .editor {
    display: grid;
    grid-template-columns: 1fr;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    transition: grid-template-rows 0.2s ease;
  }

  /* ── Top bar ── */
  .topbar {
    display: flex;
    align-items: center;
    background: var(--panel2);
    border-bottom: 1px solid var(--border);
    padding: 0 10px;
    gap: 10px;
    z-index: 10;
    overflow: hidden;
  }
  .topbar-left, .topbar-center, .topbar-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .topbar-center { flex: 1; justify-content: center; overflow: hidden; flex-wrap: nowrap; }
  .topbar-right  { margin-left: auto; flex-shrink: 0; }

  .logo { display: flex; align-items: baseline; gap: 5px; flex-shrink: 0; }
  .logo-icon { font-size: 14px; color: var(--accent2); }
  .logo-text { font-size: 13px; font-weight: 700; color: var(--text); letter-spacing: 1px; }
  .logo-sub  { font-size: 9px; color: var(--text3); letter-spacing: 0.5px; }

  .project-name {
    background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius);
    color: var(--text); font-family: var(--mono); font-size: 11px;
    padding: 2px 8px; width: 130px; outline: none;
  }
  .project-name:focus { border-color: var(--blue); }

  .divider-v { width: 1px; height: 20px; background: var(--border); flex-shrink: 0; }

  .tb-label { font-size: 9px; color: var(--text3); text-transform: uppercase; letter-spacing: 0.5px; white-space: nowrap; }
  .tb-num {
    width: 38px; background: var(--bg); border: 1px solid var(--border2);
    border-radius: var(--radius); color: var(--text); font-family: var(--mono);
    font-size: 11px; padding: 2px 4px; outline: none; text-align: center;
  }
  .tb-num:focus { border-color: var(--blue); }

  .bet-row { display: flex; gap: 2px; }
  .bet-btn { padding: 2px 6px; font-size: 10px; border-radius: 3px; min-width: 28px; background: var(--panel); border-color: var(--border); }
  .bet-btn.active { background: rgba(123,47,255,0.25); border-color: var(--accent2); color: var(--accent2); font-weight: 700; }

  .balance-display {
    display: flex; align-items: center; gap: 4px;
    background: var(--panel); border: 1px solid var(--border);
    border-radius: var(--radius); padding: 3px 10px;
  }
  .bal-label { font-size: 8px; color: var(--text3); text-transform: uppercase; }
  .bal-val   { font-size: 13px; color: var(--gold); font-weight: 700; }

  .win-flash { font-size: 11px; color: var(--accent); font-weight: 700; animation: pulse 1s ease-in-out 3; white-space: nowrap; }
  .win-amount { color: var(--gold); }
  @keyframes pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.7;transform:scale(1.05)} }

  .anim-state-badge {
    font-size: 9px; font-weight: 700; padding: 2px 8px; border-radius: 10px;
    border: 1px solid; white-space: nowrap; letter-spacing: 0.5px;
    animation: pulse 1.5s ease-in-out infinite;
  }
  .anim-win       { color: var(--gold); border-color: var(--gold); background: rgba(240,165,0,0.1); }
  .anim-big_win   { color: var(--accent2); border-color: var(--accent2); background: rgba(123,47,255,0.12); }
  .anim-bonus     { color: var(--green); border-color: var(--green); background: rgba(68,204,136,0.1); }
  .anim-near_miss { color: var(--accent); border-color: var(--accent); background: rgba(233,69,96,0.1); }

  .spin-btn {
    background: linear-gradient(135deg, var(--accent) 0%, #c73350 100%);
    border: none; color: #fff; font-size: 12px; font-weight: 700;
    letter-spacing: 1px; padding: 5px 18px; border-radius: 4px; cursor: pointer;
    transition: opacity 0.15s, transform 0.1s;
    box-shadow: 0 2px 12px rgba(233,69,96,0.4); flex-shrink: 0;
  }
  .spin-btn:hover:not(:disabled) { opacity: 0.9; transform: translateY(-1px); }
  .spin-btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none; box-shadow: none; }
  .spin-btn.spinning { background: linear-gradient(135deg, #333 0%, #444 100%); box-shadow: none; }
  .spin-anim { display: inline-block; animation: rotate 0.6s linear infinite; }
  @keyframes rotate { to { transform: rotate(360deg); } }

  .tb-icon-btn {
    background: var(--panel); border: 1px solid var(--border2);
    border-radius: var(--radius); color: var(--text); font-size: 11px;
    padding: 3px 8px; cursor: pointer; line-height: 1; flex-shrink: 0;
  }
  .tb-icon-btn:hover { background: var(--panel3); border-color: var(--blue); }
  .export-btn { color: var(--cyan); border-color: rgba(0,212,255,0.4); }
  .export-btn:hover { background: rgba(0,212,255,0.08); border-color: var(--cyan); }

  /* ── Workspace ── */
  .workspace {
    display: grid;
    grid-template-columns: 220px 1fr 260px;
    overflow: hidden;
    border-bottom: 1px solid var(--border);
  }

  .panel { display: flex; flex-direction: column; background: var(--panel); overflow: hidden; }
  .panel-left  { border-right: 1px solid var(--border); }
  .panel-right { border-left: 1px solid var(--border); }

  .panel-tabs { display: flex; border-bottom: 1px solid var(--border); flex-shrink: 0; }
  .panel-tab {
    flex: 1; padding: 6px 4px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px;
    background: none; border: none; border-bottom: 2px solid transparent;
    color: var(--text2); cursor: pointer; border-radius: 0; transition: color 0.15s;
    display: flex; align-items: center; justify-content: center; gap: 3px;
  }
  .panel-tab:hover  { color: var(--text); background: var(--panel2); }
  .panel-tab.active { color: var(--blue); border-bottom-color: var(--blue); }

  .tab-badge {
    display: inline-block; background: var(--accent2); color: #fff;
    font-size: 8px; border-radius: 8px; padding: 0 4px; margin-left: 2px;
    line-height: 14px; min-width: 14px; text-align: center;
  }

  .panel-header {
    font-size: 10px; text-transform: uppercase; letter-spacing: 0.8px;
    color: var(--text3); padding: 7px 12px 6px; border-bottom: 1px solid var(--border); flex-shrink: 0;
  }

  .panel-body { flex: 1; overflow-y: auto; overflow-x: hidden; }

  .canvas-area { background: var(--bg); overflow: hidden; position: relative; }
  .timeline-bar { background: var(--panel); overflow: hidden; }

  /* ── Config tab ── */
  .config-tab { padding: 0 0 12px; }
  .cfg-lbl { flex: 0 0 60px; text-align: right; font-size: 10px; color: var(--text2); text-transform: uppercase; letter-spacing: 0.3px; }
  .cfg-row { display: flex; align-items: center; gap: 8px; padding: 3px 10px; }
  .cfg-row input, .cfg-row select { flex: 1; }

  .anim-cfg-block { margin: 2px 0; border-left: 2px solid var(--border2); margin-left: 10px; }
  .anim-cfg-header { display: flex; align-items: center; gap: 6px; padding: 4px 8px 2px; }
  .anim-cfg-name { font-size: 10px; font-weight: 600; color: var(--text); }

  .sym-cfg-row { display: flex; align-items: center; gap: 6px; padding: 2px 10px; }
  .sym-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
  .sym-id-col { font-size: 9px; color: var(--text2); width: 60px; flex-shrink: 0; font-family: var(--mono); }
  .sym-label-col { font-size: 9px; color: var(--text3); flex: 1; }
  .sym-mapped { font-size: 10px; color: var(--border2); }
  .sym-mapped.yes { color: var(--green); }

  /* ── Export modal ── */
  .modal-overlay {
    position: fixed; inset: 0;
    background: rgba(0,0,0,0.7);
    backdrop-filter: blur(4px);
    z-index: 1000;
    display: flex; align-items: center; justify-content: center;
  }

  .modal {
    background: var(--panel);
    border: 1px solid var(--border2);
    border-radius: 10px;
    width: 560px;
    max-height: 85vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: 0 20px 60px rgba(0,0,0,0.6);
  }

  .modal-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 12px 16px; border-bottom: 1px solid var(--border);
    background: var(--panel2); flex-shrink: 0;
  }
  .modal-title { font-size: 13px; font-weight: 700; color: var(--text); letter-spacing: 0.5px; }
  .modal-close { background: none; border: none; color: var(--text3); font-size: 14px; cursor: pointer; padding: 2px 6px; border-radius: 3px; }
  .modal-close:hover { color: var(--accent); background: rgba(233,69,96,0.1); }

  .modal-body { padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; }

  .export-section { display: flex; flex-direction: column; gap: 8px; }
  .export-section-title { font-size: 11px; font-weight: 700; color: var(--text); text-transform: uppercase; letter-spacing: 0.5px; }
  .export-desc { font-size: 10px; color: var(--text2); line-height: 1.5; }
  .export-desc code { color: var(--cyan); font-family: var(--mono); font-size: 10px; }

  .export-btn-row {
    padding: 8px 12px; text-align: left; font-size: 11px;
    border: 1px solid var(--border2);
    background: var(--panel2); color: var(--text); cursor: pointer;
    border-radius: var(--radius); transition: background 0.15s, border-color 0.15s;
    display: flex; align-items: center; gap: 6px;
  }
  .export-btn-row:hover:not(:disabled) { background: var(--panel3); border-color: var(--blue); }
  .export-btn-row:disabled { opacity: 0.4; cursor: not-allowed; }
  .export-btn-row.primary { border-color: var(--cyan); color: var(--cyan); }
  .export-btn-row.primary:hover { background: rgba(0,212,255,0.08); }
  .export-btn-row code { font-family: var(--mono); font-size: 10px; color: var(--text3); }

  .sym-export-grid {
    display: flex; flex-direction: column; gap: 2px;
    max-height: 140px; overflow-y: auto;
    border: 1px solid var(--border); border-radius: var(--radius);
    padding: 4px;
  }
  .sym-exp-row {
    display: flex; align-items: center; gap: 6px;
    padding: 3px 6px; border-radius: 3px;
    background: var(--bg);
  }
  .sym-exp-row.mapped { background: rgba(68,204,136,0.04); }
  .sym-dot-sm { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
  .sym-exp-name { font-size: 10px; font-family: var(--mono); color: var(--text2); width: 70px; flex-shrink: 0; }
  .sym-exp-thumb { width: 24px; height: 24px; object-fit: contain; border-radius: 3px; border: 1px solid var(--border2); }
  .sym-exp-none { font-size: 9px; color: var(--text3); flex: 1; }
  .sym-exp-dl {
    background: none; border: 1px solid var(--border2); border-radius: 3px;
    padding: 1px 6px; font-size: 10px; cursor: pointer; color: var(--text2); margin-left: auto;
  }
  .sym-exp-dl:hover { border-color: var(--blue); color: var(--blue); background: none; }

  .export-hint {
    padding: 10px 12px; background: rgba(68,136,255,0.06);
    border: 1px solid var(--border2); border-radius: var(--radius);
    font-size: 9px; color: var(--text3); line-height: 1.6;
  }
  .export-hint strong { color: var(--text2); }
  .export-hint code { color: var(--cyan); font-family: var(--mono); font-size: 9px; }

  /* ── Turbo button ── */
  .turbo-btn { font-size: 10px; letter-spacing: 0.5px; }
  .turbo-on  { background: rgba(240,165,0,0.15) !important; border-color: var(--gold) !important; color: var(--gold) !important; font-weight: 700; box-shadow: 0 0 6px rgba(240,165,0,0.3); }

  /* ── Spin button free-spin variant ── */
  .spin-btn.freespin {
    background: linear-gradient(135deg, #1a6640 0%, #44cc88 100%);
    box-shadow: 0 2px 12px rgba(68,204,136,0.4);
  }

  /* ── Canvas overlays ── */
  .canvas-area { position: relative; }

  .fs-hud {
    position: absolute;
    top: 10px; left: 50%;
    transform: translateX(-50%);
    z-index: 20;
    pointer-events: none;
  }
  .fs-hud-inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    background: rgba(13,13,20,0.88);
    border: 1.5px solid var(--green);
    border-radius: 10px;
    padding: 10px 20px;
    box-shadow: 0 0 24px rgba(68,204,136,0.25);
    pointer-events: auto;
    min-width: 180px;
  }
  .fs-hud-label { font-size: 9px; text-transform: uppercase; letter-spacing: 1.5px; color: var(--green); font-weight: 700; }
  .fs-hud-count { font-size: 36px; font-weight: 900; color: #fff; line-height: 1; }
  .fs-hud-sub   { font-size: 9px; color: var(--text2); }
  .fs-hud-bar   { width: 100%; height: 3px; background: var(--panel3); border-radius: 2px; overflow: hidden; }
  .fs-hud-fill  { height: 100%; background: var(--green); transition: width 0.3s ease; }
  .fs-hud-won   { font-size: 10px; color: var(--gold); }
  .fs-hud-won strong { font-size: 13px; }
  .fs-hud-stop  {
    background: rgba(233,69,96,0.1); border: 1px solid rgba(233,69,96,0.4);
    border-radius: 4px; color: var(--accent); font-size: 9px; padding: 2px 8px; cursor: pointer; margin-top: 2px;
  }
  .fs-hud-stop:hover { background: rgba(233,69,96,0.2); }

  .autospin-hud {
    position: absolute;
    bottom: 8px; left: 50%;
    transform: translateX(-50%);
    display: flex; align-items: center; gap: 6px;
    background: rgba(13,13,20,0.82);
    border: 1px solid var(--accent2);
    border-radius: 20px;
    padding: 4px 14px;
    font-size: 10px; color: var(--accent2); font-weight: 600;
    z-index: 20;
    min-width: 220px;
  }
  .as-icon { font-size: 12px; }
  .as-bar  { flex: 1; height: 3px; background: var(--panel3); border-radius: 2px; overflow: hidden; }
  .as-fill { height: 100%; background: var(--accent2); transition: width 0.2s; }

  .turbo-hud {
    position: absolute;
    top: 8px; right: 8px;
    background: rgba(240,165,0,0.15);
    border: 1px solid var(--gold);
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 10px; font-weight: 700; color: var(--gold);
    letter-spacing: 1px;
    z-index: 20;
    animation: pulse 1.5s ease-in-out infinite;
  }
</style>
