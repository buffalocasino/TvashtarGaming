<script>
  import {
    elements, selection, game, config, sprites,
    updateElement, SYMBOLS, PAYTABLE,
    uiLayout, uiAssets,
  } from './store.svelte.js';
  import { UI_SPECS } from './uiSpecs.js';

  // Selected scene element (non-cell)
  const selectedEl = $derived(elements.find(e => e.id === selection.id));

  // UI element selection
  const isUISel  = $derived(selection.id?.startsWith('ui_') ?? false);
  const uiElId   = $derived(isUISel ? selection.id.slice(3) : null);
  const uiSpec   = $derived(uiElId ? (UI_SPECS[uiElId] ?? null) : null);
  const uiLay    = $derived(uiElId ? (uiLayout[uiElId] ?? null) : null);
  const uiSprId  = $derived(uiElId ? (uiAssets[uiElId] ?? null) : null);
  const uiSpr    = $derived(uiSprId ? (sprites.find(s => s.id === uiSprId) ?? null) : null);

  function setUI(key, value) {
    if (!uiElId || !uiLayout[uiElId]) return;
    const layout = uiLayout[uiElId];
    if (['x','y','w','h','opacity'].includes(key)) layout[key] = parseFloat(value) || 0;
    else layout[key] = value;
  }

  function resetUIToSpec() {
    if (!uiElId || !uiSpec || !uiLayout[uiElId]) return;
    const layout = uiLayout[uiElId];
    layout.x = uiSpec.x;
    layout.y = uiSpec.y;
    layout.w = uiSpec.sdkW;
    layout.h = uiSpec.sdkH;
    layout.opacity = 1;
  }

  // Cell selection
  const isCellSel = $derived(selection.id?.startsWith('cell_') ?? false);
  const cellCol   = $derived(isCellSel ? +selection.id.split('_')[1] : -1);
  const cellRow   = $derived(isCellSel ? +selection.id.split('_')[2] : -1);
  const cellSymId = $derived(isCellSel ? (game.grid[cellCol]?.[cellRow] ?? 'seven') : null);
  const cellSym   = $derived(cellSymId ? (SYMBOLS.find(s => s.id === cellSymId) ?? null) : null);
  const cellPay   = $derived(cellSymId ? (PAYTABLE[cellSymId] ?? null) : null);
  const cellWin   = $derived(isCellSel ? (game.wins.find(w => w.row === cellRow) ?? null) : null);

  function set(key, value) {
    if (!selectedEl) return;
    let v = value;
    if (['x','y','width','height'].includes(key)) v = parseFloat(value) || 0;
    updateElement(selection.id, { [key]: v });
  }
</script>

