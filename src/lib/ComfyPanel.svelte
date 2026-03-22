<script>
  import { SYMBOLS, sprites, symbolMap, uiAssets } from './store.svelte.js';
  import { UI_SPECS, UI_ELEMENTS, UI_GROUPS, SYMBOL_SPECS } from './uiSpecs.js';

  // ── Generation mode ────────────────────────────────────────────
  // 'symbol' = slot symbol art   |   'ui' = game UI elements
  let genMode = $state('symbol');

  // ── Connection ─────────────────────────────────────────────────
  let serverUrl       = $state('http://127.0.0.1:8188');
  let connected       = $state(false);
  let connecting      = $state(false);
  let connError       = $state('');
  let availableModels = $state([]);

  // ── Generation settings ────────────────────────────────────────
  let selectedModel  = $state('');
  let stylePreset    = $state('slot');
  let positivePrompt = $state('');
  let negativePrompt = $state('ugly, blurry, low quality, watermark, text, signature, deformed, extra limbs');
  let width          = $state(512);
  let height         = $state(512);
  let steps          = $state(20);
  let cfg            = $state(7.0);
  let seed           = $state(-1);

  // ── Symbol mode targets ────────────────────────────────────────
  let targetSymbol = $state('seven');

  const SYM_PROMPTS = {
    wild:       'glowing WILD logo, golden letters, slot machine wild symbol',
    scatter:    'scatter bonus symbol, star burst, glowing orb, slot trigger icon',
    seven:      'lucky number 7, red lucky seven, slot machine seven, classic casino symbol',
    diamond:    'shining diamond gem, blue diamond, sparkling crystal, jewel icon',
    star:       'golden star, shining five-pointed star, lucky star symbol',
    bell:       'golden bell, liberty bell, classic slot bell, shiny brass bell',
    cherry:     'red cherry pair, two cherries on stem, classic slot cherry',
    bar:        'BAR symbol, slot machine bar, classic casino bar logo',
    coin:       'gold coin, casino coin, glowing money symbol, shiny gold',
    multiplier: 'multiplier symbol, 2x 3x icon, glowing multiplier badge',
  };

  const SYM_STYLES = {
    slot:    'slot machine symbol, 2D game art, vibrant colors, centered on transparent background, clean edges, casino game icon style',
    cartoon: 'cartoon slot symbol, bold outlines, flat colors, fun and colorful, game UI icon',
    neon:    'neon glow slot symbol, dark background, electric colors, cyberpunk casino art, glowing edges',
    pixel:   '16-bit pixel art slot symbol, retro game sprite, clean pixel edges, vibrant palette',
    '3d':    '3D render slot symbol, glossy shading, subsurface scattering, casino game quality, transparent background',
    fantasy: 'fantasy slot game art, detailed illustration, magical glow, rich colors, game asset',
  };

  const SYM_STYLE_LABELS = { slot: 'Slot Art', cartoon: 'Cartoon', neon: 'Neon', pixel: 'Pixel', '3d': '3D Render', fantasy: 'Fantasy' };

  // ── UI element mode targets ────────────────────────────────────
  let targetUI = $state('spin_button');
  // UI_ELEMENTS and UI_GROUPS imported from uiSpecs.js

  const UI_PROMPTS = {
    spin_button:        'casino spin button, round glowing button, centered on transparent background, game UI element',
    spin_button_hover:  'casino spin button hover state, lit up glow, pulsing energy, game UI highlighted button',
    spin_button_active: 'casino spin button pressed state, sunken depth, inner glow, game UI click feedback',
    spin_button_free:   'free spins button, glowing green gold, swirling sparkles, casino free spin UI element',
    turbo_button:       'turbo boost button, lightning bolt, electric yellow, fast speed indicator, casino UI',
    autospin_button:    'auto spin button, rotating arrows, casino UI, circular motion icon, game control',
    reel_frame:         'ornate slot machine reel frame, decorative border surround, casino machine casing, transparent center',
    reel_mask:          'slot machine reel viewing window, rectangular frame border only, casino machine glass panel',
    panel_bg:           'slot machine control panel background, bottom panel, casino UI bar, decorative horizontal strip',
    paytable_bg:        'casino paytable panel background, payout table frame, elegant decorative panel, semi-transparent',
    win_banner:         'YOU WIN text banner, casino win announcement, glowing golden text, celebratory ribbon banner',
    big_win_banner:     'BIG WIN text, large shining casino banner, exploding stars, golden glow, dramatic announcement',
    mega_win_banner:    'MEGA WIN text, massive jackpot announcement, explosive particles, rainbow shine, ultimate casino celebration',
    fs_banner:          'FREE SPINS text banner, swirling bonus round announcement, casino overlay, spiral energy effect',
    bonus_banner:       'BONUS GAME text banner, slot machine bonus trigger overlay, glowing casino feature announcement',
    coin_display:       'casino coin balance display frame, golden number counter frame, ornate HUD element, game UI',
    bet_display:        'casino bet amount display, chip stack indicator, elegant UI frame, slot machine control label',
    logo:               'casino slot game logo, stylized game title treatment, golden emblem, professional game branding',
  };

  const UI_STYLES = {
    flat:     'flat 2D vector style, clean crisp edges, game UI, transparent background',
    glossy:   'glossy shiny finish, reflective highlights, polished casino UI, premium game button',
    metallic: 'brushed metal texture, chrome highlight, embossed detail, premium casino hardware feel',
    neon:     'neon glow outline, electric light effect, dark transparent bg, cyberpunk casino interface',
    wooden:   'carved wood texture, oak grain, warm amber tones, classic Vegas casino aesthetic',
    crystal:  'crystal glass material, ice refraction, translucent glow, elegant jewel-like casino UI',
    gold:     'ornate gold filigree, baroque decoration, luxury casino, embossed golden baroque borders',
    pixel:    '16-bit pixel art, retro sprite style, clear pixel edges, classic arcade casino UI',
  };

  const UI_STYLE_LABELS = {
    flat: 'Flat 2D', glossy: 'Glossy', metallic: 'Metallic', neon: 'Neon Glow',
    wooden: 'Wooden', crystal: 'Crystal', gold: 'Gold Ornate', pixel: 'Pixel',
  };

  // ── Auto-build prompt + set correct gen size on target/mode change ──
  $effect(() => {
    if (genMode === 'symbol') {
      const sym   = SYM_PROMPTS[targetSymbol] ?? targetSymbol;
      const style = SYM_STYLES[stylePreset]   ?? '';
      positivePrompt = `${sym}, ${style}`;
      // Auto-set dimensions from SYMBOL_SPECS
      const spec = SYMBOL_SPECS[targetSymbol] ?? SYMBOL_SPECS.default;
      // Round up to nearest SD-friendly size (multiples of 64, min 512)
      const snap = (v) => Math.max(512, Math.ceil(v / 64) * 64);
      width  = snap(spec.w);
      height = snap(spec.h);
    } else {
      const el    = UI_PROMPTS[targetUI]    ?? targetUI;
      const style = UI_STYLES[stylePreset]  ?? UI_STYLES['flat'];
      positivePrompt = `${el}, ${style}`;
      // Auto-set dimensions from UI_SPECS
      const spec = UI_SPECS[targetUI];
      if (spec) { width = spec.genW; height = spec.genH; }
    }
  });

  // Reset style preset when switching modes so it makes sense
  $effect(() => {
    if (genMode === 'symbol') { if (!(stylePreset in SYM_STYLES))  stylePreset = 'slot'; }
    else                      { if (!(stylePreset in UI_STYLES))   stylePreset = 'glossy'; }
  });

  // Current spec for info display
  const currentSpec = $derived(
    genMode === 'symbol'
      ? (SYMBOL_SPECS[targetSymbol] ?? SYMBOL_SPECS.default)
      : (UI_SPECS[targetUI] ?? null)
  );

  // ── Connection ─────────────────────────────────────────────────
  async function testConnection() {
    connecting = true; connError = ''; connected = false;
    try {
      const res = await fetch(`${serverUrl}/system_stats`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      connected = true;
      fetchModels();
    } catch (e) {
      connError = e.message.includes('Failed to fetch')
        ? 'Cannot reach ComfyUI. Make sure it is running with --enable-cors-header'
        : e.message;
    } finally { connecting = false; }
  }

  async function fetchModels() {
    try {
      const res = await fetch(`${serverUrl}/object_info/CheckpointLoaderSimple`);
      if (!res.ok) return;
      const info = await res.json();
      const ckpts = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] ?? [];
      availableModels = ckpts;
      if (ckpts.length && !selectedModel) selectedModel = ckpts[0];
    } catch { availableModels = []; }
  }

  // ── Generation ─────────────────────────────────────────────────
  let generating  = $state(false);
  let queuedId    = $state(null);
  let genProgress = $state(0);
  let genStatus   = $state('');
  let wsConn      = null;
  let results     = $state([]);  // { filename, url, targetId, mode }

  function makeClientId() { return Math.random().toString(36).slice(2,10) + Date.now().toString(36); }
  const clientId = makeClientId();

  function buildWorkflow() {
    const actualSeed = seed < 0 ? Math.floor(Math.random() * 2 ** 32) : seed;
    const targetId   = genMode === 'symbol' ? targetSymbol : targetUI;
    return {
      "1": { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: selectedModel || 'v1-5-pruned-emaonly.safetensors' } },
      "2": { class_type: 'CLIPTextEncode',         inputs: { clip: ['1',1], text: positivePrompt } },
      "3": { class_type: 'CLIPTextEncode',         inputs: { clip: ['1',1], text: negativePrompt } },
      "4": { class_type: 'EmptyLatentImage',        inputs: { batch_size: 1, height, width } },
      "5": { class_type: 'KSampler',
             inputs: { cfg, denoise: 1, latent_image: ['4',0], model: ['1',0],
                        negative: ['3',0], positive: ['2',0],
                        sampler_name: 'euler', scheduler: 'normal', seed: actualSeed, steps } },
      "6": { class_type: 'VAEDecode',              inputs: { samples: ['5',0], vae: ['1',2] } },
      "7": { class_type: 'SaveImage',              inputs: { filename_prefix: `tvashtar_${genMode}_${targetId}_`, images: ['6',0] } },
    };
  }

  async function generate() {
    if (!connected) { connError = 'Not connected — click Test Connection first.'; return; }
    generating = true; genProgress = 0; genStatus = 'Queuing…';
    openWS();
    try {
      const res = await fetch(`${serverUrl}/prompt`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: buildWorkflow(), client_id: clientId }),
      });
      if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
      const data = await res.json();
      queuedId = data.prompt_id;
      genStatus = `Queued (${queuedId?.slice(0,8)}…)`;
    } catch (e) {
      genStatus = ''; generating = false;
      connError = 'Generation failed: ' + e.message;
    }
  }

  function openWS() {
    try {
      wsConn?.close();
      wsConn = new WebSocket(`${serverUrl.replace(/^http/,'ws')}/ws?clientId=${clientId}`);
      wsConn.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'progress') {
            genProgress = Math.round((msg.data.value / msg.data.max) * 100);
            genStatus   = `Step ${msg.data.value}/${msg.data.max}`;
          } else if (msg.type === 'executing' && msg.data.node === null) {
            genStatus = 'Done! Fetching images…';
            pollForResult();
          }
        } catch { /* ignore non-JSON */ }
      };
      wsConn.onerror = () => { /* will fall back to polling */ };
    } catch { /* WS not supported */ }
  }

  async function pollForResult(attempts = 0) {
    if (!queuedId) return;
    await new Promise(r => setTimeout(r, 1000));
    try {
      const res = await fetch(`${serverUrl}/history/${queuedId}`);
      if (!res.ok) { if (attempts < 15) pollForResult(attempts+1); return; }
      const hist = await res.json();
      const entry = hist[queuedId];
      if (!entry?.outputs) { if (attempts < 15) pollForResult(attempts+1); return; }

      const newResults = [];
      const currentTarget = genMode === 'symbol' ? targetSymbol : targetUI;
      for (const nodeOut of Object.values(entry.outputs)) {
        for (const img of nodeOut.images ?? []) {
          const url = `${serverUrl}/view?filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder ?? '')}&type=output`;
          newResults.push({ filename: img.filename, url, targetId: currentTarget, mode: genMode });
        }
      }
      results = [...newResults, ...results].slice(0, 24);
      generating = false; genStatus = `Generated ${newResults.length} image(s)`;
      wsConn?.close();
    } catch {
      if (attempts < 15) setTimeout(() => pollForResult(attempts+1), 1500);
      else { generating = false; genStatus = 'Timed out polling for result.'; }
    }
  }

  // ── Import ─────────────────────────────────────────────────────
  function makeId() { return Math.random().toString(36).slice(2,9); }

  async function importResult(result) {
    genStatus = 'Importing…';
    try {
      const res  = await fetch(result.url);
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = (e) => {
        const src  = e.target.result;
        const name = result.filename.replace(/\.[^.]+$/, '');
        const id   = makeId();
        sprites.push({ id, name, src });
        // Assign to the right map
        if (result.mode === 'symbol') {
          symbolMap[result.targetId] = id;
          genStatus = `Imported & assigned to symbol: ${result.targetId}`;
        } else {
          uiAssets[result.targetId] = id;
          genStatus = `Imported & assigned to UI: ${result.targetId}`;
        }
      };
      reader.readAsDataURL(blob);
    } catch (e) {
      genStatus = 'Import failed: ' + e.message;
    }
  }

  async function importAll() {
    for (const r of results) await importResult(r);
  }

  // ── Helpers ────────────────────────────────────────────────────
  // UI_GROUPS imported from uiSpecs.js

  function uiElementLabel(id) {
    return UI_ELEMENTS.find(e => e.id === id)?.label ?? id;
  }

  function isImported(r) {
    if (r.mode === 'symbol') return Object.values(symbolMap).some(sid => sprites.find(s => s.id === sid && s.name === r.filename.replace(/\.[^.]+$/, '')));
    return Object.values(uiAssets).some(sid => sprites.find(s => s.id === sid && s.name === r.filename.replace(/\.[^.]+$/, '')));
  }

  // Live style presets based on current mode
  const styleEntries = $derived(genMode === 'symbol'
    ? Object.entries(SYM_STYLE_LABELS)
    : Object.entries(UI_STYLE_LABELS)
  );

  // Label for generate button
  const generateLabel = $derived(
    genMode === 'symbol'
      ? `🖼 Generate ${targetSymbol.toUpperCase()} Symbol`
      : `🖼 Generate ${uiElementLabel(targetUI)}`
  );

  // Gallery filter
  let galleryFilter = $state('all');
  const filteredResults = $derived(
    galleryFilter === 'all' ? results : results.filter(r => r.mode === galleryFilter)
  );
