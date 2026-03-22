<script>
  import {
    calculateRTP, calculateHitFrequency, estimateVolatility,
    optimizeReelStrips, getSymbolFrequencies, simulateRound, monteCarloRTP,
  } from './mathEngine.js';
  import { config, reelStrips, paylines, SYMBOLS, PAYTABLE, game } from './store.svelte.js';

  // ── Live RTP ──────────────────────────────────────────────────
  let rtpResult  = $state(null);
  let hitResult  = $state(null);
  let volResult  = $state(null);
  let freqResult = $state(null);

  function refresh() {
    const strips = reelStrips.map(s => [...s]);
    rtpResult  = calculateRTP(strips, PAYTABLE, paylines, config.rows);
    hitResult  = calculateHitFrequency(strips, PAYTABLE, paylines);
    volResult  = estimateVolatility(strips, PAYTABLE, paylines);
    freqResult = getSymbolFrequencies(strips);
  }

  // Auto-refresh on store changes
  $effect(() => {
    const _strips = JSON.stringify(reelStrips);
    const _paylines = JSON.stringify(paylines);
    refresh();
  });

  // ── SDK Response preview ──────────────────────────────────────
  let sdkPreview = $state(null);
  function genPreview() {
    sdkPreview = simulateRound(
      reelStrips.map(s => [...s]),
      PAYTABLE, paylines,
      { cols: config.cols, rows: config.rows },
      game.bet, 1
    );
  }

  // ── Monte Carlo verifier ──────────────────────────────────────
  let mcRunning = $state(false);
  let mcResult  = $state(null);
  async function runMC() {
    mcRunning = true;
    mcResult = null;
    await new Promise(r => setTimeout(r, 10)); // yield to browser
    mcResult = monteCarloRTP(reelStrips.map(s=>[...s]), PAYTABLE, paylines, config.rows, 20000);
    mcRunning = false;
  }

  // ── Optimizer ─────────────────────────────────────────────────
  let targetRTP    = $state(96.0);
  let optimizing   = $state(false);
  let optimizeMsg  = $state('');

  async function runOptimizer() {
    optimizing = true;
    optimizeMsg = 'Optimizing…';
    await new Promise(r => setTimeout(r, 10));
    const newStrips = optimizeReelStrips(
      reelStrips.map(s => [...s]),
      PAYTABLE, paylines, config.rows, targetRTP
    );
    // Apply to store
    for (let c = 0; c < newStrips.length && c < reelStrips.length; c++) {
      reelStrips[c].splice(0, reelStrips[c].length, ...newStrips[c]);
    }
    refresh();
    const { rtp } = calculateRTP(newStrips, PAYTABLE, paylines, config.rows);
    optimizeMsg = `Done — RTP now ${rtp.toFixed(2)}%`;
    optimizing = false;
  }

  // ── Reel strip editor ─────────────────────────────────────────
  let editingReel  = $state(0);
  let addSymbol    = $state('seven');

  function addToReel(col, sym) {
    reelStrips[col].push(sym);
    refresh();
  }
  function removeFromReel(col, idx) {
    reelStrips[col].splice(idx, 1);
    refresh();
  }
  function resetReel(col) {
    const defaults = ['wild','seven','diamond','star','bell','cherry','bar','coin','scatter','seven',
                      'diamond','star','bell','cherry','bar','coin','coin','diamond','bar','star'];
    reelStrips[col].splice(0, reelStrips[col].length, ...defaults);
    refresh();
  }

  // ── Derived helpers ───────────────────────────────────────────
  const rtpColor = $derived(
    !rtpResult ? '#aaa' :
    Math.abs(rtpResult.rtp - config.rtp) < 1 ? '#44ff88' :
    rtpResult.rtp < config.rtp - 3 ? '#e94560' : '#f0a500'
  );

  const REEL_COLS = ['#e94560','#7b2fff','#4488ff','#44cc88','#f0a500','#ff6b9d','#00d4ff'];

  // Group breakdown by symbol
  const breakdownBySym = $derived.by(() => {
    if (!rtpResult?.breakdown) return [];
    const map = {};
    for (const b of rtpResult.breakdown) {
      if (!map[b.symbol]) map[b.symbol] = { symbol: b.symbol, total: 0, items: [] };
      map[b.symbol].total += b.contribution;
      map[b.symbol].items.push(b);
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  });
</script>

<div class="math-panel">

  <!-- ══ RTP OVERVIEW ═══════════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">📐</span> RTP Analysis
      <button class="refresh-btn" onclick={refresh} title="Recalculate">↻</button>
    </div>

    {#if rtpResult}
      <div class="rtp-hero">
        <div class="rtp-big" style="color:{rtpColor}">{rtpResult.rtp.toFixed(2)}%</div>
        <div class="rtp-labels">
          <span class="rtp-sub">Theoretical RTP</span>
          <span class="rtp-target">Target: {config.rtp}%</span>
        </div>
        <div class="rtp-diff" style="color:{rtpColor}">
          {rtpResult.rtp >= config.rtp ? '+' : ''}{(rtpResult.rtp - config.rtp).toFixed(2)}% vs target
        </div>
      </div>

      <div class="rtp-bar-wrap">
        <div class="rtp-bar-track">
          <div class="rtp-bar-fill" style="width:{Math.min(rtpResult.rtp,110)/110*100}%;background:{rtpColor}"></div>
          <div class="rtp-bar-target" style="left:{config.rtp/110*100}%"></div>
        </div>
        <div class="rtp-bar-labels"><span>0%</span><span>55%</span><span>110%</span></div>
      </div>

      <!-- Stats row -->
      <div class="stats-row">
        <div class="stat-box">
          <span class="sv">{hitResult ? (hitResult.anyHit * 100).toFixed(1) + '%' : '—'}</span>
          <span class="sl">Hit Rate</span>
        </div>
        <div class="stat-box">
          <span class="sv" style="color:{volResult?.label === 'High' ? '#e94560' : volResult?.label === 'Medium' ? '#f0a500' : '#44ff88'}">
            {volResult?.label ?? '—'}
          </span>
          <span class="sl">Volatility</span>
        </div>
        <div class="stat-box">
          <span class="sv">{rtpResult.breakdown.length}</span>
          <span class="sl">Win Combos</span>
        </div>
        <div class="stat-box">
          <span class="sv">{(rtpResult.scatterContrib).toFixed(2)}%</span>
          <span class="sl">Scatter %</span>
        </div>
      </div>
    {:else}
      <div class="loading">Calculating…</div>
    {/if}
  </div>

  <!-- ══ BREAKDOWN BY SYMBOL ════════════════════════════ -->
  {#if rtpResult && breakdownBySym.length}
  <div class="section">
    <div class="section-header"><span class="section-icon">📊</span> RTP Breakdown</div>
    {#each breakdownBySym as grp}
      {@const sym = SYMBOLS.find(s => s.id === grp.symbol)}
      <div class="breakdown-row">
        <span class="sym-dot" style="background:{sym?.hex ?? '#aaa'}"></span>
        <span class="sym-name" style="color:{sym?.hex ?? '#aaa'}">{grp.symbol}</span>
        <div class="breakdown-bar-wrap">
          <div class="breakdown-bar" style="width:{Math.min(grp.total / (rtpResult.rtp || 1) * 100, 100)}%;background:{sym?.hex ?? '#aaa'}22;border-left:2px solid {sym?.hex ?? '#aaa'}"></div>
        </div>
        <span class="breakdown-pct" style="color:{sym?.hex ?? '#aaa'}">{grp.total.toFixed(2)}%</span>
      </div>
      {#each grp.items as b}
        <div class="breakdown-detail">
          <span class="bd-n">{b.n}×</span>
          <span class="bd-prob">{(b.prob * 100).toFixed(3)}%</span>
          <span class="bd-pay">pay {b.payout}</span>
          <span class="bd-contrib">+{b.contribution.toFixed(3)}%</span>
        </div>
      {/each}
    {/each}
    {#if rtpResult.scatterContrib > 0}
      <div class="breakdown-row">
        <span class="sym-dot" style="background:#44ff88"></span>
        <span class="sym-name" style="color:#44ff88">scatter</span>
        <div class="breakdown-bar-wrap">
          <div class="breakdown-bar" style="width:{Math.min(rtpResult.scatterContrib / (rtpResult.rtp || 1) * 100, 100)}%;background:#44ff8822;border-left:2px solid #44ff88"></div>
        </div>
        <span class="breakdown-pct" style="color:#44ff88">{rtpResult.scatterContrib.toFixed(2)}%</span>
      </div>
    {/if}
  </div>
  {/if}

  <!-- ══ SYMBOL FREQUENCY ════════════════════════════════ -->
  {#if freqResult}
  <div class="section">
    <div class="section-header"><span class="section-icon">🎰</span> Symbol Frequency per Reel</div>
    <div class="freq-table">
      <!-- Header -->
      <div class="freq-header">
        <span class="freq-sym">Symbol</span>
        {#each freqResult as _, c}
          <span class="freq-col" style="color:{REEL_COLS[c % REEL_COLS.length]}">R{c+1}</span>
        {/each}
      </div>
      {#each SYMBOLS as sym}
        <div class="freq-row">
          <span class="freq-sym-name" style="color:{sym.hex}">{sym.id}</span>
          {#each freqResult as reel, c}
            {@const count = reel.freq[sym.id] || 0}
            {@const pct = reel.total > 0 ? count / reel.total : 0}
            <div class="freq-cell" title="{count}/{reel.total} ({(pct*100).toFixed(1)}%)">
              <div class="freq-bar-cell">
                <div class="freq-fill" style="height:{pct * 100}%;background:{sym.hex};opacity:0.7;"></div>
              </div>
              <span class="freq-count">{count}</span>
            </div>
          {/each}
        </div>
      {/each}
    </div>
  </div>
  {/if}

  <!-- ══ REEL STRIP EDITOR ═══════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">✏️</span> Reel Strip Editor
    </div>

    <!-- Reel selector tabs -->
    <div class="reel-tabs">
      {#each reelStrips as _, c}
        <button class="reel-tab" class:active={editingReel === c}
          onclick={() => editingReel = c}
          style="--rc:{REEL_COLS[c % REEL_COLS.length]}"
        >R{c+1} <span class="reel-len">({reelStrips[c].length})</span></button>
      {/each}
    </div>

    {#if reelStrips[editingReel]}
      <div class="strip-editor">
        <!-- Add symbol row -->
        <div class="strip-add-row">
          <select bind:value={addSymbol} class="strip-sym-sel">
            {#each SYMBOLS as sym}
              <option value={sym.id} style="color:{sym.hex}">{sym.id}</option>
            {/each}
          </select>
          <button class="strip-add-btn" onclick={() => addToReel(editingReel, addSymbol)}>+ Add Stop</button>
          <button class="strip-reset-btn" onclick={() => resetReel(editingReel)}>↺ Reset</button>
        </div>

        <!-- Strip symbols -->
        <div class="strip-list">
          {#each reelStrips[editingReel] as sym, idx}
            {@const symDef = SYMBOLS.find(s => s.id === sym)}
            <div class="strip-item">
              <span class="si-idx">{idx}</span>
              <span class="si-sym" style="color:{symDef?.hex ?? '#aaa'};border-color:{symDef?.hex ?? '#333'}22">{sym}</span>
              <button class="si-del" onclick={() => removeFromReel(editingReel, idx)}>✕</button>
            </div>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  <!-- ══ RTP OPTIMIZER ═══════════════════════════════════ -->
  <div class="section">
    <div class="section-header"><span class="section-icon">⚙️</span> RTP Optimizer</div>
    <div class="optimizer-body">
      <div class="cfg-row">
        <span class="lbl">Target RTP</span>
        <input type="range" min="80" max="99" step="0.5" bind:value={targetRTP} style="flex:1" />
        <span class="rtp-target-val">{targetRTP.toFixed(1)}%</span>
      </div>
      <div class="opt-hint">
        Adjusts wild counts on each reel strip to bring theoretical RTP close to target.
        Current: <strong style="color:{rtpColor}">{rtpResult?.rtp.toFixed(2) ?? '?'}%</strong>
      </div>
      {#if optimizeMsg}
        <div class="opt-msg">{optimizeMsg}</div>
      {/if}
      <button class="action-btn" onclick={runOptimizer} disabled={optimizing}>
        {optimizing ? '⚙️ Optimizing…' : `⚙️ Optimize to ${targetRTP}% RTP`}
      </button>
    </div>
  </div>

  <!-- ══ MONTE CARLO VERIFICATION ═══════════════════════ -->
  <div class="section">
    <div class="section-header"><span class="section-icon">🎲</span> Monte Carlo Verification</div>
    <div class="mc-body">
      <div class="mc-hint">Runs 20,000 simulated spins to verify the analytical RTP.</div>
      {#if mcResult !== null}
        <div class="mc-result">
          Simulated RTP: <span style="color:{rtpColor}">{mcResult.toFixed(2)}%</span>
          <span class="mc-diff">
            (analytical: {rtpResult?.rtp.toFixed(2) ?? '?'}%)
          </span>
        </div>
      {/if}
      <button class="action-btn" onclick={runMC} disabled={mcRunning}>
        {mcRunning ? '🎲 Simulating 20 000 rounds…' : '🎲 Run Simulation'}
      </button>
    </div>
  </div>

  <!-- ══ SDK RESPONSE PREVIEW ════════════════════════════ -->
  <div class="section">
    <div class="section-header">
      <span class="section-icon">{'{ }'}</span> SDK Round Response
      <button class="refresh-btn" onclick={genPreview}>▶ Generate</button>
    </div>
    <div class="sdk-hint">Exact JSON format returned by the Stake Engine SDK's <code>engine.play()</code>.</div>

    {#if sdkPreview}
      <pre class="sdk-json">{JSON.stringify(sdkPreview, null, 2)}</pre>
    {:else}
      <div class="sdk-empty">Click ▶ Generate to simulate a round and preview the SDK response.</div>
    {/if}
  </div>

</div>

<style>
  .math-panel {
    display: flex; flex-direction: column;
    height: 100%; overflow-y: auto; overflow-x: hidden;
  }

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

  /* ── RTP hero ── */
  .rtp-hero { display: flex; flex-direction: column; align-items: center; padding: 10px 12px 4px; gap: 3px; }
  .rtp-big  { font-size: 38px; font-weight: 900; line-height: 1; letter-spacing: -1px; }
  .rtp-labels { display: flex; gap: 10px; font-size: 9px; }
  .rtp-sub    { color: var(--text3); text-transform: uppercase; letter-spacing: 0.5px; }
  .rtp-target { color: var(--text2); }
  .rtp-diff   { font-size: 11px; font-weight: 600; }

  .rtp-bar-wrap { padding: 0 12px 6px; }
  .rtp-bar-track { position: relative; height: 6px; background: var(--panel3); border-radius: 3px; overflow: visible; }
  .rtp-bar-fill  { height: 100%; border-radius: 3px; transition: width 0.4s ease; }
  .rtp-bar-target {
    position: absolute; top: -4px; width: 2px; height: 14px;
    background: #fff; opacity: 0.4; border-radius: 1px;
  }
  .rtp-bar-labels { display: flex; justify-content: space-between; font-size: 8px; color: var(--text3); margin-top: 3px; }

  .stats-row { display: grid; grid-template-columns: repeat(4,1fr); gap: 4px; padding: 0 8px 4px; }
  .stat-box  { display: flex; flex-direction: column; align-items: center; background: var(--panel2); border-radius: var(--radius); border: 1px solid var(--border); padding: 5px 3px; }
  .sv { font-size: 13px; font-weight: 700; color: var(--text); }
  .sl { font-size: 7px; color: var(--text3); text-transform: uppercase; letter-spacing: 0.3px; }

  .loading { padding: 16px; text-align: center; color: var(--text3); font-size: 10px; }

  /* ── Breakdown ── */
  .breakdown-row { display: flex; align-items: center; gap: 6px; padding: 3px 10px; }
  .sym-dot  { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
  .sym-name { font-size: 9px; font-weight: 700; width: 52px; flex-shrink: 0; font-family: var(--mono); }
  .breakdown-bar-wrap { flex: 1; height: 10px; background: var(--panel3); border-radius: 2px; overflow: hidden; }
  .breakdown-bar { height: 100%; }
  .breakdown-pct { font-size: 9px; font-weight: 700; width: 38px; text-align: right; flex-shrink: 0; font-family: var(--mono); }

  .breakdown-detail { display: flex; gap: 6px; padding: 1px 10px 1px 24px; font-size: 8px; color: var(--text3); }
  .bd-n { color: var(--text2); width: 18px; }
  .bd-prob { width: 44px; }
  .bd-pay { flex: 1; }
  .bd-contrib { color: var(--green); }

  /* ── Frequency table ── */
  .freq-table { padding: 0 8px 4px; font-size: 9px; }
  .freq-header { display: flex; gap: 2px; padding: 2px 0 4px; font-size: 8px; font-weight: 700; color: var(--text3); }
  .freq-sym { width: 54px; flex-shrink: 0; }
  .freq-col { flex: 1; text-align: center; text-transform: uppercase; }
  .freq-row { display: flex; gap: 2px; align-items: flex-end; margin-bottom: 2px; }
  .freq-sym-name { width: 54px; flex-shrink: 0; font-family: var(--mono); font-size: 8px; font-weight: 700; }
  .freq-cell { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 1px; }
  .freq-bar-cell { width: 100%; height: 22px; background: var(--panel3); border-radius: 2px; display: flex; align-items: flex-end; overflow: hidden; }
  .freq-fill { width: 100%; min-height: 1px; border-radius: 1px; }
  .freq-count { font-size: 7px; color: var(--text3); }

  /* ── Reel strip editor ── */
  .reel-tabs { display: flex; flex-wrap: wrap; gap: 2px; padding: 0 8px 6px; }
  .reel-tab {
    padding: 3px 8px; font-size: 9px; font-weight: 700;
    background: var(--panel2); border: 1px solid var(--border2);
    border-radius: 3px; cursor: pointer; color: var(--text2);
    transition: border-color 0.12s, color 0.12s;
  }
  .reel-tab:hover { border-color: var(--rc, var(--blue)); color: var(--rc, var(--text)); }
  .reel-tab.active { border-color: var(--rc, var(--blue)); color: var(--rc, var(--text)); background: rgba(255,255,255,0.05); }
  .reel-len { font-weight: normal; opacity: 0.6; }

  .strip-editor { padding: 0 8px; }
  .strip-add-row { display: flex; gap: 4px; margin-bottom: 6px; }
  .strip-sym-sel {
    flex: 1; padding: 3px 4px; font-size: 9px; font-family: var(--mono);
    background: var(--panel2); border: 1px solid var(--border2);
    border-radius: var(--radius); color: var(--text); outline: none;
  }
  .strip-add-btn, .strip-reset-btn {
    padding: 3px 7px; font-size: 9px; background: var(--panel2);
    border: 1px solid var(--border2); border-radius: var(--radius);
    cursor: pointer; color: var(--text2); white-space: nowrap;
  }
  .strip-add-btn:hover { border-color: var(--green); color: var(--green); }
  .strip-reset-btn:hover { border-color: var(--blue); color: var(--blue); }

  .strip-list {
    max-height: 180px; overflow-y: auto;
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px;
    border: 1px solid var(--border); border-radius: var(--radius); padding: 4px;
    background: var(--bg);
  }
  .strip-item { display: flex; align-items: center; gap: 3px; background: var(--panel2); border-radius: 3px; padding: 2px 4px; }
  .si-idx  { font-size: 7px; color: var(--text3); width: 14px; flex-shrink: 0; text-align: right; }
  .si-sym  { font-size: 8px; font-family: var(--mono); font-weight: 700; flex: 1; border-left: 2px solid; padding-left: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .si-del  { background: none; border: none; color: var(--text3); font-size: 8px; cursor: pointer; padding: 0 2px; flex-shrink: 0; }
  .si-del:hover { color: var(--accent); }

  /* ── Optimizer ── */
  .optimizer-body, .mc-body { padding: 4px 8px; }
  .cfg-row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
  .lbl { font-size: 9px; color: var(--text2); text-transform: uppercase; letter-spacing: 0.3px; flex-shrink: 0; width: 60px; text-align: right; }
  .rtp-target-val { font-size: 11px; color: var(--cyan); font-weight: 700; width: 38px; text-align: right; flex-shrink: 0; }
  .opt-hint, .mc-hint { font-size: 9px; color: var(--text3); line-height: 1.5; margin-bottom: 6px; }
  .opt-msg { font-size: 9px; color: var(--green); margin-bottom: 4px; }
  .mc-result { font-size: 11px; font-weight: 600; color: var(--text); margin-bottom: 6px; }
  .mc-diff { font-size: 9px; color: var(--text3); margin-left: 4px; }

  .action-btn {
    display: block; width: 100%; padding: 7px 12px; font-size: 10px; font-weight: 700;
    border-radius: var(--radius); cursor: pointer;
    background: var(--panel2); border: 1px solid var(--border2); color: var(--text);
    transition: background 0.15s, border-color 0.15s;
  }
  .action-btn:hover:not(:disabled) { background: var(--panel3); border-color: var(--blue); }
  .action-btn:disabled { opacity: 0.4; cursor: not-allowed; }

  /* ── SDK preview ── */
  .sdk-hint { font-size: 9px; color: var(--text3); padding: 0 10px 6px; line-height: 1.5; }
  .sdk-hint code { color: var(--cyan); font-family: var(--mono); font-size: 9px; }
  .sdk-json {
    font-size: 8.5px; font-family: var(--mono); color: var(--text2);
    background: var(--bg); border: 1px solid var(--border);
    padding: 8px 10px; margin: 0 8px 4px;
    border-radius: var(--radius); overflow-x: auto;
    max-height: 280px; overflow-y: auto; line-height: 1.5;
    white-space: pre;
  }
  .sdk-empty { padding: 10px 12px; font-size: 10px; color: var(--text3); text-align: center; }
</style>
