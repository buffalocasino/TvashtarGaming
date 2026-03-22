<script>
  import { sprites, symbolMap, SYMBOLS, background, uiAssets, uiLayout, removeBackground, downloadDataURL } from './store.svelte.js';
  import { UI_ELEMENTS, UI_GROUPS, UI_SPECS, SYMBOL_SPECS } from './uiSpecs.js';

  // ── Library / symbol map state ────────────────────────────────
  let activeTab     = $state('symbols'); // 'symbols' | 'background' | 'ui' | 'library'
  let dragOver      = $state(false);
  let selSpriteId   = $state(null);
  let directSymId   = $state(null);
  let directBgState = $state(null); // which bg state is being assigned
  let fileInputEl   = $state(null);
  let bgFileInputEl = $state(null);

  // ── BG removal state ──────────────────────────────────────────
  let removingId    = $state(null);  // sprite id being processed
  let tolerance     = $state(28);   // 0–100

  function makeId() { return Math.random().toString(36).slice(2, 9); }

  function readFile(file) {
    return new Promise((res) => {
      const r = new FileReader();
      r.onload = (e) => res(e.target.result);
      r.readAsDataURL(file);
    });
  }

  async function importFiles(fileList) {
    const added = [];
    for (const file of fileList) {
      if (!file.type.startsWith('image/')) continue;
      const src  = await readFile(file);
      const name = file.name.replace(/\.[^.]+$/, '');
      const id   = makeId();
      sprites.push({ id, name, src });
      added.push(id);
    }
    if (added.length) selSpriteId = added[added.length - 1];
  }

  async function handleFilePick(e) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    if (directSymId) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        const src  = await readFile(file);
        const name = file.name.replace(/\.[^.]+$/, '');
        const id   = makeId();
        sprites.push({ id, name, src });
        symbolMap[directSymId] = id;
        selSpriteId = id;
      }
    } else {
      await importFiles(files);
    }
    directSymId = null;
    e.target.value = '';
  }

  async function handleBgFilePick(e) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) { e.target.value = ''; return; }
    const src  = await readFile(file);
    const name = file.name.replace(/\.[^.]+$/, '');
    const id   = makeId();
    sprites.push({ id, name, src });
    if (directBgState) {
      background.states[directBgState].imageId = id;
    }
    directBgState = null;
    e.target.value = '';
  }

  function openLibraryPicker() { directSymId = null; fileInputEl?.click(); }
  function openSymbolPicker(symId) { directSymId = symId; fileInputEl?.click(); }
  function openBgPicker(state) { directBgState = state; bgFileInputEl?.click(); }

  function assignSelected(symId) {
    if (!selSpriteId) return;
    symbolMap[symId] = selSpriteId;
  }

  function unassign(symId) { delete symbolMap[symId]; }

  function removeSprite(id) {
    const idx = sprites.findIndex(s => s.id === id);
    if (idx !== -1) sprites.splice(idx, 1);
    for (const k of Object.keys(symbolMap)) {
      if (symbolMap[k] === id) delete symbolMap[k];
    }
    // Also clear any bg state assignments
    for (const st of Object.values(background.states)) {
      if (st.imageId === id) st.imageId = null;
    }
    if (selSpriteId === id) selSpriteId = null;
  }

  function assignedSprite(symId) {
    const sid = symbolMap[symId];
    return sid ? sprites.find(s => s.id === sid) ?? null : null;
  }

  function bgSprite(state) {
    const sid = background.states[state]?.imageId;
    return sid ? sprites.find(s => s.id === sid) ?? null : null;
  }

  function clearBgState(state) {
    background.states[state].imageId = null;
  }

  async function applyBgRemoval(spriteId) {
    const spr = sprites.find(s => s.id === spriteId);
    if (!spr) return;
    removingId = spriteId;
    try {
      const result = await removeBackground(spr.src, tolerance);
      spr.src = result;
      // Bust texture cache: invalidate by appending a cache-breaker flag
      spr._bgRemoved = true;
    } finally {
      removingId = null;
    }
  }

  function downloadSprite(spr) {
    downloadDataURL(spr.name + '.png', spr.src);
  }

  // ── UI element file handler ────────────────────────────────────
  let uiFileInputEl  = $state(null);
  let directUiId     = $state(null);   // which UI slot is being assigned
  let expandedUiId   = $state(null);   // which slot has layout controls open

  async function handleUiFilePick(e) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) { e.target.value = ''; return; }
    const src  = await readFile(file);
    const name = file.name.replace(/\.[^.]+$/, '');
    const id   = makeId();
    sprites.push({ id, name, src });
    if (directUiId) uiAssets[directUiId] = id;
    directUiId = null;
    e.target.value = '';
  }

  function openUiPicker(elId) { directUiId = elId; uiFileInputEl?.click(); }
  function unassignUi(elId) { delete uiAssets[elId]; }

  function uiSprite(elId) {
    const sid = uiAssets[elId];
    return sid ? sprites.find(s => s.id === sid) ?? null : null;
  }

  function assignSelectedToUi(elId) {
    if (!selSpriteId) return;
    uiAssets[elId] = selSpriteId;
  }

  const uiAssignedCount = $derived(Object.keys(uiAssets).length);

  const mappedCount = $derived(SYMBOLS.filter(s => symbolMap[s.id]).length);
  const BG_STATES = ['idle', 'win', 'big_win', 'bonus', 'free_spins', 'near_miss'];
  const BG_STATE_LABELS = { idle: 'Idle', win: 'Win', big_win: 'Big Win', bonus: 'Bonus', free_spins: 'Free Spins', near_miss: 'Near Miss' };
