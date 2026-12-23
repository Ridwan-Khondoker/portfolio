'use client';

// All dashboard/projection charts (Chart.js). Colours come from the active look (src/lib/palette.ts): the main
// trend stays monochrome (ink and grey); every other chart uses the look's palette, single-series charts in slot 1.
// Neon adds a glow around bars and slices; Monotone is greys and a hatch only.
// Marks: thin bars (<= 24px) with 4px rounded data-ends, 2px lines, a hairline grid on one y-axis, a legend for
// 2+ series, a tooltip on every mark in a small dark card, text always in text tokens.
// Motion: a chart's entrance plays as it scrolls into view: lines draw left to right, bars grow from the baseline
// (30ms stagger). Off for reduced motion, where charts render at once.
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type Chart,
  type ChartOptions,
  type Plugin,
  type ScriptableContext,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { useReducedMotion } from 'motion/react';
import { useChartColors } from '@/lib/client/theme';
import { forTheme, NEUTRAL, type ChartColors } from '@/lib/palette';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Tooltip, Legend, Filler);
ChartJS.defaults.font.family = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
ChartJS.defaults.font.size = 12;

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export const usd = (v: number, cents = false) =>
  (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
export const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${v < 0 ? '−' : ''}$${(a / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}M`;
  if (a >= 10_000) return `${v < 0 ? '−' : ''}$${Math.round(a / 1000)}K`;
  return usd(v);
};

import { StaticCharts, useSeen } from '@/components/dashboard/motion';

export { StaticCharts };

function useAnimate(): boolean {
  const reduced = useReducedMotion();
  const still = useContext(StaticCharts);
  return !reduced && !still;
}

function theme(c: ChartColors) {
  const tooltip = {
    backgroundColor: c.tooltipBg,
    titleColor: c.tooltipInk,
    bodyColor: c.tooltipInk,
    footerColor: c.tooltipInk,
    borderColor: c.tooltipBorder,
    borderWidth: 1,
    padding: 10,
    cornerRadius: 10,
    boxPadding: 4,
    usePointStyle: true,
    titleFont: { weight: 600 as const },
  };
  const legend = {
    position: 'bottom' as const,
    labels: { usePointStyle: true, pointStyle: 'rectRounded' as const, boxWidth: 10, boxHeight: 10, padding: 14, color: c.body },
  };
  const moneyAxis = { ticks: { callback: (v: string | number) => compact(Number(v)), color: c.muted, maxRotation: 0, autoSkipPadding: 12 }, grid: { color: c.grid, lineWidth: 1 }, border: { display: false } };
  const catAxis = { ticks: { color: c.muted, autoSkip: true, maxRotation: 0 }, grid: { display: false }, border: { color: c.grid } };
  return { tooltip, legend, moneyAxis, catAxis };
}

const BAR_ANIMATION = {
  duration: 520,
  easing: 'easeOutQuart' as const,
  delay: (ctx: { type: string; mode?: string; dataIndex: number }) => (ctx.type === 'data' && ctx.mode === 'default' ? ctx.dataIndex * 30 : 0),
};

// ------------------------------------------------------------------ shared pieces

/** Lines (and their area) are revealed left to right, by clipping the dataset layer; again after a reset. */
function revealPlugin(enabled: boolean, duration = 900) {
  let start = 0;
  let finished = !enabled;
  let clipped = false;
  const plugin: Plugin<'line'> = {
    id: 'reveal',
    beforeDatasetsDraw(chart) {
      clipped = false;
      if (finished) return;
      if (!start) start = performance.now();
      const t = Math.min(1, (performance.now() - start) / duration);
      const p = 1 - Math.pow(1 - t, 3);
      const { left, top, right, bottom } = chart.chartArea;
      chart.ctx.save();
      chart.ctx.beginPath();
      chart.ctx.rect(left - 8, top - 16, (right - left + 72) * p, bottom - top + 24);
      chart.ctx.clip();
      clipped = true;
      if (t < 1)
        requestAnimationFrame(() => {
          try {
            if (chart.ctx) chart.draw();
          } catch {
            /* chart was destroyed mid-reveal */
          }
        });
      else finished = true;
    },
    afterDatasetsDraw(chart) {
      if (clipped) chart.ctx.restore();
      clipped = false;
    },
    // chart.reset() (a replay as the chart comes back into view) draws the line again from the left.
    reset() {
      start = 0;
      finished = !enabled;
    },
  };
  return { plugin, revealed: () => finished };
}

/** A vertical line at the as-of month: the one accent in a chart. */
function nowPlugin(index: number, c: ChartColors): Plugin<'line' | 'bar'> {
  return {
    id: 'now',
    afterDatasetsDraw(chart) {
      if (index < 0) return;
      const x = chart.scales.x?.getPixelForValue(index);
      if (x === undefined || Number.isNaN(x)) return;
      const { top, bottom } = chart.chartArea;
      const ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = c.now;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, top + 14);
      ctx.lineTo(x, bottom);
      ctx.stroke();
      ctx.font = `600 11px ${FONT}`;
      ctx.fillStyle = c.ink;
      ctx.textAlign = x > chart.chartArea.right - 40 ? 'right' : 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('As of', x, top - 2);
      ctx.restore();
    },
  };
}

/**
 * Places an HTML dot where the first line meets the as-of month, after every draw, once the line has been revealed.
 * The dot pings (CSS), so the latest point stays alive without redrawing the canvas.
 */
function pointPlugin(index: number, dot: RefObject<HTMLSpanElement | null>, revealed: () => boolean): Plugin<'line'> {
  return {
    id: 'livePoint',
    afterDatasetsDraw(chart) {
      const el = dot.current;
      if (!el) return;
      const p = chart.getDatasetMeta(0).data[index] as unknown as { x: number; y: number } | undefined;
      if (index < 0 || !p || Number.isNaN(p.y) || !revealed()) {
        el.style.opacity = '0';
        return;
      }
      el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      el.style.opacity = '1';
    },
  };
}

/** Series names at the end of each line, nudged apart when they would collide. */
function endLabels(c: ChartColors, revealed: () => boolean = () => true): Plugin<'line'> {
  return {
    id: 'endLabels',
    afterDatasetsDraw(chart) {
      if (!revealed()) return;
      const ctx = chart.ctx;
      const items = chart.data.datasets
        .map((ds, i) => {
          const meta = chart.getDatasetMeta(i);
          if (meta.hidden) return null;
          const pts = meta.data.filter((p) => !Number.isNaN((p as unknown as { y: number }).y));
          const last = pts[pts.length - 1] as unknown as { x: number; y: number } | undefined;
          return last ? { label: String(ds.label ?? ''), x: last.x, y: last.y } : null;
        })
        .filter((v): v is { label: string; x: number; y: number } => !!v)
        .sort((a, b) => a.y - b.y);
      for (let i = 1; i < items.length; i++) if (items[i]!.y - items[i - 1]!.y < 14) items[i]!.y = items[i - 1]!.y + 14;
      ctx.save();
      ctx.font = `600 11.5px ${FONT}`;
      ctx.fillStyle = c.ink;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      for (const it of items) ctx.fillText(it.label, it.x + 8, it.y);
      ctx.restore();
    },
  };
}

/** Value at the tip of horizontal bars, in a text token; inside the bar on a surface pill when there is no room. */
function tipLabels(c: ChartColors): Plugin<'bar'> {
  return {
    id: 'tipLabels',
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      ctx.save();
      ctx.font = `600 11.5px ${FONT}`;
      ctx.textBaseline = 'middle';
      chart.getDatasetMeta(0).data.forEach((bar, i) => {
        const v = chart.data.datasets[0]!.data[i] as number;
        if (!v) return;
        const { x, y } = bar.getProps(['x', 'y'], true) as { x: number; y: number };
        const text = compact(v);
        const w = ctx.measureText(text).width;
        const room = chart.chartArea.right + 56 - x;
        if (room > w + 10) {
          ctx.textAlign = 'left';
          ctx.fillStyle = c.ink;
          ctx.fillText(text, x + 6, y);
        } else {
          ctx.fillStyle = c.surface;
          ctx.beginPath();
          ctx.roundRect(x - w - 14, y - 9, w + 10, 18, 6);
          ctx.fill();
          ctx.textAlign = 'right';
          ctx.fillStyle = c.ink;
          ctx.fillText(text, x - 9, y);
        }
      });
      ctx.restore();
    },
  };
}

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

type Glowing = { draw: (ctx: CanvasRenderingContext2D) => void; active?: boolean; hidden?: boolean; skip?: boolean; options: { backgroundColor?: unknown } };

/** Neon glow: each bar or slice is drawn with a soft shadow in its own colour (hatched bars glow in slot 1). */
function glowPlugin(c: ChartColors): Plugin {
  return {
    id: 'neonGlow',
    beforeDatasetDraw(chart, args) {
      const els = args.meta.data as unknown as Glowing[];
      if (!c.glow.blur || !els.length || (args.meta.type !== 'bar' && args.meta.type !== 'doughnut')) return;
      const ctx = chart.ctx;
      const area = chart.chartArea;
      ctx.save();
      if (args.meta.type === 'bar') {
        ctx.beginPath();
        ctx.rect(area.left, area.top - 1, area.right - area.left, area.bottom - area.top + 2);
        ctx.clip();
      }
      // Hovered slices last, so their glow sits on top (as Chart.js orders them).
      for (const el of [...els.filter((e) => !e.active), ...els.filter((e) => e.active)]) {
        if (el.hidden || el.skip) continue;
        const bg = el.options.backgroundColor;
        ctx.save();
        ctx.shadowColor = rgba(typeof bg === 'string' && bg.startsWith('#') ? bg : c.bar, c.glow.alpha);
        ctx.shadowBlur = c.glow.blur;
        el.draw(ctx);
        ctx.restore();
      }
      ctx.restore();
      return false;
    },
  };
}

const hatchCache = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern>>();
/** Diagonal hatch (45°): the resting bars of a single-series period chart, and "Shared" in a Monotone stack. */
function hatch(ctx: CanvasRenderingContext2D, c: ChartColors): CanvasPattern | string {
  const key = `${c.hatch}|${c.hatchBg}`;
  let byKey = hatchCache.get(ctx);
  if (!byKey) hatchCache.set(ctx, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit) return hit;
  const size = 8;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const t = tile.getContext('2d');
  if (!t) return c.bar;
  t.fillStyle = c.hatchBg;
  t.fillRect(0, 0, size, size);
  t.strokeStyle = c.hatch;
  t.lineWidth = 1.5;
  t.beginPath();
  t.moveTo(-2, size + 2);
  t.lineTo(size + 2, -2);
  t.moveTo(-2, 2);
  t.lineTo(2, -2);
  t.moveTo(size - 2, size + 2);
  t.lineTo(size + 2, size - 2);
  t.stroke();
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return c.bar;
  byKey.set(key, pattern);
  return pattern;
}

/**
 * Fixed-height chart frame with a pulse placeholder, until the chart mounts: as the frame first scrolls into view, or
 * at once when movement is off. A chart further down mounts anyway when the page is next idle, out of sight and
 * finished, so a printout made from anywhere on the page has every chart. (Drawing a chart while the page is being
 * printed doesn't work: Chrome prints a canvas drawn during `beforeprint` on a white box.) Its entrance plays when it
 * comes into view, and again each time it comes back (inside a card: each time its card does). Out of view a chart
 * is always at rest. The frame keeps its height either way: nothing shifts.
 */
function ChartBox({ height = 300, label, overlay, children }: { height?: number; label: string; overlay?: ReactNode; children: ReactNode }) {
  const animate = useAnimate();
  const [box, seen] = useSeen<HTMLDivElement>();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // One idle callback per chart, so the charts below the fold mount one at a time.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (typeof requestIdleCallback === 'undefined') {
      const t = setTimeout(() => setIdle(true), 1500);
      return () => clearTimeout(t);
    }
    const id = requestIdleCallback(() => setIdle(true), { timeout: 4000 });
    return () => cancelIdleCallback(id);
  }, []);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (seen) setDrawn(true);
  }, [seen]);
  const show = mounted && (seen || drawn || !animate || idle);
  const chart = () => {
    const canvas = box.current?.querySelector('canvas');
    return canvas ? ChartJS.getChart(canvas) : undefined;
  };
  // Coming into view already drawn (mounted out of sight, or seen before): the entrance plays from the start. It
  // runs before paint and draws the start at once, so the finished chart never shows first. A chart that mounts as
  // it comes into view plays its entrance on its own.
  const wasSeen = useRef(false);
  const wasShown = useRef(false);
  useLayoutEffect(() => {
    const seenBefore = wasSeen.current;
    const shownBefore = wasShown.current;
    wasSeen.current = seen;
    wasShown.current = show;
    if (!seen || seenBefore || !shownBefore || !animate) return;
    const c = chart();
    if (!c) return;
    c.reset();
    c.draw();
    c.update();
  }, [seen, show, animate, box]);
  // Out of view a chart rests finished: one mounted out of sight skips its entrance (it plays on arrival), and one
  // scrolled away mid-entrance completes it, so a printout never catches a chart half drawn.
  useEffect(() => {
    if (!show || seen || !animate) return;
    const c = chart();
    if (!c) return;
    c.stop();
    c.update('none');
  }, [show, seen, animate, box]);
  return (
    // Grows to fill a card that a taller neighbour stretched (the height is the minimum); the canvas is taken out
    // of flow so it never props the row open when the window narrows.
    <div ref={box} role="img" aria-label={label} className="relative h-full w-full [&>canvas]:absolute! [&>canvas]:inset-0" style={{ minHeight: height }}>
      {!show && <div aria-hidden className="skeleton absolute inset-0" />}
      {show && children}
      {show && overlay}
    </div>
  );
}

// ------------------------------------------------------------------ main trend: expenses vs revenue

export function TrendChart({
  labels,
  expenses,
  revenue,
  firstProjected,
  nowIndex = -1,
  height = 300,
}: {
  labels: string[];
  expenses: number[];
  revenue: number[];
  firstProjected: number;
  nowIndex?: number;
  height?: number;
}) {
  const c = useChartColors();
  const animate = useAnimate();
  const t = theme(c);
  const dot = useRef<HTMLSpanElement>(null);
  const plugins = useMemo(() => {
    const reveal = revealPlugin(animate);
    return [reveal.plugin, nowPlugin(nowIndex, c) as Plugin<'line'>, endLabels(c, reveal.revealed), pointPlugin(nowIndex, dot, reveal.revealed)];
  }, [animate, nowIndex, c]);
  const options: ChartOptions<'line'> = {
    maintainAspectRatio: false,
    animation: false,
    layout: { padding: { right: 64, top: 16 } },
    interaction: { mode: 'index', intersect: false },
    scales: { y: { ...t.moneyAxis, beginAtZero: true }, x: t.catAxis },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...t.tooltip,
        callbacks: {
          label: (ctx) => ` ${ctx.dataset.label}: ${usd(ctx.parsed.y ?? 0, true)}${ctx.datasetIndex === 1 && ctx.dataIndex >= firstProjected ? ' (projected)' : ''}`,
        },
      },
    },
    elements: {
      line: { borderWidth: 2, tension: 0.32, borderCapStyle: 'round', borderJoinStyle: 'round' },
      point: { radius: 0, hoverRadius: 5, hitRadius: 12, borderWidth: 2, borderColor: c.surface },
    },
  };
  return (
    <ChartBox
      height={height}
      label={`Monthly expenses and revenue, ${labels[0]} to ${labels[labels.length - 1]}`}
      overlay={
        // The as-of point of the expenses line: an accent dot with a live ping (it sits over the as-of line).
        <span ref={dot} aria-hidden className="pointer-events-none absolute top-0 left-0 opacity-0 transition-opacity duration-300">
          <span className="ping ping-slow absolute -top-[5px] -left-[5px] block h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-paper-solid" />
        </span>
      }
    >
      <Line
        aria-hidden
        key={`${labels.join()}|${c.ink}`}
        plugins={plugins}
        options={options}
        data={{
          labels,
          datasets: [
            {
              label: 'Expenses',
              data: expenses,
              borderColor: c.ink,
              backgroundColor: withAlpha(c.ink, 0.07),
              pointBackgroundColor: c.ink,
              fill: 'origin',
            },
            {
              label: 'Revenue',
              data: revenue,
              borderColor: c.second,
              backgroundColor: c.second,
              pointBackgroundColor: c.second,
              segment: { borderDash: (ctx) => (ctx.p1DataIndex >= firstProjected ? [6, 4] : undefined) },
            },
          ],
        }}
      />
    </ChartBox>
  );
}

function withAlpha(hex: string, a: number): string {
  if (!hex.startsWith('#') || hex.length !== 7) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ------------------------------------------------------------------ bars by period (net profit by month)

export function PeriodBars({
  labels,
  values,
  currentIndex,
  label,
  valueLabel,
  details,
  height = 240,
}: {
  labels: string[];
  values: number[];
  currentIndex: number;
  label: string;
  valueLabel: string;
  details?: string[][];
  height?: number;
}) {
  const c = useChartColors();
  const animate = useAnimate();
  const t = theme(c);
  const plugins = useMemo(() => [glowPlugin(c)], [c]);
  return (
    <ChartBox height={height} label={label}>
      <Bar
        aria-hidden
        key={c.ink}
        plugins={plugins}
        options={{
          maintainAspectRatio: false,
          animation: animate ? BAR_ANIMATION : false,
          interaction: { mode: 'index', intersect: false },
          scales: { x: t.catAxis, y: { ...t.moneyAxis } },
          plugins: {
            legend: { display: false },
            tooltip: {
              ...t.tooltip,
              callbacks: {
                label: (ctx) => ` ${valueLabel}: ${usd(ctx.parsed.y ?? 0, true)}`,
                afterLabel: (ctx) => (details?.[ctx.dataIndex] ?? []).map((l) => ` ${l}`),
              },
            },
          },
        }}
        data={{
          labels,
          datasets: [
            {
              label: valueLabel,
              data: values,
              backgroundColor: (ctx: ScriptableContext<'bar'>) => (ctx.dataIndex === currentIndex ? c.bar : hatch(ctx.chart.ctx, c)),
              hoverBackgroundColor: c.barHover,
              borderRadius: 4,
              borderSkipped: 'start',
              maxBarThickness: 24,
            },
          ],
        }}
      />
    </ChartBox>
  );
}

// ------------------------------------------------------------------ categories

export function CategoryDonut({ slices }: { slices: { name: string; amount: number; color: string }[] }) {
  const c = useChartColors();
  const animate = useAnimate();
  const t = theme(c);
  const total = slices.reduce((a, s) => a + s.amount, 0);
  const colors = slices.map((s) => forTheme(s.color, c));
  const plugins = useMemo(() => [glowPlugin(c)], [c]);
  return (
    <div className="@container">
    <div className="grid gap-4 @[520px]:grid-cols-[200px_minmax(0,1fr)] @[520px]:items-center @[520px]:gap-7">
      <div className="mx-auto w-full max-w-[200px]">
        <ChartBox height={180} label="Expense breakdown by category">
          <Doughnut
            aria-hidden
            plugins={plugins}
            options={{
              maintainAspectRatio: false,
              cutout: '66%',
              animation: animate ? { duration: 700, easing: 'easeOutQuart', animateRotate: true } : false,
              plugins: {
                legend: { display: false },
                tooltip: { ...t.tooltip, callbacks: { label: (ctx) => ` ${ctx.label}: ${usd(ctx.parsed, true)} (${total ? ((ctx.parsed / total) * 100).toFixed(1) : 0}%)` } },
              },
            }}
            data={{ labels: slices.map((s) => s.name), datasets: [{ data: slices.map((s) => s.amount), backgroundColor: colors, borderColor: c.surface, borderWidth: 2, hoverOffset: 4 }] }}
          />
        </ChartBox>
      </div>
      <table className="w-full text-[12.5px]">
        <caption className="sr-only">Category totals</caption>
        <tbody data-stagger>
          {slices.map((s, i) => (
            <tr key={s.name} className="border-b border-line-soft last:border-0">
              <td className="py-1 pr-3">
                <span className="inline-flex items-start gap-2">
                  <span aria-hidden className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: colors[i] }} />
                  {s.name}
                </span>
              </td>
              <td className="tabular py-1 pr-3 text-right whitespace-nowrap text-ink">{usd(s.amount)}</td>
              <td className="tabular w-10 py-1 text-right whitespace-nowrap text-muted">{total ? `${((s.amount / total) * 100).toFixed(0)}%` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </div>
  );
}

// ------------------------------------------------------------------ horizontal bars (single series, slot 1)

/** Long category names are shortened on the axis; the tooltip keeps the full name. */
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function HBarChart({ labels, values, label, height }: { labels: string[]; values: number[]; label: string; height?: number }) {
  const c = useChartColors();
  const animate = useAnimate();
  const t = theme(c);
  const plugins = useMemo(() => [tipLabels(c), glowPlugin(c)], [c]);
  const h = height ?? Math.max(160, labels.length * 32 + 30);
  return (
    <ChartBox height={h} label={label}>
      <Bar
        aria-hidden
        key={c.ink}
        plugins={plugins}
        options={{
          indexAxis: 'y',
          maintainAspectRatio: false,
          animation: animate ? BAR_ANIMATION : false,
          layout: { padding: { right: 56 } },
          scales: { x: { ...t.moneyAxis, beginAtZero: true }, y: { ...t.catAxis, ticks: { color: c.body, autoSkip: false, callback: (_v, i) => clip(labels[i] ?? '', 22) } } },
          plugins: { legend: { display: false }, tooltip: { ...t.tooltip, callbacks: { label: (ctx) => ` ${usd(ctx.parsed.x ?? 0, true)}` } } },
        }}
        data={{ labels, datasets: [{ label, data: values, backgroundColor: c.bar, hoverBackgroundColor: c.barHover, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 20 }] }}
      />
    </ChartBox>
  );
}

// ------------------------------------------------------------------ stacked by business

export function StackedChart({ labels, series, label }: { labels: string[]; series: { name: string; color: string; values: number[] }[]; label: string }) {
  const c = useChartColors();
  const animate = useAnimate();
  const t = theme(c);
  const topIdx = labels.map((_, i) => {
    let top = -1;
    series.forEach((s, j) => {
      if ((s.values[i] ?? 0) > 0) top = j;
    });
    return top;
  });
  const plugins = useMemo(() => [glowPlugin(c)], [c]);
  return (
    <ChartBox label={label} height={300}>
      <Bar
        aria-hidden
        key={c.ink}
        plugins={plugins}
        options={{
          maintainAspectRatio: false,
          animation: animate ? BAR_ANIMATION : false,
          interaction: { mode: 'index', intersect: false },
          scales: { x: { ...t.catAxis, stacked: true }, y: { ...t.moneyAxis, stacked: true, beginAtZero: true } },
          plugins: {
            legend: t.legend,
            tooltip: {
              ...t.tooltip,
              filter: (item) => (item.parsed.y ?? 0) !== 0,
              callbacks: {
                label: (ctx) => ` ${ctx.dataset.label}: ${usd(ctx.parsed.y ?? 0, true)}`,
                footer: (items) => `Total: ${usd(items.reduce((a, i) => a + (i.parsed.y ?? 0), 0), true)}`,
              },
            },
          },
        }}
        data={{
          labels,
          datasets: series.map((s, j) => ({
            label: s.name,
            data: s.values,
            backgroundColor: s.color === NEUTRAL && c.neutralHatch ? (ctx: ScriptableContext<'bar'>) => hatch(ctx.chart.ctx, c) : forTheme(s.color, c),
            borderColor: c.surface,
            borderWidth: { top: 2, bottom: 0, left: 0, right: 0 },
            borderSkipped: 'start' as const,
            borderRadius: (ctx: { dataIndex: number }) => (topIdx[ctx.dataIndex] === j ? { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 } : 0),
            maxBarThickness: 24,
          })),
        }}
      />
    </ChartBox>
  );
}

// ------------------------------------------------------------------ clustered columns (actual vs budget)

export function ClusteredChart({ labels, series, label }: { labels: (string | string[])[]; series: { name: string; color: string; values: number[] }[]; label: string }) {
  const c = useChartColors();
  const animate = useAnimate();
  const t = theme(c);
  const plugins = useMemo(() => [glowPlugin(c)], [c]);
  return (
    <ChartBox label={label} height={260}>
      <Bar
        aria-hidden
        key={c.ink}
        plugins={plugins}
        options={{
          maintainAspectRatio: false,
          animation: animate ? BAR_ANIMATION : false,
          interaction: { mode: 'index', intersect: false },
          scales: { x: { ...t.catAxis, ticks: { ...t.catAxis.ticks, autoSkip: false } }, y: { ...t.moneyAxis, beginAtZero: true } },
          plugins: { legend: t.legend, tooltip: { ...t.tooltip, callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${usd(ctx.parsed.y ?? 0, true)}` } } },
        }}
        data={{
          labels,
          datasets: series.map((s) => ({
            label: s.name,
            data: s.values,
            backgroundColor: forTheme(s.color, c),
            borderRadius: 4,
            borderSkipped: 'start' as const,
            maxBarThickness: 24,
            categoryPercentage: 0.6,
            barPercentage: 0.9,
          })),
        }}
      />
    </ChartBox>
  );
}

