// Central reactive state — Stake Engine Web SDK aligned
import { defaultUILayout } from './uiSpecs.js';

// ── Symbol definitions (SDK canonical names) ─────────────────
export const SYMBOLS = [
  { id: 'wild',       label: 'WILD',  color: 0xaa44ff, hex: '#aa44ff' },
  { id: 'scatter',    label: 'SCAT',  color: 0x44ff88, hex: '#44ff88' },
  { id: 'seven',      label: '7',     color: 0xe94560, hex: '#e94560' },
  { id: 'diamond',    label: 'DIAM',  color: 0x4488ff, hex: '#4488ff' },
  { id: 'star',       label: 'STAR',  color: 0x00d4ff, hex: '#00d4ff' },
  { id: 'bell',       label: 'BELL',  color: 0xffd700, hex: '#ffd700' },
  { id: 'cherry',     label: 'CHRY',  color: 0xff6b9d, hex: '#ff6b9d' },
  { id: 'bar',        label: 'BAR',   color: 0xaaaacc, hex: '#aaaacc' },
  { id: 'coin',       label: 'COIN',  color: 0xf0a500, hex: '#f0a500' },
  { id: 'multiplier', label: 'MULT',  color: 0xff8844, hex: '#ff8844' },
];

export const PAYTABLE = {
  wild:       { 3: 50,  4: 200, 5: 1000 },
  scatter:    { 3: 5,   4: 20,  5: 100  },
  seven:      { 3: 20,  4: 80,  5: 400  },
  diamond:    { 3: 15,  4: 60,  5: 300  },
  star:       { 3: 10,  4: 40,  5: 200  },
  bell:       { 3: 8,   4: 30,  5: 150  },
  cherry:     { 3: 5,   4: 20,  5: 100  },
  bar:        { 3: 4,   4: 15,  5: 75   },
  coin:       { 3: 3,   4: 10,  5: 50   },
  multiplier: { 3: 15,  4: 60,  5: 300  },
};

// SDK-standard paylines (5-reel, row indices)
export const DEFAULT_PAYLINES = [
  [1, 1, 1, 1, 1], // centre row
  [0, 0, 0, 0, 0], // top row
  [2, 2, 2, 2, 2], // bottom row
  [0, 1, 2, 1, 0], // V
  [2, 1, 0, 1, 2], // inverted V
  [0, 0, 1, 2, 2], // staircase down
  [2, 2, 1, 0, 0], // staircase up
  [1, 0, 0, 0, 1], // dip-top
  [1, 2, 2, 2, 1], // dip-bottom
];

// Default reel strips — SDK symbol names, 20 stops each reel
export const DEFAULT_REEL_STRIPS = [
  ['wild','seven','diamond','star','bell','cherry','bar','coin','scatter','seven','diamond','star','bell','cherry','bar','coin','coin','diamond','bar','star'],
  ['star','bell','cherry','bar','coin','wild','seven','diamond','star','bell','cherry','bar','coin','coin','diamond','scatter','bar','star','seven','bell'],
  ['diamond','star','bell','cherry','bar','coin','seven','wild','diamond','star','bell','scatter','bar','coin','coin','diamond','bar','star','seven','bell'],
  ['coin','diamond','bar','star','seven','bell','cherry','bar','coin','wild','diamond','star','bell','cherry','scatter','coin','diamond','bar','star','seven'],
  ['bell','cherry','bar','coin','diamond','star','seven','bell','cherry','bar','coin','wild','diamond','star','bell','scatter','coin','diamond','bar','star'],
];

// ── Helpers ───────────────────────────────────────────────────
function makeId() { return Math.random().toString(36).slice(2, 9); }

function randomSymId() {
  return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)].id;
}

function makeGrid(cols, rows) {
  return Array.from({ length: cols }, () =>
    Array.from({ length: rows }, () => randomSymId())
  );
}

