/**
 * Tvashtar Math Engine
 * Mirrors the Stake Engine Math SDK's analytical tooling.
 * All functions are pure — no side effects.
 */

// ── Symbol frequency per reel ─────────────────────────────────
export function getSymbolFrequencies(reelStrips) {
  return reelStrips.map(strip => {
    const freq = {};
    for (const s of strip) freq[s] = (freq[s] || 0) + 1;
    return { freq, total: strip.length };
  });
}

// ── Probability helpers ───────────────────────────────────────

/**
 * Probability that reel `c` shows symbol `sym` (or wild as substitute)
 * at any random stop position.
 */
function pSym(strip, sym) {
  const wildCount = strip.filter(s => s === 'wild').length;
  const symCount  = strip.filter(s => s === sym).length;
  if (sym === 'wild') return wildCount / strip.length;
  return (symCount + wildCount) / strip.length;
}

/**
 * P(exactly n of symbol `sym` starting left-to-right on a payline).
 * Accounts for wild substitution.
 */
function probExactlyN(reelStrips, sym, n) {
  const cols = reelStrips.length;
  let p = 1;
  for (let c = 0; c < n; c++) {
    p *= pSym(reelStrips[c], sym);
  }
  if (n < cols) {
    // Must NOT continue on reel n
    p *= (1 - pSym(reelStrips[n], sym));
  }
  return p;
}

// ── Scatter probability ───────────────────────────────────────
/**
 * Probability of getting exactly `k` scatter symbols anywhere on the grid.
 * Uses the Poisson binomial distribution (independent but different probabilities).
 */
function probScatterCount(reelStrips, rows, k) {
  // Each reel×row position is an independent Bernoulli trial.
  const positions = [];
  for (const strip of reelStrips) {
    const p = strip.filter(s => s === 'scatter').length / strip.length;
    for (let r = 0; r < rows; r++) positions.push(p); // same strip, same p per row
  }
  // Dynamic programming for exact k occurrences
  let dp = [1, ...new Array(positions.length).fill(0)];
  for (const p of positions) {
    const ndp = new Array(dp.length).fill(0);
    for (let j = 0; j < dp.length; j++) {
      if (dp[j] === 0) continue;
      ndp[j]     += dp[j] * (1 - p);
      ndp[j + 1] += dp[j] * p;
    }
    dp = ndp;
  }
  return dp[k] || 0;
}

// ── Core RTP Calculator ───────────────────────────────────────
/**
 * Calculates theoretical RTP (0–100 %) from reel strips, paytable, and paylines.
 * Uses the Stake Engine formula: payout contribution = P(exactly N) × paytableValue / 10
 *
 * Returns: { rtp, breakdown: [ { symbol, n, prob, payout, contribution }... ], scatterContrib }
 */
export function calculateRTP(reelStrips, paytable, paylines, rows = 3) {
  if (!reelStrips?.length || !paytable || !paylines?.length) return { rtp: 0, breakdown: [], scatterContrib: 0 };

  const cols = reelStrips.length;
  const breakdown = [];
  let totalRTP = 0;

  for (const [sym, pays] of Object.entries(paytable)) {
    if (sym === 'scatter') continue;

    const maxN = Math.min(cols, 5);
    for (let n = maxN; n >= 3; n--) {
      const payout = pays[n];
      if (!payout) continue;

      // Average probability across all paylines (they differ by row position but
      // reel strips are per-column only, so row is irrelevant for independent reels).
      const prob = probExactlyN(reelStrips, sym, n);

      // Multiply by number of paylines (each payline is an independent win opportunity)
      const contribution = prob * paylines.length * payout / 10 * 100;
      breakdown.push({ symbol: sym, n, prob, payout, contribution });
      totalRTP += contribution;
    }
  }

  // Scatter contribution
  let scatterContrib = 0;
  if (paytable.scatter) {
    for (let k = 3; k <= cols * rows; k++) {
      const pay = paytable.scatter[Math.min(k, 5)];
      if (!pay) continue;
      const prob = probScatterCount(reelStrips, rows, k);
      const c = prob * pay / 10 * 100;
      scatterContrib += c;
    }
  }
  totalRTP += scatterContrib;

  return { rtp: totalRTP, breakdown, scatterContrib };
}

