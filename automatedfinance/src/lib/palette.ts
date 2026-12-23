// Chart colours for the two looks.
//
// Neon (the default, black): seven neon hues (cyan, orange, magenta, lime, violet, aqua, blue), each the most vivid
// colour its hue reaches at OKLCH L 0.695, ordered for the best colour-blind separation of neighbours. Validated
// with the data-viz palette checks on the glass card (#171718): worst adjacent CVD ΔE 16.5, normal-vision ΔE 20.0,
// every slot >= 3:1. Bars and slices carry a soft glow in their own colour.
//
// Monotone (white): no colour at all. The seven slots are neutral greys whose lightness alternates dark / light, so
// neighbours in a stack or a donut sit 18-47 OKLab points apart; "Shared" is a diagonal hatch rather than an eighth
// grey. Text and values never rely on the fill: every multi-series chart has a legend and tooltips, and the donut's
// value list doubles as its table view.
//
// SERIES (the light neon set) is the identity key the server hands to the charts; forTheme() swaps it for the
// look's step. Single-series charts use slot 1. Colour follows the business or category, never its rank, and slots
// are never cycled.

export const SERIES = ['#0AA3B6', '#F66807', '#FF49C0', '#57A606', '#A47DFF', '#0BA88C', '#5791FF'] as const;
export const SERIES_DARK = ['#02B0C6', '#FB6A03', '#FF43BF', '#60B604', '#A782FE', '#08B798', '#659AFE'] as const;

/** "Shared / Unassigned" business: a neutral grey (deliberately not an identity colour). */
export const NEUTRAL = '#6B6B6B';
/** Folded "All other" slice. Light, so the donut's value list doubles as its table view (contrast relief). */
export const FOLD = '#C9C9C5';

export const INK = '#111111';
export const BODY = '#333333';
export const MUTED = '#6B6B6B';
export const GRID = '#EEEEEE';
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
  /** Neon glow around bars and slices: blur radius in px and the opacity of the glow colour (blur 0 is off). */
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
  /** Draw "Shared / Unassigned" as the hatch instead of the neutral fill (Monotone, where a grey would read as a slot). */
  neutralHatch?: boolean;
  fold: string;
}

/** Monotone: white, black and neutral greys only. */
export const CHART_MONO: ChartColors = {
  ink: INK,
  body: BODY,
  muted: MUTED,
  grid: GRID,
  surface: SURFACE,
  second: '#8C8C8C',
  bar: '#1B1B1B',
  barHover: '#555555',
  glow: { blur: 0, alpha: 0 },
  hatch: '#9A9A9A',
  hatchBg: '#F2F2F2',
  now: INK,
  tooltipBg: '#111111',
  tooltipInk: '#FFFFFF',
  tooltipBorder: '#111111',
  // OKLab L 0.22, 0.68, 0.45, 0.80, 0.33, 0.74, 0.56.
  series: ['#1B1B1B', '#989898', '#555555', '#BEBEBE', '#353535', '#ABABAB', '#747474'],
  neutral: '#D7D7D7',
  neutralHatch: true,
  fold: '#E4E4E4',
};

/** Neon: the default look, on black. */
export const CHART_NEON: ChartColors = {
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
  now: '#7FE6F4', // a light step of the neon cyan, so it stands apart from cyan bars and lines
  tooltipBg: '#232325',
  tooltipInk: '#F2F2F0',
  tooltipBorder: 'rgba(255,255,255,0.14)',
  series: SERIES_DARK,
  neutral: '#8A8A87',
  fold: '#4A4A4D',
};

/** Swap an identity colour (as the server hands it over) for the current look's step. */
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
