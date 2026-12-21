// Chart colours: a neon set.
//
// Seven neon hues (cyan, orange, magenta, lime, violet, aqua, blue), each the most vivid colour its hue reaches at
// the chosen lightness, ordered for the best colour-blind separation of neighbours. Validated with the data-viz
// palette checks:
//   light (on #FFFFFF): worst adjacent CVD ΔE 17.3, normal-vision ΔE 20.8, every slot >= 3:1 on the surface.
//   dark (on the glass card, #171718): the same hues at OKLCH L 0.695; worst adjacent CVD ΔE 16.5,
//     normal-vision ΔE 20.0, every slot >= 3:1.
// Single-series charts use slot 1 (cyan). Colour follows the business or category, never its rank, and slots
// are never cycled. In dark mode bars and slices carry a soft glow in their own colour.

export const SERIES = ['#0AA3B6', '#F66807', '#FF49C0', '#57A606', '#A47DFF', '#0BA88C', '#5791FF'] as const;
export const SERIES_DARK = ['#02B0C6', '#FB6A03', '#FF43BF', '#60B604', '#A782FE', '#08B798', '#659AFE'] as const;

/** "Shared / Unassigned" business: a neutral grey (deliberately not an identity colour). */
export const NEUTRAL = '#6B6B6B';
/** Folded "All other" slice. Light, so the donut's value list doubles as its table view (contrast relief). */
export const FOLD = '#C9C9C5';

export const INK = '#111111';
export const BODY = '#333333';
export const MUTED = '#6B6B6B';
export const GRID = '#EEEEEC';
export const SURFACE = '#FFFFFF';

export interface ChartColors {
  ink: string;
  body: string;
  muted: string;
  grid: string;
  surface: string;
  /** Second line in a monochrome pair (revenue next to expenses). */
  second: string;
  /** Bars in a single-series chart (slot 1), and the same bars on hover. */
  bar: string;
  barHover: string;
  /** Neon glow around bars and slices: blur radius in px and the opacity of the glow colour. */
  glow: { blur: number; alpha: number };
  /** Hatch stroke and the hatch's background. */
  hatch: string;
  hatchBg: string;
  /** The "now" marker: the one place the accent appears in a chart. */
  now: string;
  tooltipBg: string;
  tooltipInk: string;
  tooltipBorder: string;
  series: readonly string[];
  neutral: string;
  fold: string;
}

export const CHART_LIGHT: ChartColors = {
  ink: INK,
  body: BODY,
  muted: MUTED,
  grid: GRID,
  surface: SURFACE,
  second: '#8A8A86',
  bar: SERIES[0],
  barHover: '#068090',
  glow: { blur: 8, alpha: 0.4 },
  hatch: SERIES[0],
  hatchBg: '#E7F6F8',
  now: '#F5A300',
  tooltipBg: '#111111',
  tooltipInk: '#FFFFFF',
  tooltipBorder: '#111111',
  series: SERIES,
  neutral: NEUTRAL,
  fold: FOLD,
};

export const CHART_DARK: ChartColors = {
  ink: '#F2F2F0',
  body: '#D2D2CF',
  muted: '#9B9B98',
  grid: 'rgba(255,255,255,0.07)',
  surface: '#171718',
  second: '#8E8E8B',
  bar: SERIES_DARK[0],
  barHover: '#04D5EE',
  glow: { blur: 14, alpha: 0.85 },
  hatch: SERIES_DARK[0],
  hatchBg: '#15292D',
  now: '#FACC15',
  tooltipBg: '#232325',
  tooltipInk: '#F2F2F0',
  tooltipBorder: 'rgba(255,255,255,0.14)',
  series: SERIES_DARK,
  neutral: '#8A8A87',
  fold: '#4A4A4D',
};

/** Swap a light-theme identity colour (as stored on the server) for its dark-theme step. */
export function forTheme(color: string, c: ChartColors): string {
  const i = (SERIES as readonly string[]).indexOf(color);
  if (i >= 0) return c.series[i]!;
  if (color === NEUTRAL) return c.neutral;
  if (color === FOLD) return c.fold;
  return color;
}

export function departmentColor(name: string, departments: string[]): string {
  if (/^shared/i.test(name)) return NEUTRAL;
  const named = departments.filter((d) => !/^shared/i.test(d));
  const i = named.indexOf(name);
  return i >= 0 && i < SERIES.length ? SERIES[i]! : NEUTRAL;
}

/** Stable category colours: the seven largest categories over all data get slots 1-7; everything else folds. */
export function categoryColorMap(totalsByCategory: { name: string; amount: number }[]): Map<string, string> {
  const ranked = [...totalsByCategory].filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  return new Map(ranked.slice(0, SERIES.length).map((c, i) => [c.name, SERIES[i]!]));
}
