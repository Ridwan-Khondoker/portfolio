// Chart colours.
//
// Charts that only need one series are monochrome (ink, greys and a diagonal hatch), per the dashboard brief.
// Charts that must tell several series apart (categories, businesses, actual vs budget, scenarios) keep the
// categorical palette below, built from Happy To Deliver's hues and validated with the data-viz palette checks:
//   light (on #FFFFFF): slots 1-5 amber, blue, green, purple, orange; 6-7 a deeper green and a lighter blue.
//     worst adjacent CVD ΔE 8.0, normal-vision ΔE 22.7, every slot >= 3:1 on the surface.
//   dark (on the glass card, #171718): the same hues stepped for the dark band (OKLCH L 0.48-0.70).
//     worst adjacent CVD ΔE 10.1, normal-vision ΔE 22.4, every slot >= 3:1.
// Colour follows the business or category, never its rank, and slots are never cycled.

export const SERIES = ['#D97706', '#2563EB', '#0AA17A', '#7C3AED', '#EA580C', '#047554', '#3899E2'] as const;
export const SERIES_DARK = ['#CC8408', '#4B8BF5', '#13AD82', '#A07FF6', '#F06C25', '#05795A', '#4FA2E2'] as const;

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
  /** Bars in a single-series chart, before hover. */
  bar: string;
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
  bar: '#8A8A86',
  hatch: '#9A9A96',
  hatchBg: '#F3F3F1',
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
  bar: '#7C7C79',
  hatch: '#6E6E6B',
  hatchBg: '#202022',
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