// ── Win evaluation (payline-based) ────────────────────────────
export function evaluateWins(grid, cols, rows, paylines) {
  const lines = paylines ?? DEFAULT_PAYLINES;
  const wins = [];
  for (const [lineIdx, line] of lines.entries()) {
    if (line.length > cols) continue;
    const firstSym = grid[0]?.[line[0]];
    if (!firstSym) continue;
    let matchSym = firstSym === 'wild' ? null : firstSym;
    let count = 1;
    const positions = [{ col: 0, row: line[0] }];
    for (let c = 1; c < cols; c++) {
      const s = grid[c]?.[line[c]];
      if (!s) break;
      if (s === 'wild') { count++; positions.push({ col: c, row: line[c] }); continue; }
      if (matchSym === null) { matchSym = s; count++; positions.push({ col: c, row: line[c] }); continue; }
      if (s === matchSym) { count++; positions.push({ col: c, row: line[c] }); } else break;
    }
    if (matchSym && count >= 3) {
      const payout = PAYTABLE[matchSym]?.[count] ?? 0;
      if (payout > 0) wins.push({ line: lineIdx, row: line[0], symbol: matchSym, count, payout, positions });
    }
  }
  // Scatter win (any 3+ scatter anywhere)
  const scatterCount = grid.flat().filter(s => s === 'scatter').length;
  if (scatterCount >= 3) {
    const payout = PAYTABLE.scatter?.[Math.min(scatterCount, 5)] ?? 0;
    if (payout > 0) wins.push({ line: -1, row: -1, symbol: 'scatter', count: scatterCount, payout, positions: [] });
  }
  return wins;
}

// ── Near-miss detection ───────────────────────────────────────
export function detectNearMiss(grid, cols, rows) {
  // Returns array of { col, row } positions that are part of a near-miss (2 matching in first 4 cols, none in 5th)
  const near = [];
  for (const line of DEFAULT_PAYLINES) {
    if (line.length > cols) continue;
    const firstSym = grid[0]?.[line[0]];
    if (!firstSym || firstSym === 'wild') continue;
    let count = 1;
    for (let c = 1; c < Math.min(4, cols); c++) {
      const s = grid[c]?.[line[c]];
      if (s === firstSym || s === 'wild') count++; else break;
    }
    // Check 5th reel misses
    const last = grid[cols - 1]?.[line[cols - 1]];
    if (count === cols - 1 && last !== firstSym && last !== 'wild') {
      for (let c = 0; c < count; c++) near.push({ col: c, row: line[c] });
    }
  }
  return near;
}

// ── Scene config ──────────────────────────────────────────────
export const config = $state({
  cols: 5,
  rows: 3,
  cellW: 96,
  cellH: 96,
  gap: 4,
  projectName: 'MySlotGame',
  rtp: 96.0,
  volatility: 'medium',
  minBet: 0.20,
  maxBet: 100.00,
});

// Editable reel strips
export const reelStrips = $state(DEFAULT_REEL_STRIPS.map(s => [...s]));

// Active paylines
export const paylines = $state(DEFAULT_PAYLINES.map(l => [...l]));

// ── Scene elements ────────────────────────────────────────────
export const elements = $state([
  { id: 'bg',    type: 'background', label: 'Background', x: 0,   y: 0,   width: 960, height: 600, color: '#0d0d14', locked: false, visible: true },
  { id: 'frame', type: 'frame',      label: 'Reel Frame',  x: 160, y: 60,  width: 640, height: 480, color: '#252540', locked: false, visible: true },
]);

// ── Selection ─────────────────────────────────────────────────
export const selection = $state({ id: null });

// ── Game state ────────────────────────────────────────────────
export const game = $state({
  spinning: false,
  stoppedReels: [true, true, true, true, true],
  grid: makeGrid(5, 3),
  wins: [],
  nearMiss: [],
  balance: 1000,
  bet: 10,
  lastWin: 0,
  spinCount: 0,
  animState: 'idle',   // idle | win | big_win | bonus | near_miss | free_spins
  winTier: 'none',
});

// ── Imported sprites ──────────────────────────────────────────
// { id, name, src (data URL) }
export const sprites = $state([]);

// ── Forced outcome (cheat/test) ───────────────────────────────
// grid: [[symId,symId,symId], ...] one array per col, or null
export const forcedNextGrid = $state({ active: false, grid: null });

export function setForcedGrid(grid) {
  forcedNextGrid.active = true;
  forcedNextGrid.grid = grid.map(col => [...col]);
}

export function clearForcedGrid() {
  forcedNextGrid.active = false;
  forcedNextGrid.grid = null;
}

// ── Free Spins state ──────────────────────────────────────────
export const freeSpin = $state({
  active: false,
  remaining: 0,
  total: 0,
  multiplier: 1,
  totalWon: 0,
});

export function triggerFreeSpins(count = 10, multiplier = 1) {
  freeSpin.active = true;
  freeSpin.remaining = count;
  freeSpin.total = count;
  freeSpin.multiplier = multiplier;
  freeSpin.totalWon = 0;
}

export function endFreeSpins() {
  freeSpin.active = false;
  freeSpin.remaining = 0;
  freeSpin.total = 0;
}