<div class="props-panel">
  <div class="section-title">Properties</div>

  {#if !selection.id}
    <!-- Nothing selected -->
    <div class="empty-state">
      <div class="empty-icon">◈</div>
      <p>Select an element on the canvas or in the layer list.</p>
    </div>

  {:else if isUISel && uiSpec && uiLay}
    <!-- UI element selected -->
    <div class="prop-group">
      <div class="prop-header">UI Element</div>
      <div class="prop-row">
        <span class="lbl">Name</span>
        <div class="badge">{uiSpec.label}</div>
      </div>
      <div class="prop-row">
        <span class="lbl">Group</span>
        <div class="badge">{uiSpec.group}</div>
      </div>
      {#if uiSpr}
        <div class="prop-row">
          <span class="lbl">Image</span>
          <div class="ui-thumb-wrap">
            <img src={uiSpr.src} alt={uiSpr.name} class="ui-thumb" />
            <span class="ui-thumb-name">{uiSpr.name}</span>
          </div>
        </div>
      {:else}
        <div class="prop-row">
          <span class="lbl">Image</span>
          <div class="badge" style="opacity:0.45;">None assigned</div>
        </div>
      {/if}
    </div>

    <div class="prop-group">
      <div class="prop-header">Position
        <button class="reset-btn" onclick={resetUIToSpec} title="Reset to SDK defaults">↺ Reset</button>
      </div>
      <div class="prop-row">
        <span class="lbl">X %</span>
        <input type="number" value={uiLay.x.toFixed(1)} step="0.5" min="0" max="100"
          oninput={(e) => setUI('x', e.target.value)} />
      </div>
      <div class="prop-row">
        <span class="lbl">Y %</span>
        <input type="number" value={uiLay.y.toFixed(1)} step="0.5" min="0" max="100"
          oninput={(e) => setUI('y', e.target.value)} />
      </div>
    </div>

    <div class="prop-group">
      <div class="prop-header">Size (virtual px)</div>
      <div class="prop-row">
        <span class="lbl">Width</span>
        <input type="number" value={Math.round(uiLay.w)} min="10"
          oninput={(e) => setUI('w', e.target.value)} />
      </div>
      <div class="prop-row">
        <span class="lbl">Height</span>
        <input type="number" value={Math.round(uiLay.h)} min="10"
          oninput={(e) => setUI('h', e.target.value)} />
      </div>
    </div>

    <div class="prop-group">
      <div class="prop-header">Appearance</div>
      <div class="prop-row">
        <span class="lbl">Opacity</span>
        <input type="range" min="0" max="1" step="0.05" value={uiLay.opacity}
          oninput={(e) => setUI('opacity', e.target.value)} style="flex:1;" />
        <span class="badge">{(uiLay.opacity * 100).toFixed(0)}%</span>
      </div>
      <div class="prop-row">
        <span class="lbl">Visible</span>
        <input type="checkbox" checked={uiLay.visible}
          onchange={(e) => setUI('visible', e.target.checked)} />
      </div>
    </div>

    <div class="prop-group">
      <div class="prop-header">SDK Reference</div>
      <div class="spec-chips">
        <span class="spec-chip gen">⚙ Gen {uiSpec.genW}×{uiSpec.genH}</span>
        <span class="spec-chip sdk">📐 SDK {uiSpec.sdkW}×{uiSpec.sdkH}</span>
      </div>
      <div class="spec-note">{uiSpec.note}</div>
    </div>

  {:else if isCellSel}
    <!-- Reel cell selected -->
    <div class="prop-group">
      <div class="prop-header">Reel Cell</div>

      <div class="prop-row">
        <span class="lbl">Column</span>
        <div class="badge">{cellCol + 1}</div>
      </div>
      <div class="prop-row">
        <span class="lbl">Row</span>
        <div class="badge">{cellRow + 1}</div>
      </div>
      <div class="prop-row">
        <span class="lbl">Symbol</span>
        {#if cellSym}
          <span
            class="sym-pill"
            style="background:{cellSym.hex}22; color:{cellSym.hex}; border-color:{cellSym.hex}55;"
          >{cellSym.label}</span>
        {/if}
      </div>

      {#if cellWin}
        <div class="win-badge">
          WIN ROW {cellWin.row + 1} · {cellWin.count}× {cellWin.symbol.toUpperCase()}
          <span class="win-payout">+{(cellWin.payout * game.bet / 10).toFixed(0)}</span>
        </div>
      {/if}
    </div>

    {#if cellPay}
      <div class="prop-group">
        <div class="prop-header">Paytable — {cellSym?.label ?? ''}</div>
        {#each Object.entries(cellPay) as [count, mult]}
          <div class="prop-row">
            <span class="lbl">{count}× match</span>
            <div class="badge gold">{mult}×</div>
          </div>
        {/each}
      </div>
    {/if}

    <div class="prop-group">
      <div class="prop-header">Cell Dimensions</div>
      <div class="prop-row">
        <span class="lbl">Width</span>
        <input type="number" value={config.cellW} min="40" max="200"
          oninput={(e) => { config.cellW = +e.target.value; }} />
      </div>
      <div class="prop-row">
        <span class="lbl">Height</span>
        <input type="number" value={config.cellH} min="40" max="200"
          oninput={(e) => { config.cellH = +e.target.value; }} />
      </div>
      <div class="prop-row">
        <span class="lbl">Gap</span>
        <input type="number" value={config.gap} min="0" max="20"
          oninput={(e) => { config.gap = +e.target.value; }} />
      </div>
    </div>

  {:else if selectedEl}
    <!-- Scene element selected -->
    <div class="prop-group">
      <div class="prop-header">Identity</div>
      <div class="prop-row">
        <span class="lbl">Label</span>
        <input type="text" value={selectedEl.label}
          oninput={(e) => set('label', e.target.value)} />
      </div>
      <div class="prop-row">
        <span class="lbl">Type</span>
        <div class="badge">{selectedEl.type}</div>
      </div>
    </div>

    <div class="prop-group">
      <div class="prop-header">Transform</div>
      <div class="prop-row">
        <span class="lbl">X</span>
        <input type="number" value={selectedEl.x}
          oninput={(e) => set('x', e.target.value)} />
      </div>
      <div class="prop-row">
        <span class="lbl">Y</span>
        <input type="number" value={selectedEl.y}
          oninput={(e) => set('y', e.target.value)} />
      </div>
      <div class="prop-row">
        <span class="lbl">Width</span>
        <input type="number" value={selectedEl.width}
          oninput={(e) => set('width', e.target.value)} />
      </div>
      <div class="prop-row">
        <span class="lbl">Height</span>
        <input type="number" value={selectedEl.height}
          oninput={(e) => set('height', e.target.value)} />
      </div>
    </div>

    <div class="prop-group">
      <div class="prop-header">Appearance</div>
      <div class="prop-row">
        <span class="lbl">Color</span>
        <div class="color-row">
          <input type="color" value={selectedEl.color ?? '#4488ff'}
            oninput={(e) => set('color', e.target.value)} />
          <input type="text" value={selectedEl.color ?? '#4488ff'}
            style="font-size:10px;"
            oninput={(e) => set('color', e.target.value)} />
        </div>
      </div>
      {#if selectedEl.text !== undefined}
        <div class="prop-row">
          <span class="lbl">Text</span>
          <input type="text" value={selectedEl.text ?? ''}
            oninput={(e) => set('text', e.target.value)} />
        </div>
      {/if}
      <div class="prop-row">
        <span class="lbl">Visible</span>
        <input type="checkbox" checked={selectedEl.visible}
          onchange={(e) => set('visible', e.target.checked)} />
      </div>
    </div>
  {/if}

  <!-- ── Game state summary ── -->
  <div class="game-summary">
    <div class="summary-title">Game State</div>
    <div class="stat-row">
      <span class="stat-lbl">Balance</span>
      <span class="stat-val gold">{game.balance.toFixed(0)}</span>
    </div>
    <div class="stat-row">
      <span class="stat-lbl">Bet</span>
      <span class="stat-val">{game.bet}</span>
    </div>
    <div class="stat-row">
      <span class="stat-lbl">Last Win</span>
      <span class="stat-val" class:red={game.lastWin > 0}>{game.lastWin.toFixed(0)}</span>
    </div>
    <div class="stat-row">
      <span class="stat-lbl">Spins</span>
      <span class="stat-val">{game.spinCount}</span>
    </div>
    {#if game.spinning}
      <div class="spin-status">● Spinning…</div>
    {/if}
    {#if game.wins.length > 0 && !game.spinning}
      <div class="win-list">
        {#each game.wins as w}
          <div class="win-item">
            Row {w.row + 1}: {w.count}× {w.symbol} → +{(w.payout * game.bet / 10).toFixed(0)}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .props-panel {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 32px 16px;
    text-align: center;
    color: var(--text3);
  }
  .empty-icon { font-size: 28px; opacity: 0.3; }
  .empty-state p { font-size: 11px; line-height: 1.6; }

  .prop-group {
    border-bottom: 1px solid var(--border);
    padding-bottom: 6px;
  }

  .prop-header {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    color: var(--blue);
    padding: 8px 12px 4px;
    opacity: 0.75;
  }

  .prop-row {
    display: flex;
    align-items: center;
    padding: 3px 12px;
    gap: 8px;
  }

  .lbl {
    flex: 0 0 50px;
    font-size: 10px;
    color: var(--text2);
    text-align: right;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }

  .prop-row input[type="number"],
  .prop-row input[type="text"] {
    flex: 1;
    min-width: 0;
  }

  .prop-row input[type="checkbox"] {
    accent-color: var(--blue);
  }

  .badge {
    background: var(--panel3);
    border: 1px solid var(--border2);
    border-radius: var(--radius);
    color: var(--text2);
    font-size: 10px;
    padding: 2px 8px;
  }
  .badge.gold { color: var(--gold); border-color: #f0a50044; }

  .sym-pill {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 10px;
    border-radius: 10px;
    border: 1px solid;
  }

  .color-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
  }

  .win-badge {
    margin: 5px 12px;
    background: rgba(233,69,96,0.1);
    border: 1px solid rgba(233,69,96,0.35);
    border-radius: var(--radius);
    padding: 5px 10px;
    font-size: 10px;
    color: var(--accent);
    display: flex;
    justify-content: space-between;
  }
  .win-payout { color: var(--gold); font-weight: 700; }

  /* Game summary */
  .game-summary {
    margin-top: auto;
    border-top: 1px solid var(--border);
    padding-bottom: 10px;
  }
  .summary-title {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: var(--text3);
    padding: 8px 12px 5px;
    border-bottom: 1px solid var(--border);
  }

  .stat-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 3px 12px;
  }
  .stat-lbl { font-size: 10px; color: var(--text2); }
  .stat-val  { font-size: 11px; color: var(--text); font-weight: 600; }
  .stat-val.gold { color: var(--gold); }
  .stat-val.red  { color: var(--accent); }

  .spin-status {
    font-size: 10px;
    color: var(--accent);
    padding: 4px 12px;
    animation: blink 0.9s infinite;
  }
  @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0.3} }

  .win-list {
    margin: 4px 12px;
    background: rgba(233,69,96,0.07);
    border: 1px solid rgba(233,69,96,0.2);
    border-radius: var(--radius);
    padding: 5px 8px;
  }
  .win-item {
    font-size: 10px;
    color: var(--accent);
    padding: 1px 0;
  }

  /* UI Element inspector */
  .prop-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .reset-btn {
    font-size: 9px;
    padding: 1px 7px;
    background: var(--panel3);
    border: 1px solid var(--border2);
    border-radius: 3px;
    color: var(--text2);
    cursor: pointer;
    margin-right: 4px;
  }
  .reset-btn:hover { border-color: var(--blue); color: var(--text); }

  .ui-thumb-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 0;
  }
  .ui-thumb {
    width: 36px;
    height: 36px;
    object-fit: contain;
    border: 1px solid var(--border2);
    border-radius: 3px;
    background: var(--panel3);
    flex-shrink: 0;
  }
  .ui-thumb-name {
    font-size: 9px;
    color: var(--text2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .spec-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 4px 12px;
  }
  .spec-chip {
    font-size: 9px;
    padding: 2px 6px;
    border-radius: 3px;
    border: 1px solid var(--border2);
    color: var(--text3);
  }
  .spec-chip.gen { color: #a78bfa; border-color: rgba(167,139,250,0.3); }
  .spec-chip.sdk { color: var(--cyan); border-color: rgba(0,212,255,0.3); }

  .spec-note {
    font-size: 9px;
    color: var(--text3);
    padding: 0 12px 8px;
    line-height: 1.5;
    opacity: 0.7;
  }
</style>
