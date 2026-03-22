/**
 * Stake Engine Web SDK — UI element specifications
 *
 * Virtual coordinate space: 1920 × 1080 (desktop/landscape reference)
 * All x/y below are percentages of that 1920 × 1080 space.
 * w/h are virtual pixels (not screen pixels — the SDK scales uniformly to fit).
 *
 * Symbol source art: 200 × 200 px PNG (SDK sprite-sheet canonical size)
 * Scatter symbols:   ~460 × 460 px (2.3–2.5× scale ratio in SDK)
 * Wild symbols:      ~270 × 270 px (1.35–1.68× scale ratio in SDK)
 *
 * Board (5×3 default): 600 × 360 virtual px, centered at 50 / 50 %
 * SYMBOL_SIZE constant in SDK: 120 virtual px
 *
 * Sources:
 *   apps/lines/src/game/constants.ts
 *   packages/utils-layout/src/createLayout.svelte.ts
 *   packages/components-ui-pixi/src/constants.ts
 *   apps/lines/static/assets/sprites/reelsFrame/reels_frame.json   (1080×900 source)
 *   apps/lines/static/assets/sprites/winSmall/…json               (550×87 source)
 *   apps/lines/static/assets/sprites/symbolsStatic/…json          (200×200 source)
 */

// ── Symbol recommended export sizes ────────────────────────────────────────
export const SYMBOL_SPECS = {
  default:    { w: 200, h: 200, note: 'Standard symbol source art size' },
  wild:       { w: 270, h: 270, note: '~1.35× scale ratio in SDK (generate larger)' },
  scatter:    { w: 460, h: 460, note: '~2.3× scale ratio in SDK (generate larger)' },
  multiplier: { w: 270, h: 270, note: 'Treated like wild in SDK' },
};

// ── UI element specs ────────────────────────────────────────────────────────
// genW/genH  = recommended ComfyUI generation dimensions (nearest SD-friendly size)
// sdkW/sdkH  = SDK virtual pixel dimensions
// x/y        = position as % of 1920×1080 virtual canvas
// note       = where the value comes from in SDK source