// ── Auto-spin / RTP tester ────────────────────────────────────
export const autoSpin = $state({
  active: false,
  remaining: 0,
  total: 0,
  delay: 200,   // ms between spins (0 = instant in turbo)
  stats: {
    spins: 0,
    totalBet: 0,
    totalWon: 0,
    hits: 0,
    biggestWin: 0,
    bonusTriggers: 0,
    nearMisses: 0,
  },
});

export function startAutoSpin(count, delay = 200) {
  autoSpin.active = true;
  autoSpin.remaining = count;
  autoSpin.total = count;
  autoSpin.delay = delay;
  // Reset stats
  Object.assign(autoSpin.stats, {
    spins: 0, totalBet: 0, totalWon: 0,
    hits: 0, biggestWin: 0, bonusTriggers: 0, nearMisses: 0,
  });
}

export function stopAutoSpin() {
  autoSpin.active = false;
  autoSpin.remaining = 0;
}

// ── Win history log ───────────────────────────────────────────
export const winHistory = $state([]);  // max 50 entries

function logSpin(bet, win, wins, animState) {
  const entry = {
    id: Date.now(),
    spin: game.spinCount,
    bet,
    win,
    winTier: animState,
    symbols: wins.map(w => `${w.count}×${w.symbol}`).join(', ') || '—',
    isBonus: wins.some(w => w.symbol === 'scatter'),
  };
  winHistory.unshift(entry);
  if (winHistory.length > 50) winHistory.pop();
}

// ── Turbo mode ────────────────────────────────────────────────
export const turbo = $state({ active: false });

// Maps symbol id → sprite id  e.g. { 'seven': 'abc123' }
export const symbolMap = $state({});

// Maps UI element id → sprite id  e.g. { 'spin_button': 'abc123' }
export const uiAssets = $state({});

// Per-element layout — positions and sizes sourced from Stake Engine Web SDK constants.
// x/y = % of 1920×1080 virtual canvas; w/h = SDK virtual pixels.
// See src/lib/uiSpecs.js for full source references.
export const uiLayout = $state(defaultUILayout());

// ── Background ────────────────────────────────────────────────
// Per animation state, an optional sprite ID for background image
export const background = $state({
  color: '#0d0d14',
  states: {
    idle:       { imageId: null },
    win:        { imageId: null },
    big_win:    { imageId: null },
    bonus:      { imageId: null },
    free_spins: { imageId: null },
    near_miss:  { imageId: null },
  },
});

// ── Symbol animation config ───────────────────────────────────
export const symAnimConfig = $state({
  win:       { enabled: true,  scale: 1.18, pulses: 3, duration: 800,  glowColor: '#f0a500', shake: false },
  big_win:   { enabled: true,  scale: 1.30, pulses: 5, duration: 1200, glowColor: '#aa44ff', shake: false },
  bonus:     { enabled: true,  scale: 1.25, pulses: 4, duration: 1000, glowColor: '#44ff88', shake: false },
  near_miss: { enabled: true,  scale: 0.95, pulses: 2, duration: 400,  glowColor: '#e94560', shake: true  },
  idle:      { enabled: false, scale: 1.0,  pulses: 1, duration: 2000, glowColor: null,      shake: false },
});

// ── UI state ──────────────────────────────────────────────────
export const ui = $state({
  timelineCollapsed: false,
  exportModalOpen: false,
});

// ── Timeline ──────────────────────────────────────────────────
export const timeline = $state({
  playing: false,
  currentFrame: 0,
  duration: 120,
  fps: 30,
});

// ── Actions ───────────────────────────────────────────────────

export function selectElement(id) {
  selection.id = id;
}

export function updateElement(id, props) {
  const el = elements.find(e => e.id === id);
  if (el) Object.assign(el, props);
}

export function addElement(type) {
  const id = makeId();
  elements.push({
    id, type,
    label: type.charAt(0).toUpperCase() + type.slice(1) + '_' + id,
    x: 200, y: 200, width: 120, height: 40,
    color: '#4488ff',
    text: type === 'text' ? 'Label' : undefined,
    locked: false, visible: true,
  });
  selection.id = id;
}

export function removeElement(id) {
  const idx = elements.findIndex(e => e.id === id);
  if (idx !== -1) elements.splice(idx, 1);
  if (selection.id === id) selection.id = null;
}

