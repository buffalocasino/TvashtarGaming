<script>
  import {
    elements, selection, game, config,
    selectElement, addElement, removeElement, updateElement,
    SYMBOLS
  } from './store.svelte.js';

  const SYMBOL_ICONS = {
    seven:   '🎰', bar: '📊', wild: '⭐', cherry: '🍒',
    bell:    '🔔', star: '✨', diamond: '💎', lemon: '🍋',
  };

  const TYPE_ICONS = {
    background: '▪', frame: '▣', text: 'T', rect: '▬', overlay: '◈',
  };

  function iconFor(el) {
    return TYPE_ICONS[el.type] ?? '◈';
  }

  // Build "virtual" reel-cell entries from game.grid for display
  const cellLayers = $derived(
    Array.from({ length: config.cols }, (_, c) =>
      Array.from({ length: config.rows }, (_, r) => ({
        id: `cell_${c}_${r}`,
        label: `Reel ${c + 1} Row ${r + 1}`,
        symId: game.grid[c]?.[r] ?? 'seven',
        col: c, row: r,
      }))
    ).flat()
  );

  function isSelected(id) {
    return selection.id === id;
  }

  function toggleVisible(e, el) {
    e.stopPropagation();
    updateElement(el.id, { visible: !el.visible });
  }
</script>

<div class="layer-panel">
  <div class="section-title">Layers</div>

  <!-- Static elements -->
  <div class="group-label">Scene</div>
  {#each elements as el (el.id)}
    <div
      class="layer-row"
      class:selected={isSelected(el.id)}
      onclick={() => selectElement(el.id)}
      role="button"
      tabindex="0"
      onkeydown={(e) => e.key === 'Enter' && selectElement(el.id)}
    >
      <span class="icon">{iconFor(el)}</span>
      <span class="name" class:dim={!el.visible}>{el.label}</span>
      <button
        class="vis-btn"
        onclick={(e) => toggleVisible(e, el)}
        title={el.visible ? 'Hide' : 'Show'}
      >{el.visible ? '👁' : '🚫'}</button>
    </div>
  {/each}

  <!-- Add element buttons -->
  <div class="add-row">
    <button onclick={() => addElement('text')} title="Add text label">+ Text</button>
    <button onclick={() => addElement('rect')} title="Add rectangle">+ Rect</button>
  </div>

  <!-- Reel cells -->
  <div class="group-label" style="margin-top:8px;">Reel Cells ({config.cols}×{config.rows})</div>
  <div class="cell-grid">
    {#each cellLayers as cell (cell.id)}
      {@const sym = SYMBOLS.find(s => s.id === cell.symId)}
      <div
        class="cell-row"
        class:selected={isSelected(cell.id)}
        onclick={() => selectElement(cell.id)}
        role="button"
        tabindex="0"
        onkeydown={(e) => e.key === 'Enter' && selectElement(cell.id)}
      >
        <span class="sym-dot" style="background:{sym?.hex ?? '#888'}"></span>
        <span class="cell-label">C{cell.col + 1}R{cell.row + 1}</span>
        <span class="sym-name">{sym?.label ?? '?'}</span>
      </div>
    {/each}
  </div>

  <!-- Paytable quick reference -->
  <div class="group-label" style="margin-top:8px;">Symbols</div>
  <div class="sym-list">
    {#each SYMBOLS as sym}
      <div class="sym-entry">
        <span class="sym-dot" style="background:{sym.hex}"></span>
        <span class="sym-id">{sym.label}</span>
      </div>
    {/each}
  </div>
</div>

<style>
  .layer-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .group-label {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: var(--text3);
    padding: 6px 10px 3px;
  }

  .layer-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    cursor: pointer;
    border-bottom: 1px solid transparent;
    transition: background 0.1s;
    border-left: 2px solid transparent;
  }
  .layer-row:hover { background: var(--panel3); }
  .layer-row.selected {
    background: rgba(68, 136, 255, 0.1);
    border-left-color: var(--blue);
  }

  .icon {
    font-size: 10px;
    color: var(--text3);
    width: 14px;
    flex-shrink: 0;
  }

  .name {
    flex: 1;
    font-size: 11px;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name.dim { color: var(--text3); }

  .vis-btn {
    background: none;
    border: none;
    padding: 0;
    font-size: 11px;
    cursor: pointer;
    opacity: 0.5;
    line-height: 1;
  }
  .vis-btn:hover { opacity: 1; background: none; }

  .add-row {
    display: flex;
    gap: 4px;
    padding: 4px 10px;
  }
  .add-row button {
    flex: 1;
    font-size: 10px;
    padding: 3px 4px;
  }

  .cell-grid {
    display: flex;
    flex-direction: column;
  }

  .cell-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    cursor: pointer;
    transition: background 0.1s;
    border-left: 2px solid transparent;
  }
  .cell-row:hover { background: var(--panel3); }
  .cell-row.selected {
    background: rgba(0, 212, 255, 0.08);
    border-left-color: var(--cyan);
  }

  .sym-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .cell-label {
    font-size: 10px;
    color: var(--text2);
    width: 36px;
    flex-shrink: 0;
  }

  .sym-name {
    font-size: 10px;
    color: var(--text);
  }

  .sym-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1px;
    padding: 4px 10px 10px;
  }

  .sym-entry {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 2px 0;
  }

  .sym-id {
    font-size: 10px;
    color: var(--text2);
  }
</style>