</script>

<!-- Hidden file inputs -->
<input bind:this={fileInputEl}   type="file" accept="image/*" multiple style="display:none" onchange={handleFilePick} />
<input bind:this={bgFileInputEl} type="file" accept="image/*" style="display:none" onchange={handleBgFilePick} />
<input bind:this={uiFileInputEl} type="file" accept="image/*" style="display:none" onchange={handleUiFilePick} />

<div class="asset-panel">

  <!-- ── Tabs ──────────────────────────────────────────────── -->
  <div class="tabs">
    <button class="tab" class:active={activeTab === 'symbols'} onclick={() => activeTab = 'symbols'}>
      Symbols
      {#if mappedCount > 0}<span class="badge">{mappedCount}</span>{/if}
    </button>
    <button class="tab" class:active={activeTab === 'background'} onclick={() => activeTab = 'background'}>BGs</button>
    <button class="tab" class:active={activeTab === 'ui'} onclick={() => activeTab = 'ui'}>
      UI
      {#if uiAssignedCount > 0}<span class="badge">{uiAssignedCount}</span>{/if}
    </button>
    <button class="tab" class:active={activeTab === 'library'} onclick={() => activeTab = 'library'}>
      Lib
      {#if sprites.length > 0}<span class="badge">{sprites.length}</span>{/if}
    </button>
  </div>

  <!-- ══════════════ SYMBOLS TAB ══════════════ -->
  {#if activeTab === 'symbols'}

    <!-- Drop zone -->
    <div
      class="drop-zone" class:over={dragOver}
      role="button" tabindex="0"
      onclick={openLibraryPicker}
      onkeydown={(e) => e.key === 'Enter' && openLibraryPicker()}
      ondragover={(e) => { e.preventDefault(); dragOver = true; }}
      ondragleave={() => dragOver = false}
      ondrop={(e) => { e.preventDefault(); dragOver = false; importFiles(e.dataTransfer.files); }}
    >
      <span class="dz-icon">⊕</span>
      <span class="dz-text">Drop images or click to import</span>
      <span class="dz-sub">PNG · JPG · WebP · SVG · GIF</span>
    </div>

    <div class="section-title">
      Symbol Map
      <span class="hint-badge">{mappedCount}/{SYMBOLS.length} mapped</span>
    </div>
    {#if selSpriteId}
      <div class="assign-hint">✓ Image selected — click a symbol row to assign</div>
    {/if}

    <div class="sym-map">
      {#each SYMBOLS as sym}
        {@const asgn = assignedSprite(sym.id)}
        <div
          class="sym-row"
          class:mapped={!!asgn}
          class:assignable={!!selSpriteId}
          role="button" tabindex="0"
          title={selSpriteId ? `Assign selected image to ${sym.label}` : asgn ? `${sym.label} → ${asgn.name}` : sym.label}
          onclick={() => selSpriteId && assignSelected(sym.id)}
          onkeydown={(e) => e.key === 'Enter' && selSpriteId && assignSelected(sym.id)}
        >
          <span class="sym-dot" style="background:{sym.hex}"></span>
          <span class="sym-id" style="color:{sym.hex}">{sym.id}</span>
          <span class="sym-label">{sym.label}</span>

          <div class="sym-thumb-wrap">
            {#if asgn}
              <img src={asgn.src} class="sym-thumb" alt={asgn.name} title={asgn.name} />
            {:else}
              <span class="sym-none">—</span>
            {/if}
          </div>

          <div class="sym-btns">
            <button class="icon-btn" title="Browse & assign to {sym.id}"
              onclick={(e) => { e.stopPropagation(); openSymbolPicker(sym.id); }}>📂</button>
            {#if asgn}
              <button class="icon-btn" title="Remove background from this image"
                onclick={(e) => { e.stopPropagation(); applyBgRemoval(symbolMap[sym.id]); }}
                disabled={removingId === symbolMap[sym.id]}
              >{removingId === symbolMap[sym.id] ? '…' : '✂'}</button>
              <button class="icon-btn red" title="Clear assignment"
                onclick={(e) => { e.stopPropagation(); unassign(sym.id); }}>✕</button>
            {/if}
          </div>
        </div>
      {/each}
    </div>

    <!-- BG removal settings -->
    <div class="bg-removal-bar">
      <span class="lbl">BG Tolerance</span>
      <input type="range" min="5" max="80" bind:value={tolerance} style="flex:1;min-width:0;" />
      <span class="tol-val">{tolerance}</span>
    </div>

    <div class="tip">
      <strong>Tip:</strong> Click 📂 next to a symbol to import + assign in one step.
      Use ✂ to auto-remove solid backgrounds. SDK names: wild, scatter, seven, etc.
    </div>

  <!-- ══════════════ BACKGROUND TAB ══════════════ -->
  {:else if activeTab === 'background'}

    <!-- Fallback color -->
    <div class="prop-section">
      <div class="section-title" style="border:none;padding-bottom:6px;">Fallback Color</div>
      <div class="cfg-row">
        <span class="lbl">BG Color</span>
        <div class="color-row">
          <input type="color" bind:value={background.color} />
          <input type="text" bind:value={background.color} style="font-size:10px;" />
        </div>
      </div>
    </div>

    <div class="section-title">Per-State Background Images</div>
    <div class="bg-hint">Each game animation state can have its own background image. Falls back to color above.</div>

    <div class="bg-states">
      {#each BG_STATES as state}
        {@const spr = bgSprite(state)}
        <div class="bg-state-row">
          <div class="bg-state-header">
            <span class="state-dot" class:active={spr !== null}></span>
            <span class="state-name">{BG_STATE_LABELS[state]}</span>
            <code class="state-code">{state}</code>
          </div>

          {#if spr}
            <div class="bg-preview-wrap">
              <img src={spr.src} class="bg-preview" alt={state} />
              <div class="bg-preview-name">{spr.name}</div>
              <div class="bg-preview-btns">
                <button class="icon-btn" title="Replace" onclick={() => openBgPicker(state)}>📂</button>
                <button class="icon-btn" title="Remove background from image"
                  onclick={() => applyBgRemoval(background.states[state].imageId)}
                  disabled={removingId === background.states[state].imageId}
                >{removingId === background.states[state].imageId ? '…' : '✂'}</button>
                <button class="icon-btn red" title="Clear" onclick={() => clearBgState(state)}>✕</button>
              </div>
            </div>
          {:else}
            <button class="bg-add-btn" onclick={() => openBgPicker(state)}>
              ⊕ Assign image for {BG_STATE_LABELS[state]}
            </button>
          {/if}
        </div>
      {/each}
    </div>

    <!-- BG removal settings for bg images -->
    <div class="bg-removal-bar">
      <span class="lbl">BG Tolerance</span>
      <input type="range" min="5" max="80" bind:value={tolerance} style="flex:1;min-width:0;" />
      <span class="tol-val">{tolerance}</span>
    </div>

    <div class="tip">
      <strong>Tip:</strong> Assign a different image to each game state (idle, win, bonus…).
      ✂ removes solid-color backgrounds. The SDK exports each as <code>bg_idle.png</code>, <code>bg_win.png</code>, etc.
    </div>

  <!-- ══════════════ UI ELEMENTS TAB ══════════════ -->
  {:else if activeTab === 'ui'}

    <!-- Import drop zone -->
    <div
      class="drop-zone" class:over={dragOver}
      role="button" tabindex="0"
      onclick={openLibraryPicker}
      onkeydown={(e) => e.key === 'Enter' && openLibraryPicker()}
      ondragover={(e) => { e.preventDefault(); dragOver = true; }}
      ondragleave={() => dragOver = false}
      ondrop={(e) => { e.preventDefault(); dragOver = false; importFiles(e.dataTransfer.files); }}
    >
      <span class="dz-icon">⊕</span>
      <span class="dz-text">Drop UI images or click to add to library</span>
      <span class="dz-sub">Then assign to a slot below</span>
    </div>

    {#if selSpriteId}
      <div class="assign-hint">✓ Image selected — click a slot to assign it</div>
    {/if}

    <!-- Groups -->
    {#each UI_GROUPS as group}
      <div class="ui-group-header">{group}</div>

      {#each UI_ELEMENTS.filter(e => e.group === group) as el}
        {@const spr = uiSprite(el.id)}
        {@const layout = uiLayout[el.id]}
        {@const spec = UI_SPECS[el.id]}
        <div
          class="ui-slot-row"
          class:ui-assigned={!!spr}
          class:ui-assignable={!!selSpriteId}
          role="button" tabindex="0"
          title={selSpriteId ? `Assign to ${el.label}` : el.desc}
          onclick={() => selSpriteId && assignSelectedToUi(el.id)}
          onkeydown={(e) => e.key === 'Enter' && selSpriteId && assignSelectedToUi(el.id)}
        >
          <!-- Left: icon + label -->
          <span class="ui-slot-icon">{el.icon}</span>
          <div class="ui-slot-info">
            <span class="ui-slot-label">{el.label}</span>
            <div class="ui-slot-meta">
              <span class="ui-slot-id">{el.id}</span>
              {#if spec}
                <span class="ui-sdk-size" title="SDK virtual size: {spec.sdkW}×{spec.sdkH}px | Generate at: {spec.genW}×{spec.genH}px">
                  📐 {spec.sdkW}×{spec.sdkH}
                </span>
              {/if}
            </div>
          </div>

          <!-- Thumbnail or placeholder -->
          <div class="ui-thumb-wrap" class:checkered={!!spr}>
            {#if spr}
              <img src={spr.src} class="ui-thumb" alt={el.label} />
            {:else}
              <span class="ui-thumb-none">—</span>
            {/if}
          </div>

          <!-- Action buttons -->
          <div class="ui-slot-btns" role="none" onclick={(e) => e.stopPropagation()} onkeydown={() => {}}>
            <button class="icon-btn" title="Browse & assign image" onclick={() => openUiPicker(el.id)}>📂</button>
            {#if spr}
              <button class="icon-btn" title="Remove background"
                onclick={() => applyBgRemoval(uiAssets[el.id])}
                disabled={removingId === uiAssets[el.id]}
              >{removingId === uiAssets[el.id] ? '…' : '✂'}</button>
              <button class="icon-btn" title="Download"
                onclick={() => downloadSprite(spr)}>↓</button>
              <button class="icon-btn red" title="Clear assignment"
                onclick={() => unassignUi(el.id)}>✕</button>
            {/if}
            <!-- Expand/collapse layout controls -->
            {#if layout}
              <button class="icon-btn expand-btn"
                class:active={expandedUiId === el.id}
                title="Layout settings"
                onclick={() => expandedUiId = expandedUiId === el.id ? null : el.id}
              >⚙</button>
            {/if}
          </div>
        </div>

        <!-- Layout controls (collapsible) -->
        {#if expandedUiId === el.id && layout && spec}
          <div class="ui-layout-panel">
            <!-- SDK reference sizes -->
            <div class="ulp-spec-row">
              <span class="ulp-spec-chip gen" title="Recommended ComfyUI generation size">🎨 Gen {spec.genW}×{spec.genH}px</span>
              <span class="ulp-spec-chip sdk" title="SDK virtual pixel size (1920×1080 space)">📐 SDK {spec.sdkW}×{spec.sdkH}virt</span>
              <button class="ulp-reset-btn" title="Reset to SDK defaults"
                onclick={() => { layout.x = spec.x; layout.y = spec.y; layout.w = spec.sdkW; layout.h = spec.sdkH; layout.opacity = 1; }}>↺ Reset</button>
            </div>
            <div class="ulp-source-note" title={spec.note}>{spec.note}</div>
            <div class="ulp-row">
              <label class="ulp-lbl" title="X position as % of canvas width">X%</label>
              <input type="number" bind:value={layout.x} min="0" max="100" step="0.5" class="ulp-num" />
              <label class="ulp-lbl" title="Y position as % of canvas height">Y%</label>
              <input type="number" bind:value={layout.y} min="0" max="100" step="0.5" class="ulp-num" />
            </div>
            <div class="ulp-row">
              <label class="ulp-lbl">W px</label>
              <input type="number" bind:value={layout.w} min="1" max="1920" class="ulp-num" />
              <label class="ulp-lbl">H px</label>
              <input type="number" bind:value={layout.h} min="1" max="1080" class="ulp-num" />
            </div>
            <div class="ulp-row">
              <label class="ulp-lbl">Opacity</label>
              <input type="range" bind:value={layout.opacity} min="0" max="1" step="0.05" style="flex:1;min-width:0;" />
              <span class="ulp-val">{layout.opacity.toFixed(2)}</span>
            </div>
            <div class="ulp-row">
              <label class="ulp-lbl">Visible</label>
              <input type="checkbox" bind:checked={layout.visible} style="accent-color:var(--blue);" />
              <span class="ulp-hint">Shows on canvas overlay</span>
            </div>
          </div>
        {/if}

      {/each}
    {/each}

    <!-- BG removal + tolerance -->
    <div class="bg-removal-bar">
      <span class="lbl">BG Tolerance</span>
      <input type="range" min="5" max="80" bind:value={tolerance} style="flex:1;min-width:0;" />
      <span class="tol-val">{tolerance}</span>
    </div>

    <div class="tip">
      <strong>Tip:</strong> Click 📂 to browse and assign an image to each UI slot.
      Use ⚙ to set the position &amp; size of each element on the game canvas.
      Visible elements render as overlays on top of the reels.
    </div>

  <!-- ══════════════ LIBRARY TAB ══════════════ -->
  {:else}

    <div
      class="drop-zone" class:over={dragOver}
      role="button" tabindex="0"
      onclick={openLibraryPicker}
      onkeydown={(e) => e.key === 'Enter' && openLibraryPicker()}
      ondragover={(e) => { e.preventDefault(); dragOver = true; }}
      ondragleave={() => dragOver = false}
      ondrop={(e) => { e.preventDefault(); dragOver = false; importFiles(e.dataTransfer.files); }}
    >
      <span class="dz-icon">⊕</span>
      <span class="dz-text">Drop images or click to import</span>
      <span class="dz-sub">PNG · JPG · WebP · SVG · GIF</span>
    </div>

    <div class="section-title">
      Library ({sprites.length})
      {#if selSpriteId}<span class="hint-badge">selected — click symbol to assign</span>{/if}
    </div>

    {#if sprites.length > 0}
      <!-- BG removal toolbar -->
      <div class="bg-removal-bar">
        <span class="lbl">BG Tolerance</span>
        <input type="range" min="5" max="80" bind:value={tolerance} style="flex:1;min-width:0;" />
        <span class="tol-val">{tolerance}</span>
      </div>

      <div class="sprite-grid">
        {#each sprites as spr (spr.id)}
          <div
            class="spr-cell" class:sel={selSpriteId === spr.id}
            title={spr.name}
            role="button" tabindex="0"
            onclick={() => selSpriteId = selSpriteId === spr.id ? null : spr.id}
            onkeydown={(e) => e.key === 'Enter' && (selSpriteId = spr.id)}
          >
            <img src={spr.src} alt={spr.name} draggable="false" />
            <span class="spr-name">{spr.name}</span>
            <div class="spr-actions">
              <button class="spr-act-btn" title="Remove background"
                onclick={(e) => { e.stopPropagation(); applyBgRemoval(spr.id); }}
                disabled={removingId === spr.id}
              >{removingId === spr.id ? '…' : '✂'}</button>
              <button class="spr-act-btn" title="Download"
                onclick={(e) => { e.stopPropagation(); downloadSprite(spr); }}>↓</button>
              <button class="spr-act-btn del" title="Remove from library"
                onclick={(e) => { e.stopPropagation(); removeSprite(spr.id); }}>✕</button>
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <div class="empty-library">
        <span>No assets imported yet.</span>
        <span class="hint">Drop images above or click to browse.</span>
      </div>
    {/if}
  {/if}

</div>

<style>
  .asset-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow-y: auto;
    overflow-x: hidden;
  }

  /* ── Tabs ── */
  .tabs {
    display: flex;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }
  .tab {
    flex: 1;
    padding: 6px 4px;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    color: var(--text2);
    cursor: pointer;
    transition: color 0.15s;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .tab:hover { color: var(--text); background: var(--panel2); }
  .tab.active { color: var(--blue); border-bottom-color: var(--blue); }

  .badge {
    background: var(--accent2);
    color: #fff;
    font-size: 8px;
    border-radius: 8px;
    padding: 0 4px;
    min-width: 14px;
    text-align: center;
    line-height: 14px;
  }

  /* ── Drop zone ── */
  .drop-zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    margin: 8px;
    padding: 14px 8px;
    border: 1.5px dashed var(--border2);
    border-radius: 8px;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
    text-align: center;
    flex-shrink: 0;
  }
  .drop-zone:hover, .drop-zone:focus { border-color: var(--blue); background: rgba(68,136,255,0.05); outline: none; }
  .drop-zone.over { border-color: var(--cyan); background: rgba(0,212,255,0.07); }
  .dz-icon { font-size: 20px; color: var(--text3); }
  .dz-text { font-size: 11px; color: var(--text2); }
  .dz-sub  { font-size: 9px;  color: var(--text3); letter-spacing: 0.5px; }

  /* ── Assign hint ── */
  .assign-hint {
    margin: 0 8px 4px;
    padding: 5px 8px;
    background: rgba(0,212,255,0.07);
    border: 1px solid rgba(0,212,255,0.25);
    border-radius: var(--radius);
    font-size: 9px;
    color: var(--cyan);
  }

  /* ── Symbol map ── */
  .sym-map { display: flex; flex-direction: column; }

  .sym-row {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border-bottom: 1px solid var(--border);
    cursor: default;
    transition: background 0.1s;
    border-left: 2px solid transparent;
  }
  .sym-row.assignable { cursor: pointer; }
  .sym-row.assignable:hover { background: rgba(0,212,255,0.05); border-left-color: var(--cyan); }
  .sym-row.mapped { border-left-color: var(--green); }

  .sym-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
  .sym-id  { font-size: 9px; font-weight: 700; width: 44px; flex-shrink: 0; font-family: var(--mono); }
  .sym-label { font-size: 8px; color: var(--text3); width: 28px; flex-shrink: 0; }

  .sym-thumb-wrap { flex: 1; display: flex; align-items: center; justify-content: center; height: 28px; min-width: 0; }
  .sym-thumb { height: 24px; width: 24px; object-fit: contain; border-radius: 3px; border: 1px solid var(--border2); background: var(--panel2); }
  .sym-none { font-size: 10px; color: var(--text3); }

  .sym-btns { display: flex; gap: 2px; flex-shrink: 0; }

  .icon-btn {
    background: none;
    border: 1px solid var(--border2);
    border-radius: 3px;
    padding: 1px 4px;
    font-size: 11px;
    cursor: pointer;
    line-height: 1.2;
    transition: background 0.1s, border-color 0.1s;
  }
  .icon-btn:hover { background: var(--panel3); border-color: var(--blue); }
  .icon-btn:disabled { opacity: 0.4; cursor: wait; }
  .icon-btn.red:hover { background: rgba(233,69,96,0.15); border-color: var(--accent); color: var(--accent); }

  /* ── BG removal bar ── */
  .bg-removal-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    background: var(--panel2);
  }
  .bg-removal-bar .lbl { font-size: 9px; color: var(--text3); white-space: nowrap; text-transform: uppercase; letter-spacing: 0.5px; }
  .tol-val { font-size: 10px; color: var(--cyan); width: 24px; text-align: right; flex-shrink: 0; }

  /* ── Library grid ── */
  .sprite-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
    padding: 4px 8px 8px;
  }
  .spr-cell {
    position: relative;
    border: 1.5px solid var(--border2);
    border-radius: 6px;
    overflow: hidden;
    cursor: pointer;
    background: var(--panel2);
    aspect-ratio: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    transition: border-color 0.12s, background 0.12s;
  }
  .spr-cell:hover { border-color: var(--blue); background: var(--panel3); }
  .spr-cell.sel { border-color: var(--cyan); box-shadow: 0 0 0 2px rgba(0,212,255,0.3); }
  .spr-cell img { width: 100%; aspect-ratio: 1; object-fit: contain; padding: 4px; pointer-events: none; background: repeating-conic-gradient(#1a1a2e 0% 25%, #13131e 0% 50%) 0 0 / 10px 10px; }
  .spr-name { font-size: 8px; color: var(--text2); padding: 0 3px 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; width: 100%; text-align: center; }
  .spr-actions { position: absolute; top: 2px; right: 2px; display: flex; gap: 2px; opacity: 0; transition: opacity 0.15s; }
  .spr-cell:hover .spr-actions { opacity: 1; }
  .spr-act-btn {
    background: rgba(13,13,20,0.85);
    border: none;
    border-radius: 3px;
    color: var(--text2);
    font-size: 9px;
    padding: 1px 4px;
    cursor: pointer;
    line-height: 1.4;
    transition: color 0.1s;
  }
  .spr-act-btn:hover { color: var(--cyan); }
  .spr-act-btn.del:hover { color: var(--accent); }
  .spr-act-btn:disabled { opacity: 0.4; cursor: wait; }

  .empty-library { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 12px; color: var(--text3); font-size: 10px; }
  .hint { font-size: 9px; color: var(--text3); opacity: 0.6; }

  /* ── Background tab ── */
  .prop-section { padding: 4px 0; }
  .cfg-row { display: flex; align-items: center; gap: 8px; padding: 4px 10px; }
  .cfg-row .lbl { flex: 0 0 60px; font-size: 9px; color: var(--text2); text-align: right; text-transform: uppercase; letter-spacing: 0.3px; }
  .color-row { display: flex; align-items: center; gap: 6px; flex: 1; }

  .bg-hint { font-size: 9px; color: var(--text3); padding: 4px 10px 6px; line-height: 1.5; }

  .bg-states { display: flex; flex-direction: column; gap: 2px; padding: 0 8px 8px; }

  .bg-state-row {
    border: 1px solid var(--border2);
    border-radius: 6px;
    overflow: hidden;
    background: var(--panel2);
  }
  .bg-state-header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    border-bottom: 1px solid var(--border);
  }
  .state-dot {
    width: 6px; height: 6px;
    border-radius: 50%;
    background: var(--border2);
    flex-shrink: 0;
    transition: background 0.2s;
  }
  .state-dot.active { background: var(--green); }
  .state-name { font-size: 10px; color: var(--text); font-weight: 600; flex: 1; }
  .state-code { font-size: 8px; color: var(--text3); font-family: var(--mono); }

  .bg-preview-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
  }
  .bg-preview {
    width: 48px;
    height: 32px;
    object-fit: cover;
    border-radius: 3px;
    border: 1px solid var(--border2);
    background: repeating-conic-gradient(#1a1a2e 0% 25%, #13131e 0% 50%) 0 0 / 8px 8px;
    flex-shrink: 0;
  }
  .bg-preview-name { flex: 1; font-size: 9px; color: var(--text2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bg-preview-btns { display: flex; gap: 3px; flex-shrink: 0; }

  .bg-add-btn {
    width: 100%;
    padding: 6px 10px;
    font-size: 9px;
    border: none;
    border-radius: 0;
    color: var(--text3);
    background: none;
    cursor: pointer;
    text-align: left;
    transition: color 0.15s, background 0.15s;
  }
  .bg-add-btn:hover { color: var(--blue); background: rgba(68,136,255,0.06); }

  /* ── Tip ── */
  .hint-badge { font-size: 9px; color: var(--cyan); font-weight: normal; letter-spacing: 0; text-transform: none; margin-left: 4px; opacity: 0.8; }
  .tip { margin: 8px; padding: 8px 10px; background: rgba(68,136,255,0.06); border: 1px solid var(--border2); border-radius: 6px; font-size: 9px; color: var(--text3); line-height: 1.6; flex-shrink: 0; }
  .tip strong { color: var(--text2); }
  .tip code { color: var(--cyan); font-family: var(--mono); font-size: 9px; }

  /* ══ UI Elements tab ══════════════════════════════════════════ */
  .ui-group-header {
    padding: 6px 10px 3px;
    font-size: 8.5px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.7px; color: var(--text3);
    border-bottom: 1px solid var(--border);
    background: var(--panel2); position: sticky; top: 0; z-index: 1;
  }

  .ui-slot-row {
    display: flex; align-items: center; gap: 5px;
    padding: 5px 8px;
    border-bottom: 1px solid var(--border);
    cursor: default; transition: background 0.1s;
  }
  .ui-slot-row:hover { background: var(--panel2); }
  .ui-slot-row.ui-assigned { background: rgba(68,136,255,0.04); }
  .ui-slot-row.ui-assignable { cursor: pointer; }
  .ui-slot-row.ui-assignable:hover { background: rgba(0,212,255,0.07); outline: 1px solid var(--cyan); outline-offset: -1px; }

  .ui-slot-icon { font-size: 13px; flex-shrink: 0; width: 18px; text-align: center; }

  .ui-slot-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .ui-slot-label { font-size: 9.5px; color: var(--text); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ui-slot-id    { font-size: 7.5px; color: var(--text3); font-family: var(--mono); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .ui-thumb-wrap {
    width: 36px; height: 36px; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center;
    border: 1px solid var(--border2); border-radius: 4px;
    background: var(--panel3); overflow: hidden;
  }
  .ui-thumb-wrap.checkered {
    background: repeating-conic-gradient(#1a1a2e 0% 25%, #13131e 0% 50%) 0 0 / 8px 8px;
  }
  .ui-thumb { width: 100%; height: 100%; object-fit: contain; }
  .ui-thumb-none { font-size: 10px; color: var(--text3); }

  .ui-slot-btns { display: flex; gap: 2px; flex-shrink: 0; align-items: center; }
  .expand-btn { color: var(--text3) !important; }
  .expand-btn.active { color: var(--blue) !important; }

  /* Layout controls panel */
  .ui-layout-panel {
    background: var(--panel2); border-bottom: 1px solid var(--border);
    border-left: 2px solid var(--blue); padding: 6px 10px 8px 14px;
    display: flex; flex-direction: column; gap: 5px;
  }
  .ulp-row { display: flex; align-items: center; gap: 5px; }
  .ulp-lbl { font-size: 8.5px; color: var(--text3); text-transform: uppercase; letter-spacing: 0.3px; flex-shrink: 0; width: 36px; text-align: right; }
  .ulp-num { width: 52px; font-size: 9px; padding: 2px 4px; background: var(--bg); border: 1px solid var(--border2); border-radius: 3px; color: var(--text); outline: none; }
  .ulp-num:focus { border-color: var(--blue); }
  .ulp-val  { font-size: 9px; color: var(--text2); width: 28px; text-align: right; flex-shrink: 0; }
  .ulp-hint { font-size: 8.5px; color: var(--text3); flex: 1; }

  .ui-slot-meta { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
  .ui-sdk-size {
    font-size: 7px; color: var(--cyan); font-family: var(--mono);
    background: rgba(0,212,255,0.08); border: 1px solid rgba(0,212,255,0.2);
    border-radius: 3px; padding: 0 3px; white-space: nowrap; cursor: help;
  }

  .ulp-spec-row { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-bottom: 3px; }
  .ulp-spec-chip {
    font-size: 8px; padding: 1px 5px; border-radius: 3px;
    background: var(--panel3); border: 1px solid var(--border2); color: var(--text2);
  }
  .ulp-spec-chip.gen { color: var(--accent2); border-color: rgba(123,47,255,0.3); }
  .ulp-spec-chip.sdk { color: var(--cyan); border-color: rgba(0,212,255,0.3); }
  .ulp-reset-btn {
    margin-left: auto; font-size: 8px; padding: 1px 6px;
    background: none; border: 1px solid var(--border2); border-radius: 3px;
    color: var(--text3); cursor: pointer;
  }
  .ulp-reset-btn:hover { color: var(--cyan); border-color: var(--cyan); }
  .ulp-source-note {
    font-size: 7.5px; color: var(--text3); font-style: italic;
    margin-bottom: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    cursor: help;
  }
</style>