export function startSpin() {
  if (game.spinning) return;

  // Free spins — no bet deducted
  if (freeSpin.active) {
    if (freeSpin.remaining <= 0) { endFreeSpins(); return; }
  } else {
    if (game.balance < game.bet) return;
    game.balance -= game.bet;
  }

  game.spinning = true;
  game.wins = [];
  game.nearMiss = [];
  game.lastWin = 0;
  game.animState = freeSpin.active ? 'free_spins' : 'idle';
  game.winTier = 'none';
  game.spinCount++;
  game.stoppedReels = Array(config.cols).fill(false);
  game.grid = makeGrid(config.cols, config.rows);

  // Stagger stop delays — much shorter in turbo mode
  const base = turbo.active ? 120 : 700;
  const step = turbo.active ? 80  : 380;
  const jitter = turbo.active ? 0  : 120;
  for (let c = 0; c < config.cols; c++) {
    const delay = base + c * step + Math.random() * jitter;
    setTimeout(() => signalReelStop(c), delay);
  }
}

export function signalReelStop(col) {
  game.stoppedReels[col] = true;
}

export function reelLanded(col, symbols) {
  if (!game.grid[col]) game.grid[col] = [];
  for (let r = 0; r < symbols.length; r++) {
    game.grid[col][r] = symbols[r];
  }
  const allStopped = game.stoppedReels.every(Boolean);
  if (!allStopped) return;

  const evalDelay = turbo.active ? 20 : 80;
  setTimeout(() => {
    game.spinning = false;
    const wins = evaluateWins(game.grid, config.cols, config.rows, paylines);
    game.wins = wins;

    // Apply free-spin multiplier
    const multiplier = freeSpin.active ? freeSpin.multiplier : 1;
    game.lastWin = wins.reduce((s, w) => s + w.payout * game.bet / 10, 0) * multiplier;
    game.balance += game.lastWin;

    // Determine win tier
    const ratio = game.bet > 0 ? game.lastWin / game.bet : 0;
    if (ratio >= 50)           game.winTier = 'big_win';
    else if (game.lastWin > 0) game.winTier = 'win';
    else                        game.winTier = 'none';

    const scatterWin = wins.find(w => w.symbol === 'scatter');
    if (scatterWin) game.winTier = 'bonus';

    if (wins.length === 0) {
      game.nearMiss = detectNearMiss(game.grid, config.cols, config.rows);
      game.animState = freeSpin.active ? 'free_spins' : (game.nearMiss.length > 0 ? 'near_miss' : 'idle');
    } else {
      game.animState = freeSpin.active ? 'free_spins' : game.winTier;
    }

    // Log to win history
    logSpin(game.bet, game.lastWin, wins, game.animState);

    // Update auto-spin stats
    if (autoSpin.active) {
      autoSpin.stats.spins++;
      autoSpin.stats.totalBet += game.bet;
      autoSpin.stats.totalWon += game.lastWin;
      if (game.lastWin > 0) autoSpin.stats.hits++;
      if (game.lastWin > autoSpin.stats.biggestWin) autoSpin.stats.biggestWin = game.lastWin;
      if (scatterWin) autoSpin.stats.bonusTriggers++;
      if (game.nearMiss.length > 0) autoSpin.stats.nearMisses++;
      autoSpin.remaining--;
      if (autoSpin.remaining <= 0) { autoSpin.active = false; }
    }

    // Free spin bookkeeping
    if (freeSpin.active) {
      freeSpin.totalWon += game.lastWin;
      freeSpin.remaining--;
      if (freeSpin.remaining <= 0) endFreeSpins();
    }

    // Auto-spin next round
    if (autoSpin.active && autoSpin.remaining > 0) {
      setTimeout(() => startSpin(), autoSpin.delay);
    }
    // Free spins auto-continue
    if (freeSpin.active && freeSpin.remaining > 0) {
      const fsDelay = turbo.active ? 150 : 600;
      setTimeout(() => startSpin(), fsDelay);
    }

    // Clear forced grid after use
    if (forcedNextGrid.active) clearForcedGrid();
  }, evalDelay);
}

// ── Background removal (Canvas API) ───────────────────────────
export function removeBackground(dataURL, tolerance = 30) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, img.width, img.height);
      const d = imgData.data;

      // Sample background from four corners, take average
      const corners = [0, (img.width - 1) * 4, (img.height - 1) * img.width * 4, ((img.height - 1) * img.width + img.width - 1) * 4];
      let bgR = 0, bgG = 0, bgB = 0;
      for (const c of corners) { bgR += d[c]; bgG += d[c + 1]; bgB += d[c + 2]; }
      bgR = Math.round(bgR / 4); bgG = Math.round(bgG / 4); bgB = Math.round(bgB / 4);

      const thresh = tolerance * 2.55;
      for (let i = 0; i < d.length; i += 4) {
        const dr = d[i] - bgR, dg = d[i + 1] - bgG, db = d[i + 2] - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist < thresh) d[i + 3] = 0;
      }
      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(dataURL);
    img.src = dataURL;
  });
}