// ------------------------------------------------------------------ projections

export function ProjectionChart({ labels, series, reference }: { labels: string[]; series: { name: string; color: string; values: number[] }[]; reference: { name: string; values: number[] } }) {
  const c = useChartColors();
  const animate = useAnimate();
  const t = theme(c);
  const plugins = useMemo(() => [revealPlugin(animate).plugin], [animate]);
  return (
    <ChartBox label="Projected monthly operating expenses by scenario" height={320}>
      <Line
        aria-hidden
        key={c.ink}
        plugins={plugins}
        options={{
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: 'index', intersect: false },
          scales: { y: { ...t.moneyAxis }, x: t.catAxis },
          plugins: { legend: t.legend, tooltip: { ...t.tooltip, callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${usd(ctx.parsed.y ?? 0, true)}` } } },
          elements: { line: { borderWidth: 2, tension: 0 }, point: { radius: 0, hoverRadius: 5, hitRadius: 10, borderWidth: 2, borderColor: c.surface } },
        }}
        data={{
          labels,
          datasets: [
            ...series.map((s) => {
              const col = forTheme(s.color, c);
              return { label: s.name, data: s.values, borderColor: col, backgroundColor: col, pointBackgroundColor: col };
            }),
            { label: reference.name, data: reference.values, borderColor: c.muted, backgroundColor: c.muted, borderDash: [6, 4], borderWidth: 1.5, pointBackgroundColor: c.muted },
          ],
        }}
      />
    </ChartBox>
  );
}

export type { Chart };