// ── Hit Frequency per payline ─────────────────────────────────
export function calculateHitFrequency(reelStrips, paytable, paylines) {
  const cols = reelStrips.length;
  const results = [];

  for (let li = 0; li < paylines.length; li++) {
    let pHit = 0;
    for (const [sym] of Object.entries(paytable)) {
      if (sym === 'scatter') continue;
      for (let n = 3; n <= Math.min(cols, 5); n++) {
        if (!paytable[sym][n]) continue;
        pHit += probExactlyN(reelStrips, sym, n);
      }
    }
    // Clamp (can exceed 1 due to wild overlap, approximate)
    results.push({ line: li, hitFreq: Math.min(pHit, 0.999) });
  }

  const avgHitFreq = results.reduce((s, r) => s + r.hitFreq, 0) / results.length;
  // P(any line hits) ≈ 1 - Π(1 - hitFreq_i)  (independent approximation)
  const anyHit = 1 - results.reduce((prod, r) => prod * (1 - r.hitFreq), 1);

  return { lines: results, avgHitFreq, anyHit };
}

// ── Win distribution ──────────────────────────────────────────
export function calculateWinDistribution(reelStrips, paytable, paylines) {
  const { breakdown, scatterContrib } = calculateRTP(reelStrips, paytable, paylines);
  const groups = { small: 0, medium: 0, large: 0, mega: 0 };
  for (const b of breakdown) {
    const mult = b.payout; // payout value = multiplier × 10
    if (mult < 20)        groups.small  += b.contribution;
    else if (mult < 100)  groups.medium += b.contribution;
    else if (mult < 500)  groups.large  += b.contribution;
    else                  groups.mega   += b.contribution;
  }
  groups.scatter = scatterContrib;
  return groups;
}

// ── Theoretical volatility score ─────────────────────────────
export function estimateVolatility(reelStrips, paytable, paylines) {
  const dist = calculateWinDistribution(reelStrips, paytable, paylines);
  const { anyHit } = calculateHitFrequency(reelStrips, paytable, paylines);
  // Simple heuristic: higher ratio of large/mega wins = higher volatility
  const total = Object.values(dist).reduce((a, b) => a + b, 0.001);
  const highRatio = (dist.large + dist.mega) / total;
  const score = highRatio / Math.max(anyHit, 0.01);
  if (score > 0.5) return { label: 'High', score };
  if (score > 0.2) return { label: 'Medium', score };
  return { label: 'Low', score };
}

// ── RTP Optimizer ─────────────────────────────────────────────
/**
 * Adjusts wild symbol counts on each reel strip to nudge RTP toward targetRTP.
 * Returns new reel strips (does NOT mutate originals).
 *
 * Strategy: binary search on wild count multiplier.
 */
export function optimizeReelStrips(reelStrips, paytable, paylines, rows, targetRTP, maxIter = 40) {
  // Work on clones
  let strips = reelStrips.map(s => [...s]);
  const SYMBOLS_ALL = Array.from(new Set(strips.flat()));

  for (let iter = 0; iter < maxIter; iter++) {
    const { rtp } = calculateRTP(strips, paytable, paylines, rows);
    const diff = targetRTP - rtp;
    if (Math.abs(diff) < 0.15) break;

    if (diff > 0) {
      // Need more RTP → add one wild to the reel with fewest wilds
      let minWilds = Infinity, minCol = 0;
      for (let c = 0; c < strips.length; c++) {
        const w = strips[c].filter(s => s === 'wild').length;
        if (w < minWilds) { minWilds = w; minCol = c; }
      }
      // Replace the most-frequent low-value symbol with a wild
      const freq = {};
      for (const s of strips[minCol]) freq[s] = (freq[s] || 0) + 1;
      const lowSym = Object.entries(freq)
        .filter(([s]) => s !== 'wild' && s !== 'scatter')
        .sort((a, b) => (paytable[a[0]]?.[3] ?? 0) - (paytable[b[0]]?.[3] ?? 0))[0]?.[0];
      if (lowSym) {
        const idx = strips[minCol].lastIndexOf(lowSym);
        if (idx !== -1) strips[minCol][idx] = 'wild';
      }
    } else {
      // Need less RTP → replace a wild with a low-value symbol
      let maxWilds = 0, maxCol = 0;
      for (let c = 0; c < strips.length; c++) {
        const w = strips[c].filter(s => s === 'wild').length;
        if (w > maxWilds) { maxWilds = w; maxCol = c; }
      }
      if (maxWilds === 0) break;
      const idx = strips[maxCol].lastIndexOf('wild');
      if (idx !== -1) strips[maxCol][idx] = 'coin'; // replace with lowest-value symbol
    }
  }
  return strips;
}

