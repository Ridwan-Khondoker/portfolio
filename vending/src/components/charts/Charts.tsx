'use client';

// Vending charts. Chart.js with the validated HTD palette (src/lib/palette.ts): one y-axis per chart, thin bars
// (≤ 24px, 4px rounded data-end, square at the baseline), 2px surface gaps between stacked segments, hairline grid,
// a legend for 2+ series, tooltips on every mark, text in ink tokens. Colour follows the machine, never its rank.
import { ArcElement, BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip, type Plugin } from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { BODY, GRID, INK, MUTED, SERIES, SURFACE } from '@/lib/palette';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);
ChartJS.defaults.font.family = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
ChartJS.defaults.font.size = 12;
ChartJS.defaults.color = BODY;
if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) ChartJS.defaults.animation = false;

export type Kind = 'money' | 'count';

const usd = (v: number, cents = false) =>
  (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 10_000) return `${v < 0 ? '−' : ''}$${(a / 1000).toFixed(a >= 100_000 ? 0 : 1)}K`;
  return usd(v);
};
const fmt = (kind: Kind, v: number, exact = false) => (kind === 'money' ? (exact ? usd(v, true) : compact(v)) : Math.round(v).toLocaleString('en-US'));

const tooltip = { backgroundColor: INK, titleColor: '#fff', bodyColor: '#fff', padding: 10, cornerRadius: 8, boxPadding: 4, usePointStyle: true };
const legend = { position: 'bottom' as const, labels: { usePointStyle: true, pointStyle: 'rectRounded' as const, boxWidth: 10, boxHeight: 10, padding: 14, color: BODY } };
const valueAxis = (kind: Kind) => ({ ticks: { callback: (v: string | number) => fmt(kind, Number(v)), color: MUTED, precision: 0 }, grid: { color: GRID, lineWidth: 1 }, border: { display: false } });
const catAxis = { ticks: { color: MUTED, autoSkip: true, maxRotation: 0 }, grid: { display: false }, border: { color: GRID } };

function ChartBox({ height = 280, label, children }: { height?: number; label: string; children: React.ReactNode }) {
  return (
    <div role="img" aria-label={label} className="relative w-full" style={{ height }}>
      {children}
    </div>
  );
}

/** Value at the tip of horizontal bars, in ink (never the series colour). */
const tipLabels = (kind: Kind): Plugin<'bar'> => ({
  id: 'tipLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.font = '600 11.5px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textBaseline = 'middle';
    chart.getDatasetMeta(0).data.forEach((bar, i) => {
      const v = chart.data.datasets[0]!.data[i] as number;
      if (!v) return;
      const { x, y } = bar.getProps(['x', 'y'], true) as { x: number; y: number };
      const text = fmt(kind, v);
      const w = ctx.measureText(text).width;
      const room = chart.chartArea.right - x;
      ctx.textAlign = room > w + 10 ? 'left' : 'right';
      ctx.fillStyle = room > w + 10 ? INK : '#fff';
      ctx.fillText(text, room > w + 10 ? x + 6 : x - 6, y);
    });
    ctx.restore();
  },
});

/** One series of vertical bars (days, hours, weekdays). `extra` adds a line per bar to the tooltip. */
export function Columns({ labels, values, kind, label, color = SERIES[0], extra, height }: { labels: string[]; values: number[]; kind: Kind; label: string; color?: string; extra?: string[]; height?: number }) {
  return (
    <ChartBox height={height} label={label}>
      <Bar
        options={{
          maintainAspectRatio: false,
          scales: { y: { ...valueAxis(kind), beginAtZero: true }, x: catAxis },
          plugins: {
            legend: { display: false },
            tooltip: { ...tooltip, callbacks: { label: (c) => ` ${fmt(kind, c.parsed.y ?? 0, true)}`, afterLabel: (c) => (extra?.[c.dataIndex] ? ` ${extra[c.dataIndex]}` : '') } },
          },
        }}
        data={{ labels, datasets: [{ label, data: values, backgroundColor: color, hoverBackgroundColor: INK, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 24 }] }}
      />
    </ChartBox>
  );
}