</script>

<div class="comfy-panel">

  <!-- ══ MODE SWITCHER ══════════════════════════════════ -->
  <div class="mode-bar">
    <button class="mode-btn" class:active={genMode === 'symbol'} onclick={() => genMode = 'symbol'}>
      🎰 Symbol Art
    </button>
    <button class="mode-btn" class:active={genMode === 'ui'} onclick={() => genMode = 'ui'}>
      🎮 UI Elements
    </button>
  </div>

  <!-- ══ CONNECTION ════════════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">🔗</span> ComfyUI Connection
      <div class="conn-dot" class:ok={connected} class:err={connError && !connected}></div>
    </div>

    <div class="cfg-row">
      <span class="lbl">Server</span>
      <input type="text" bind:value={serverUrl} placeholder="http://127.0.0.1:8188" class="url-input" />
    </div>

    {#if connError}
      <div class="conn-error">{connError}</div>
    {/if}

    {#if connected && availableModels.length > 0}
      <div class="cfg-row">
        <span class="lbl">Model</span>
        <select bind:value={selectedModel} class="model-sel">
          {#each availableModels as m}<option value={m}>{m}</option>{/each}
        </select>
      </div>
    {:else if connected}
      <div class="cfg-row">
        <span class="lbl">Model</span>
        <input type="text" bind:value={selectedModel} placeholder="model.safetensors" />
      </div>
    {/if}

    <button class="action-btn" onclick={testConnection} disabled={connecting}>
      {connecting ? '⏳ Connecting…' : connected ? '✓ Connected — Re-test' : '🔗 Test Connection'}
    </button>

    {#if !connected}
      <div class="comfy-hint">
        Start ComfyUI with <code>--enable-cors-header</code> for browser access:
        <code>python main.py --listen --enable-cors-header</code>
      </div>
    {/if}
  </div>

  <!-- ══ TARGET PICKER ══════════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">{genMode === 'symbol' ? '🎴' : '🎮'}</span>
      {genMode === 'symbol' ? 'Symbol Target' : 'UI Element Target'}
    </div>

    {#if genMode === 'symbol'}
      <!-- Symbol picker -->
      <div class="sym-picker">
        {#each SYMBOLS as sym}
          <button
            class="sym-pick-btn"
            class:active={targetSymbol === sym.id}
            style="--sc:{sym.hex}"
            onclick={() => targetSymbol = sym.id}
            title={sym.id}
          >
            <span class="sp-dot" style="background:{sym.hex}"></span>
            {sym.id}
            {#if symbolMap[sym.id]}<span class="assigned-dot" title="Image assigned">●</span>{/if}
          </button>
        {/each}
      </div>

    {:else}
      <!-- UI element picker grouped -->
      {#each UI_GROUPS as group}
        <div class="ui-group-label">{group}</div>
        <div class="ui-picker">
          {#each UI_ELEMENTS.filter(e => e.group === group) as el}
            <button
              class="ui-pick-btn"
              class:active={targetUI === el.id}
              onclick={() => targetUI = el.id}
              title={el.id}
            >
              <span class="ui-icon">{el.icon}</span>
              {el.label}
              {#if uiAssets[el.id]}<span class="assigned-dot" title="Image assigned">●</span>{/if}
            </button>
          {/each}
        </div>
      {/each}
    {/if}
  </div>

  <!-- ══ PROMPT BUILDER ════════════════════════════════ -->
  <div class="section">
    <div class="section-header"><span class="section-icon">✍️</span> Prompt Builder</div>

    <!-- Style preset -->
    <div class="cfg-row" style="align-items:flex-start;">
      <span class="lbl" style="padding-top:4px;">Style</span>
      <div class="style-btns">
        {#each styleEntries as [key, label]}
          <button class="style-btn" class:active={stylePreset === key} onclick={() => stylePreset = key}>{label}</button>
        {/each}
      </div>
    </div>

    <!-- Positive prompt -->
    <div class="prompt-label">Positive Prompt</div>
    <textarea
      class="prompt-area"
      bind:value={positivePrompt}
      rows="4"
      placeholder="Describe what you want to generate…"
    ></textarea>

    <!-- Negative prompt -->
    <div class="prompt-label">Negative Prompt</div>
    <textarea
      class="prompt-area neg"
      bind:value={negativePrompt}
      rows="2"
      placeholder="What to avoid…"
    ></textarea>

    <!-- Advanced settings -->
    <details class="adv-settings">
      <summary>Advanced Settings</summary>
      <div class="adv-grid">
        <label class="adv-row"><span>Width</span>
          <select bind:value={width}>
            {#each [256,384,512,640,768,1024] as v}<option>{v}</option>{/each}
          </select>
        </label>
        <label class="adv-row"><span>Height</span>
          <select bind:value={height}>
            {#each [256,384,512,640,768,1024] as v}<option>{v}</option>{/each}
          </select>
        </label>
        <label class="adv-row"><span>Steps</span>
          <input type="number" bind:value={steps} min="1" max="150" />
        </label>
        <label class="adv-row"><span>CFG</span>
          <input type="number" bind:value={cfg} min="1" max="30" step="0.5" />
        </label>
        <label class="adv-row full"><span>Seed  (-1 = random)</span>
          <input type="number" bind:value={seed} />
        </label>
      </div>
    </details>

    <!-- Progress bar -->
    {#if generating}
      <div class="gen-progress">
        <div class="gen-bar-wrap">
          <div class="gen-bar-fill" style="width:{genProgress}%"></div>
        </div>
        <span class="gen-status">{genStatus}</span>
      </div>
    {:else if genStatus}
      <div class="gen-done-status">{genStatus}</div>
    {/if}

    <!-- SDK spec info badge -->
    {#if currentSpec}
      <div class="sdk-spec-bar">
        <span class="spec-label">SDK spec</span>
        {#if genMode === 'ui'}
          <span class="spec-chip">🎨 Gen: {width}×{height}px</span>
          <span class="spec-chip sdk">📐 SDK: {currentSpec.sdkW}×{currentSpec.sdkH} virt</span>
          <span class="spec-chip note" title={currentSpec.note}>ℹ</span>
        {:else}
          <span class="spec-chip">🎨 Gen: {width}×{height}px</span>
          <span class="spec-chip sdk">📐 SDK src: {currentSpec.w}×{currentSpec.h}px</span>
          <span class="spec-chip note" title={currentSpec.note}>ℹ {currentSpec.note}</span>
        {/if}
      </div>
    {/if}

    <button
      class="action-btn generate-btn"
      onclick={generate}
      disabled={generating || !connected}
    >
      {generating ? '⏳ Generating…' : generateLabel}
    </button>
  </div>

  <!-- ══ RESULTS GALLERY ════════════════════════════════ -->
  {#if results.length > 0}
  <div class="section">
    <div class="section-header">
      <span class="section-icon">🖼</span> Results ({results.length})
      <div class="gallery-filter">
        <span class="gf-label">Show:</span>
        <!-- Filter by mode inline with tiny badges -->
        {#each ['all','symbol','ui'] as f}
          <!-- svelte-ignore a11y_interactive_supports_focus -->
          <span
            class="gf-badge"
            class:gf-active={galleryFilter === f}
            role="button"
            onclick={() => galleryFilter = f}
          >{f === 'all' ? 'All' : f === 'symbol' ? '🎴' : '🎮'}</span>
        {/each}
      </div>
      {#if filteredResults.length > 1}
        <button class="refresh-btn" onclick={importAll}>↓ All</button>
      {/if}
    </div>

    <div class="gallery">
      {#each filteredResults as r (r.filename)}
        <div class="gallery-item">
          <!-- Mode badge top-left -->
          <div class="gal-mode-badge" class:sym-badge={r.mode==='symbol'} class:ui-badge={r.mode==='ui'}>
            {r.mode === 'symbol' ? '🎴' : '🎮'}
          </div>

          <div class="gallery-img-wrap">
            <img src={r.url} alt={r.filename} loading="lazy" />
          </div>

          <div class="gallery-meta">
            <span class="gallery-sym" style="color:{r.mode==='symbol' ? (SYMBOLS.find(s=>s.id===r.targetId)?.hex ?? '#aaa') : '#4488ff'}">
              {r.mode === 'symbol' ? r.targetId : uiElementLabel(r.targetId)}
            </span>
            <span class="gallery-name">{r.filename.slice(0,20)}</span>
          </div>

          <div class="gallery-btns">
            <button class="gal-btn" onclick={() => importResult(r)}>
              ↓ Import &amp; Assign
            </button>
          </div>

          {#if isImported(r)}
            <div class="gal-imported">✓ Imported</div>
          {/if}
        </div>
      {/each}
    </div>
  </div>
  {/if}

  <!-- ══ UI ASSET MAP ════════════════════════════════════ -->
  {#if Object.keys(uiAssets).length > 0}
  <div class="section">
    <div class="section-header"><span class="section-icon">🗺</span> UI Asset Map</div>
    <div class="ui-asset-map">
      {#each UI_ELEMENTS.filter(e => uiAssets[e.id]) as el}
        {#each [sprites.find(s => s.id === uiAssets[el.id])] as spr}
          {#if spr}
          <div class="ua-row">
            <span class="ua-icon">{el.icon}</span>
            <span class="ua-label">{el.label}</span>
            <div class="ua-thumb-wrap">
              <img class="ua-thumb" src={spr.src} alt={el.label} />
            </div>
            <button class="ua-clear" onclick={() => { delete uiAssets[el.id]; }} title="Unassign">✕</button>
          </div>
          {/if}
        {/each}
      {/each}
    </div>
  </div>
  {/if}

</div>

<style>
  .comfy-panel {
    display: flex; flex-direction: column;
    height: 100%; overflow-y: auto; overflow-x: hidden;
  }

  /* ── Mode bar ── */
  .mode-bar {
    display: flex; gap: 0; border-bottom: 2px solid var(--border2);
    background: var(--panel2); flex-shrink: 0;
  }
  .mode-btn {
    flex: 1; padding: 7px 6px; font-size: 10px; font-weight: 700;
    background: none; border: none; color: var(--text3); cursor: pointer;
    transition: all 0.15s; border-bottom: 2px solid transparent; margin-bottom: -2px;
  }
  .mode-btn:hover { color: var(--text); }
  .mode-btn.active { color: var(--cyan); border-bottom-color: var(--cyan); background: rgba(0,212,255,0.05); }

  /* ── Section ── */
  .section { border-bottom: 1px solid var(--border); padding-bottom: 10px; }
  .section-header {
    display: flex; align-items: center; gap: 6px;
    padding: 8px 12px 6px; font-size: 10px; font-weight: 700;
    color: var(--text); text-transform: uppercase; letter-spacing: 0.5px;
    border-bottom: 1px solid var(--border); margin-bottom: 6px;
  }
  .section-icon { font-size: 12px; }
  .refresh-btn {
    margin-left: auto; background: none; border: 1px solid var(--border2);
    border-radius: 3px; color: var(--text3); font-size: 10px; padding: 1px 6px; cursor: pointer;
  }
  .refresh-btn:hover { color: var(--cyan); border-color: var(--cyan); }

  /* ── Connection ── */
  .conn-dot {
    width: 7px; height: 7px; border-radius: 50%;
    background: var(--border2); margin-left: auto; flex-shrink: 0;
  }
  .conn-dot.ok  { background: var(--green); box-shadow: 0 0 6px var(--green); }
  .conn-dot.err { background: var(--accent); }
  .cfg-row { display: flex; align-items: center; gap: 6px; padding: 3px 10px; }
  .lbl { font-size: 9px; color: var(--text2); text-transform: uppercase; letter-spacing: 0.3px; flex-shrink: 0; width: 48px; text-align: right; }
  .url-input { flex: 1; font-size: 10px; font-family: var(--mono); }
  .model-sel, .cfg-row select { flex: 1; font-size: 10px; background: var(--panel2); border: 1px solid var(--border2); border-radius: var(--radius); color: var(--text); padding: 2px 4px; }
  .conn-error { margin: 0 10px 4px; padding: 6px 8px; background: rgba(233,69,96,0.1); border: 1px solid rgba(233,69,96,0.4); border-radius: var(--radius); font-size: 9px; color: var(--accent); line-height: 1.5; }
  .comfy-hint { margin: 4px 10px 0; padding: 6px 8px; background: rgba(68,136,255,0.06); border: 1px solid var(--border2); border-radius: var(--radius); font-size: 9px; color: var(--text3); line-height: 1.6; }
  .comfy-hint code { color: var(--cyan); font-family: var(--mono); font-size: 8.5px; display: block; margin-top: 2px; }

  /* ── Symbol picker ── */
  .sym-picker { display: flex; flex-wrap: wrap; gap: 3px; padding: 4px 10px; }
  .sym-pick-btn {
    display: flex; align-items: center; gap: 3px;
    padding: 3px 6px; font-size: 8px; font-family: var(--mono); font-weight: 700;
    background: var(--panel2); border: 1px solid var(--border2); border-radius: 3px;
    cursor: pointer; color: var(--text2); transition: all 0.1s;
  }
  .sym-pick-btn:hover { border-color: var(--sc); color: var(--sc); }
  .sym-pick-btn.active { border-color: var(--sc); color: var(--sc); background: color-mix(in srgb, var(--sc) 15%, transparent); }
  .sp-dot { width: 5px; height: 5px; border-radius: 50%; flex-shrink: 0; }
  .assigned-dot { color: var(--green); font-size: 7px; margin-left: 1px; }

  /* ── UI element picker ── */
  .ui-group-label { font-size: 8px; color: var(--text3); text-transform: uppercase; letter-spacing: 0.6px; padding: 5px 10px 2px; }
  .ui-picker { display: flex; flex-wrap: wrap; gap: 3px; padding: 0 10px 4px; }
  .ui-pick-btn {
    display: flex; align-items: center; gap: 3px;
    padding: 3px 7px; font-size: 8.5px; font-weight: 600;
    background: var(--panel2); border: 1px solid var(--border2); border-radius: 3px;
    cursor: pointer; color: var(--text2); transition: all 0.1s; white-space: nowrap;
  }
  .ui-pick-btn:hover { border-color: var(--blue); color: var(--text); }
  .ui-pick-btn.active { border-color: var(--blue); color: var(--blue); background: rgba(68,136,255,0.12); }
  .ui-icon { font-size: 9px; }

  /* ── Style buttons ── */
  .style-btns { display: flex; flex-wrap: wrap; gap: 2px; flex: 1; }
  .style-btn {
    padding: 2px 6px; font-size: 8.5px; background: var(--panel2);
    border: 1px solid var(--border2); border-radius: 3px; cursor: pointer; color: var(--text2);
  }
  .style-btn:hover { border-color: var(--blue); color: var(--text); }
  .style-btn.active { border-color: var(--blue); color: var(--blue); background: rgba(68,136,255,0.1); }

  /* ── Prompts ── */
  .prompt-label { font-size: 9px; color: var(--text3); text-transform: uppercase; letter-spacing: 0.5px; padding: 4px 10px 2px; }
  .prompt-area {
    width: calc(100% - 20px); margin: 0 10px 2px;
    background: var(--bg); border: 1px solid var(--border2); border-radius: var(--radius);
    color: var(--text); font-size: 9.5px; font-family: var(--mono); padding: 6px 8px;
    resize: vertical; line-height: 1.5; outline: none;
  }
  .prompt-area:focus { border-color: var(--blue); }
  .prompt-area.neg { border-color: rgba(233,69,96,0.3); }
  .prompt-area.neg:focus { border-color: var(--accent); }

  /* ── Advanced ── */
  .adv-settings { margin: 4px 10px; }
  summary { font-size: 9px; color: var(--text3); cursor: pointer; padding: 4px 0; text-transform: uppercase; letter-spacing: 0.5px; }
  summary:hover { color: var(--text2); }
  .adv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 6px 0; }
  .adv-row { display: flex; flex-direction: column; gap: 2px; font-size: 9px; color: var(--text2); }
  .adv-row.full { grid-column: span 2; }
  .adv-row input, .adv-row select { padding: 3px 5px; font-size: 9px; background: var(--panel2); border: 1px solid var(--border2); border-radius: 3px; color: var(--text); outline: none; }

  /* ── Progress ── */
  .gen-progress { padding: 6px 10px; }
  .gen-bar-wrap { height: 5px; background: var(--panel3); border-radius: 3px; overflow: hidden; margin-bottom: 4px; }
  .gen-bar-fill { height: 100%; background: linear-gradient(90deg, var(--accent2), var(--cyan)); border-radius: 3px; transition: width 0.3s ease; }
  .gen-status { font-size: 9px; color: var(--text3); }
  .gen-done-status { padding: 3px 10px; font-size: 9px; color: var(--green); }

  /* ── Buttons ── */
  .action-btn {
    display: block; width: calc(100% - 20px); margin: 4px 10px 0;
    padding: 7px 12px; font-size: 10px; font-weight: 700;
    border-radius: var(--radius); cursor: pointer;
    background: var(--panel2); border: 1px solid var(--border2); color: var(--text);
    transition: background 0.15s, border-color 0.15s;
  }
  .action-btn:hover:not(:disabled) { background: var(--panel3); border-color: var(--blue); }
  .action-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .generate-btn {
    background: rgba(123,47,255,0.15);
    border-color: var(--accent2); color: var(--accent2);
    margin-top: 8px;
  }
  .generate-btn:hover:not(:disabled) { background: rgba(123,47,255,0.28); }

  /* ── SDK spec bar ── */
  .sdk-spec-bar {
    display: flex; align-items: center; flex-wrap: wrap; gap: 4px;
    margin: 6px 10px 0; padding: 5px 8px;
    background: rgba(0,212,255,0.05); border: 1px solid rgba(0,212,255,0.2);
    border-radius: var(--radius);
  }
  .spec-label { font-size: 8px; font-weight: 700; color: var(--text3); text-transform: uppercase; letter-spacing: 0.5px; margin-right: 2px; }
  .spec-chip {
    font-size: 8.5px; padding: 1px 5px; border-radius: 3px;
    background: var(--panel3); border: 1px solid var(--border2); color: var(--text2);
  }
  .spec-chip.sdk  { color: var(--cyan); border-color: rgba(0,212,255,0.3); }
  .spec-chip.note { max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: help; color: var(--text3); }

  /* ── Gallery filter ── */
  .gallery-filter { display: flex; align-items: center; gap: 3px; margin-left: auto; }
  .gf-label { font-size: 8px; color: var(--text3); }
  .gf-badge {
    padding: 1px 5px; font-size: 8.5px; border-radius: 3px;
    border: 1px solid var(--border2); color: var(--text3); cursor: pointer;
    background: var(--panel2); transition: all 0.1s;
  }
  .gf-badge:hover { border-color: var(--cyan); color: var(--text); }
  .gf-badge.gf-active { border-color: var(--cyan); color: var(--cyan); background: rgba(0,212,255,0.1); }

  /* ── Gallery ── */
  .gallery { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; padding: 0 8px 4px; }
  .gallery-item { background: var(--panel2); border: 1px solid var(--border2); border-radius: 6px; overflow: hidden; position: relative; }
  .gal-mode-badge {
    position: absolute; top: 4px; left: 4px; font-size: 9px;
    padding: 1px 4px; border-radius: 3px; z-index: 1;
  }
  .sym-badge { background: rgba(123,47,255,0.7); }
  .ui-badge  { background: rgba(68,136,255,0.7); }
  .gallery-img-wrap {
    width: 100%; aspect-ratio: 1;
    background: repeating-conic-gradient(#1a1a2e 0% 25%, #13131e 0% 50%) 0 0 / 10px 10px;
    display: flex; align-items: center; justify-content: center; overflow: hidden;
  }
  .gallery-img-wrap img { width: 100%; height: 100%; object-fit: contain; }
  .gallery-meta { padding: 3px 6px; display: flex; gap: 4px; align-items: center; }
  .gallery-sym  { font-size: 8px; font-weight: 700; font-family: var(--mono); flex-shrink: 0; max-width: 70px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gallery-name { font-size: 7.5px; color: var(--text3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
  .gallery-btns { padding: 0 4px 4px; }
  .gal-btn {
    width: 100%; padding: 3px 6px; font-size: 8.5px; font-weight: 600;
    background: rgba(123,47,255,0.1); border: 1px solid var(--accent2);
    border-radius: 3px; cursor: pointer; color: var(--accent2); transition: background 0.12s;
  }
  .gal-btn:hover { background: rgba(123,47,255,0.22); }
  .gal-imported {
    position: absolute; top: 4px; right: 4px;
    background: rgba(68,204,136,0.85); color: #000;
    font-size: 7px; font-weight: 700; padding: 1px 5px; border-radius: 3px;
  }

  /* ── UI Asset Map ── */
  .ui-asset-map { padding: 0 8px; display: flex; flex-direction: column; gap: 4px; }
  .ua-row {
    display: flex; align-items: center; gap: 6px;
    padding: 4px 6px; background: var(--panel2); border: 1px solid var(--border2);
    border-radius: 4px;
  }
  .ua-icon  { font-size: 11px; flex-shrink: 0; }
  .ua-label { font-size: 8.5px; color: var(--text2); flex: 1; }
  .ua-thumb-wrap {
    width: 28px; height: 28px; flex-shrink: 0;
    background: repeating-conic-gradient(#1a1a2e 0% 25%, #13131e 0% 50%) 0 0 / 6px 6px;
    border-radius: 3px; overflow: hidden;
  }
  .ua-thumb { width: 100%; height: 100%; object-fit: contain; }
  .ua-clear {
    background: none; border: none; color: var(--text3); font-size: 9px;
    cursor: pointer; padding: 2px 4px; border-radius: 2px; flex-shrink: 0;
  }
  .ua-clear:hover { color: var(--accent); background: rgba(233,69,96,0.1); }
</style>