// ── Export: full project JSON (save/load) ─────────────────────
export function exportProject() {
  const data = {
    version: '1.0',
    name: config.projectName,
    config: {
      cols: config.cols, rows: config.rows,
      cellW: config.cellW, cellH: config.cellH, gap: config.gap,
      rtp: config.rtp, volatility: config.volatility,
      minBet: config.minBet, maxBet: config.maxBet,
    },
    background: {
      color: background.color,
      states: JSON.parse(JSON.stringify(background.states)),
    },
    reelStrips: reelStrips.map(r => [...r]),
    paylines: paylines.map(l => [...l]),
    paytable: JSON.parse(JSON.stringify(PAYTABLE)),
    sprites: sprites.map(s => ({ id: s.id, name: s.name, src: s.src })),
    symbolMap: { ...symbolMap },
    symAnimConfig: JSON.parse(JSON.stringify(symAnimConfig)),
  };
  return JSON.stringify(data, null, 2);
}

// ── Export: Stake Engine Web SDK compatible config ─────────────
export function exportSDKConfig() {
  // symbolMap in SDK format: symbol -> './assets/symbol_<name>.png'
  const sdkSymbolMap = {};
  for (const sym of SYMBOLS) {
    if (symbolMap[sym.id]) {
      sdkSymbolMap[sym.id] = `./assets/symbol_${sym.id}.png`;
    }
  }

  const data = {
    game: {
      name: config.projectName,
      version: '1.0.0',
      cols: config.cols,
      rows: config.rows,
      symbolSize: Math.max(config.cellW, config.cellH),
      rtp: config.rtp,
      volatility: config.volatility,
      minBet: config.minBet,
      maxBet: config.maxBet,
      defaultBet: game.bet,
    },
    symbols: Object.fromEntries(SYMBOLS.map(s => [s.id, {
      type: s.id === 'wild' ? 'wild' : s.id === 'scatter' ? 'scatter' : s.id === 'multiplier' ? 'multiplier' : 'standard',
      label: s.label,
      color: s.hex,
    }])),
    paytable: JSON.parse(JSON.stringify(PAYTABLE)),
    reelStrips: Object.fromEntries(
      reelStrips.map((strip, i) => [`reel${i + 1}`, strip])
    ),
    paylines: paylines.map(l => [...l]),
    symbolMap: sdkSymbolMap,
    animationStates: ['idle', 'win', 'big_win', 'bonus', 'near_miss', 'free_spins'],
    backgrounds: Object.fromEntries(
      Object.entries(background.states).map(([state, val]) => {
        const spr = val.imageId ? sprites.find(s => s.id === val.imageId) : null;
        return [state, spr ? `./assets/bg_${state}.png` : null];
      })
    ),
  };
  return JSON.stringify(data, null, 2);
}

// ── Load project from JSON ────────────────────────────────────
export function loadProject(json) {
  try {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    if (data.config) {
      Object.assign(config, data.config);
      if (data.name) config.projectName = data.name;
    }
    if (data.background) {
      background.color = data.background.color ?? '#0d0d14';
      if (data.background.states) Object.assign(background.states, data.background.states);
    }
    if (data.reelStrips) {
      reelStrips.splice(0, reelStrips.length, ...data.reelStrips.map(r => [...r]));
    }
    if (data.paylines) {
      paylines.splice(0, paylines.length, ...data.paylines.map(l => [...l]));
    }
    if (data.sprites) {
      sprites.splice(0, sprites.length, ...data.sprites);
    }
    if (data.symbolMap) {
      for (const k of Object.keys(symbolMap)) delete symbolMap[k];
      Object.assign(symbolMap, data.symbolMap);
    }
    if (data.symAnimConfig) {
      Object.assign(symAnimConfig, data.symAnimConfig);
    }
    return true;
  } catch (e) {
    console.error('Load project error:', e);
    return false;
  }
}

// ── Download helper ───────────────────────────────────────────
export function downloadText(filename, content) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export function downloadDataURL(filename, dataURL) {
  const a = document.createElement('a');
  a.href = dataURL; a.download = filename; a.click();
}