/** Daily totals stacked by machine. */
export function Stacked({ labels, series, kind, label, height }: { labels: string[]; series: { name: string; color: string; values: number[] }[]; kind: Kind; label: string; height?: number }) {
  return (
    <ChartBox height={height} label={label}>
      <Bar
        options={{
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: { y: { ...valueAxis(kind), beginAtZero: true, stacked: true }, x: { ...catAxis, stacked: true } },
          plugins: {
            legend,
            tooltip: {
              ...tooltip,
              filter: (c) => (c.parsed.y ?? 0) !== 0,
              callbacks: {
                label: (c) => ` ${c.dataset.label}: ${fmt(kind, c.parsed.y ?? 0, true)}`,
                footer: (items) => `Total: ${fmt(kind, items.reduce((a, i) => a + (i.parsed.y ?? 0), 0), true)}`,
              },
            },
          },
        }}
        data={{
          labels,
          datasets: series.map((s) => ({ label: s.name, data: s.values, backgroundColor: s.color, borderColor: SURFACE, borderWidth: { top: 2 }, borderSkipped: 'start' as const, maxBarThickness: 24 })),
        }}
      />
    </ChartBox>
  );
}

/** Ranked horizontal bars (top products, machines) with the value at each tip. */
export function Ranked({ labels, values, kind, label, color = SERIES[0], colors, height }: { labels: string[]; values: number[]; kind: Kind; label: string; color?: string; colors?: string[]; height?: number }) {
  const h = height ?? Math.max(140, labels.length * 32 + 30);
  return (
    <ChartBox height={h} label={label}>
      <Bar
        plugins={[tipLabels(kind)]}
        options={{
          indexAxis: 'y',
          maintainAspectRatio: false,
          layout: { padding: { right: 64 } },
          scales: {
            x: { ...valueAxis(kind), beginAtZero: true },
            y: { ...catAxis, ticks: { color: BODY, autoSkip: false, callback: (_v: string | number, i: number) => trim(labels[i] ?? '', 34) } },
          },
          plugins: { legend: { display: false }, tooltip: { ...tooltip, callbacks: { title: (items) => labels[items[0]!.dataIndex] ?? '', label: (c) => ` ${fmt(kind, c.parsed.x ?? 0, true)}` } } },
        }}
        data={{ labels, datasets: [{ label, data: values, backgroundColor: colors ?? color, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 20 }] }}
      />
    </ChartBox>
  );
}

/** Share by machine: donut plus its own table (the table is the accessible view and the legend). */
export function Share({ slices, kind = 'money', label }: { slices: { name: string; value: number; color: string }[]; kind?: Kind; label: string }) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
      <div className="mx-auto w-full max-w-[180px]">
        <ChartBox height={180} label={label}>
          <Doughnut
            options={{
              maintainAspectRatio: false,
              cutout: '64%',
              plugins: { legend: { display: false }, tooltip: { ...tooltip, callbacks: { label: (c) => ` ${c.label}: ${fmt(kind, c.parsed, true)} (${total ? ((c.parsed / total) * 100).toFixed(1) : 0}%)` } } },
            }}
            data={{ labels: slices.map((s) => s.name), datasets: [{ data: slices.map((s) => s.value), backgroundColor: slices.map((s) => s.color), borderColor: SURFACE, borderWidth: 2, hoverOffset: 4 }] }}
          />
        </ChartBox>
      </div>
      <table className="w-full text-[12.5px]">
        <caption className="sr-only">{label}</caption>
        <tbody>
          {slices.map((s) => (
            <tr key={s.name} className="border-b border-line-soft last:border-0">
              <td className="py-1.5 pr-3">
                <span className="inline-flex items-start gap-2">
                  <span aria-hidden className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
                  {s.name}
                </span>
              </td>
              <td className="tabular py-1.5 pr-3 text-right whitespace-nowrap text-ink">{fmt(kind, s.value, true)}</td>
              <td className="tabular w-10 py-1.5 text-right whitespace-nowrap text-muted">{total ? `${((s.value / total) * 100).toFixed(0)}%` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function trim(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