export const UI_SPECS = {

  // ── Buttons ───────────────────────────────────────────────────────────────
  spin_button: {
    label: 'Spin Button',
    group: 'Buttons',
    icon: '🔘',
    sdkW: 150, sdkH: 150,       // UI_BASE_SIZE = 150 (135 in desktop 0.9 scale)
    genW: 512, genH: 512,       // Square — generate at 512×512, SDK scales to 150×150 virt
    x: 50,    y: 87,            // bottom center of screen
    note: 'UI_BASE_SIZE=150 px (components-ui-pixi/constants.ts)',
  },
  spin_button_hover: {
    label: 'Spin Hover',
    group: 'Buttons',
    icon: '✨',
    sdkW: 150, sdkH: 150,
    genW: 512, genH: 512,
    x: 50,    y: 87,
    note: 'Same size as spin_button — alternate texture on hover',
  },
  spin_button_active: {
    label: 'Spin Pressed',
    group: 'Buttons',
    icon: '⬇️',
    sdkW: 150, sdkH: 150,
    genW: 512, genH: 512,
    x: 50,    y: 87,
    note: 'Same size as spin_button — alternate texture on click',
  },
  spin_button_free: {
    label: 'Free Spin Btn',
    group: 'Buttons',
    icon: '🌀',
    sdkW: 150, sdkH: 150,
    genW: 512, genH: 512,
    x: 50,    y: 87,
    note: 'Replaces spin button during free spin rounds',
  },
  turbo_button: {
    label: 'Turbo Button',
    group: 'Buttons',
    icon: '⚡',
    sdkW: 90, sdkH: 90,         // smaller secondary button (~0.6× BASE_SIZE)
    genW: 512, genH: 512,
    x: 62,   y: 87,
    note: 'Secondary icon button — ~90 px virtual square',
  },
  autospin_button: {
    label: 'Auto Spin Btn',
    group: 'Buttons',
    icon: '🔁',
    sdkW: 90, sdkH: 90,
    genW: 512, genH: 512,
    x: 38,   y: 87,
    note: 'Secondary icon button — ~90 px virtual square',
  },

  // ── Frame ─────────────────────────────────────────────────────────────────
  reel_frame: {
    label: 'Reel Frame',
    group: 'Frame',
    icon: '🖼️',
    sdkW: 750, sdkH: 432,       // boardWidth×1.25 = 600×1.25, boardWidth×0.72 (BoardFrame.svelte)
    genW: 1024, genH: 640,      // nearest 16:10 SD-friendly — source art is 1080×900 in SDK
    x: 50,   y: 50,             // centered on board
    note: 'Source art 1080×900 px (reels_frame.json). Renders at boardW×1.25 / boardH×1.2 virtual',
  },
  reel_mask: {
    label: 'Reel Window',
    group: 'Frame',
    icon: '⬛',
    sdkW: 600, sdkH: 360,       // exact board size: 5×120 × 3×120 virtual px
    genW: 768, genH: 512,
    x: 50,   y: 50,
    note: 'Exact board area: SYMBOL_SIZE×cols=600, SYMBOL_SIZE×rows=360 virtual px',
  },
  panel_bg: {
    label: 'Control Panel',
    group: 'Frame',
    icon: '🎛️',
    sdkW: 1920, sdkH: 165,      // full virtual width × ~1 BASE_SIZE (135–165 px) tall
    genW: 1024, genH: 192,      // wide landscape strip (nearest SD: 1024×192 → use 1024×256)
    x: 50,   y: 93,
    note: 'Full canvas width, height ≈ UI_BASE_SIZE (150 virt). LayoutDesktop.svelte',
  },
  paytable_bg: {
    label: 'Paytable BG',
    group: 'Frame',
    icon: '📊',
    sdkW: 900, sdkH: 700,       // covers most of screen, semi-transparent overlay
    genW: 768, genH: 640,
    x: 50,   y: 48,
    note: 'Full-screen overlay panel. Exact size varies per game',
  },

  // ── Banners ───────────────────────────────────────────────────────────────
  win_banner: {
    label: 'Win Banner',
    group: 'Banners',
    icon: '🏆',
    sdkW: 550, sdkH: 87,        // exact source art from MM_Localisation_winsmall.json
    genW: 768, genH: 192,       // maintain ~6:1 ratio, nearest SD size
    x: 50,   y: 33,
    note: 'Source art exactly 550×87 px (winSmall sprite atlas in SDK)',
  },
  big_win_banner: {
    label: 'Big Win',
    group: 'Banners',
    icon: '💥',
    sdkW: 800, sdkH: 200,       // larger text treatment, ~800 wide virtual
    genW: 768, genH: 256,
    x: 50,   y: 30,
    note: 'Big win text rendered at SYMBOL_SIZE×3.6=432 virt font size, maxWidth=2130',
  },
  mega_win_banner: {
    label: 'Mega Win',
    group: 'Banners',
    icon: '🎆',
    sdkW: 900, sdkH: 240,       // largest overlay, full-drama treatment
    genW: 768, genH: 256,
    x: 50,   y: 28,
    note: 'Mega / jackpot win — fullscreen dramatic overlay',
  },
  fs_banner: {
    label: 'Free Spins',
    group: 'Banners',
    icon: '🌀',
    sdkW: 444, sdkH: 335,       // Frame_FSCounter.png from reels_frame atlas = 444×335 px
    genW: 512, genH: 384,
    x: 50,   y: 25,
    note: 'Frame_FSCounter.png source: 444×335 px (reels_frame.json in SDK)',
  },
  bonus_banner: {
    label: 'Bonus Banner',
    group: 'Banners',
    icon: '🎰',
    sdkW: 600, sdkH: 150,       // similar to win_banner but taller
    genW: 768, genH: 256,
    x: 50,   y: 33,
    note: 'Bonus trigger overlay — similar proportions to win_banner',
  },

  // ── HUD ───────────────────────────────────────────────────────────────────
  coin_display: {
    label: 'Balance Display',
    group: 'HUD',
    icon: '💰',
    sdkW: 300, sdkH: 80,        // label area at x=400, y≈BASE_SIZE×0.5-160 in 1920 space
    genW: 512, genH: 192,
    x: 21,   y: 87,             // x=400/1920=20.8%
    note: 'Balance label at virtual x≈400 (LayoutDesktop.svelte). Approx 300×80 virt',
  },
  bet_display: {
    label: 'Bet Display',
    group: 'HUD',
    icon: '🎯',
    sdkW: 300, sdkH: 80,        // label area at x=1400 in 1920 virtual space
    genW: 512, genH: 192,
    x: 73,   y: 87,             // x=1400/1920=72.9%
    note: 'Bet label at virtual x≈1400 (LayoutDesktop.svelte). Approx 300×80 virt',
  },
  logo: {
    label: 'Game Logo',
    group: 'HUD',
    icon: '🎮',
    sdkW: 400, sdkH: 80,        // top-edge placement, x=20 from canvas edge
    genW: 768, genH: 256,
    x: 50,   y: 6,
    note: 'Logo positioned near canvas edge (x=20 canvas coords). Approx 400×80 virt',
  },
};

// ── Helpers ─────────────────────────────────────────────────────────────────

/** All element IDs in order */
export const UI_ELEMENT_IDS = Object.keys(UI_SPECS);

/** Group list */
export const UI_GROUPS = [...new Set(Object.values(UI_SPECS).map(s => s.group))];

/** Elements array (like the old UI_ELEMENTS array in components) */
export const UI_ELEMENTS = Object.entries(UI_SPECS).map(([id, spec]) => ({
  id,
  label: spec.label,
  group: spec.group,
  icon:  spec.icon,
  desc:  spec.note,
  sdkW:  spec.sdkW,
  sdkH:  spec.sdkH,
  genW:  spec.genW,
  genH:  spec.genH,
}));

/**
 * Initial uiLayout entries derived from specs.
 * Used to seed the $state in store.svelte.js
 */
export function defaultUILayout() {
  const layout = {};
  for (const [id, spec] of Object.entries(UI_SPECS)) {
    layout[id] = {
      x:       spec.x,
      y:       spec.y,
      w:       spec.sdkW,
      h:       spec.sdkH,
      opacity: 1,
      visible: ['reel_frame', 'spin_button', 'panel_bg', 'coin_display', 'bet_display', 'logo'].includes(id),
    };
  }
  return layout;
}