// ── Generate SDK-compatible round response ────────────────────
/**
 * Simulates one round and returns the exact same JSON structure as
 * the Stake Engine Web SDK's engine.play() function.
 */
export function simulateRound(reelStrips, paytable, paylines, config, bet = 1.0, multiplier = 1) {
  const cols = config.cols ?? 5;
  const rows = config.rows ?? 3;

  const stopPositions = reelStrips.map(strip => Math.floor(Math.random() * strip.length));
  const grid = reelStrips.map((strip, c) =>
    Array.from({ length: rows }, (_, r) => strip[(stopPositions[c] + r) % strip.length])
  );

  // Evaluate wins
  const wins = [];
  paylines.forEach((line, lineIdx) => {
    if (line.length > cols) return;
    let count = 1;
    const firstSym = grid[0]?.[line[0]]; if (!firstSym) return;
    const effectiveSym = firstSym === 'wild' ? grid[1]?.[line[1]] ?? 'wild' : firstSym;
    for (let c = 1; c < cols; c++) {
      const sym = grid[c]?.[line[c]];
      if (sym === effectiveSym || sym === 'wild' || effectiveSym === 'wild') count++;
      else break;
    }
    if (count >= 3) {
      const pay = paytable[effectiveSym]?.[Math.min(count, 5)] ?? 0;
      if (pay > 0) wins.push({
        payline: lineIdx, symbol: effectiveSym, count,
        amount: parseFloat((pay * bet * multiplier).toFixed(2)),
        positions: Array.from({ length: count }, (_, i) => ({ col: i, row: line[i] })),
      });
    }
  });

  // Scatter
  const scatterCount = grid.flat().filter(s => s === 'scatter').length;
  if (scatterCount >= 3) {
    const pay = paytable.scatter?.[Math.min(scatterCount, 5)] ?? 0;
    if (pay > 0) wins.push({ payline: -1, symbol: 'scatter', count: scatterCount,
      amount: parseFloat((pay * bet).toFixed(2)), positions: [] });
  }

  const totalWin = parseFloat(wins.reduce((s, w) => s + w.amount, 0).toFixed(2));
  const ratio = bet > 0 ? totalWin / bet : 0;
  const winTier = ratio >= 100 ? 'jackpot' : ratio >= 50 ? 'mega_win' : ratio >= 20 ? 'big_win' :
                  ratio >= 5 ? 'win' : ratio > 0 ? 'small_win' : 'none';
  const freeSpinsAwarded = scatterCount >= 3 ? scatterCount * 3 : 0;

  return {
    action: 'spin',
    round_id: `round_${Date.now()}`,
    timestamp: new Date().toISOString(),
    bet, total_win: totalWin, win_tier: winTier, multiplier,
    grid, stop_positions: stopPositions,
    wins: wins.map(w => ({ payline: w.payline, symbol: w.symbol, count: w.count, amount: w.amount, positions: w.positions })),
    features: {
      free_spins: freeSpinsAwarded > 0 ? { awarded: freeSpinsAwarded } : null,
      scatter_count: scatterCount,
      multiplier: multiplier > 1 ? multiplier : null,
    },
    animation: {
      state: winTier === 'none' ? 'idle' : winTier,
      winning_symbols: wins.flatMap(w => w.positions),
      celebration: winTier,
      reel_stop_delays: Array.from({ length: cols }, (_, i) => 600 + i * 280),
    },
    is_free_spin: false,
    free_spins_remaining: freeSpinsAwarded,
  };
}

// ── Monte Carlo RTP verification ──────────────────────────────
export function monteCarloRTP(reelStrips, paytable, paylines, rows, iterations = 10000) {
  let totalWon = 0;
  const config = { cols: reelStrips.length, rows };
  for (let i = 0; i < iterations; i++) {
    const round = simulateRound(reelStrips, paytable, paylines, config, 1.0, 1);
    totalWon += round.total_win;
  }
  return (totalWon / iterations) * 100;
}
