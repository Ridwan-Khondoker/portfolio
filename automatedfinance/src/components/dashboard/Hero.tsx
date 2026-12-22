'use client';

import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { fmtPct, fmtUsd } from '@/lib/format';
import { Greeting } from './Greeting';
import { useCountUp, useHydrated, useMotionOK, useTwoWayInView } from './motion';

export type HeroProfit = {
  /** Net profit for the range (revenue − expenses, business filter only), the headline figure. */
  value: number;
  margin: number | null;
  revenue: number;
  expenses: number;
  /** Projected revenue inside the range (months after the as-of month). */
  projectedRevenue: number;
  /** "Jul 2025 – Dec 2026", with the business when one is selected. */
  scope: string;
  /** Net profit of each month in the range, oldest first. */
  monthly: number[];
  /** Short month labels ("Jul 25"). */
  labels: string[];
  /** Index of the as-of month in the range, or −1 when the range does not include it. */
  asOfIndex: number;
  /** First month index with projected figures, or −1. */
  firstProjected: number;
};

const W = 600;
const H = 160;
const r2 = (v: number) => Math.round(v * 100) / 100; // identical server and client markup

/** Monotone cubic (Fritsch–Carlson) through the points: smooth, and never overshoots the data. Returns segments. */
function monotone(pts: [number, number][]): string[] {
  const n = pts.length;
  if (n < 2) return [];
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1]![0] - pts[i]![0];
    m[i] = (pts[i + 1]![1] - pts[i]![1]) / (dx[i] || 1);
  }
  const t: number[] = [m[0]!];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1]! * m[i]! <= 0 ? 0 : (m[i - 1]! + m[i]!) / 2;
  t[n - 1] = m[n - 2]!;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i]! / m[i]!;
    const b = t[i + 1]! / m[i]!;
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i]!;
      t[i + 1] = k * b * m[i]!;
    }
  }
  return pts.slice(0, -1).map(([x0, y0], i) => {
    const [x1, y1] = pts[i + 1]!;
    const h = dx[i]! / 3;
    return `C${r2(x0 + h)},${r2(y0 + t[i]! * h)} ${r2(x1 - h)},${r2(y1 - t[i + 1]! * h)} ${r2(x1)},${r2(y1)}`;
  });
}

/**
 * Net profit as a running total across the range, ending at the headline figure. Drawn left to right each time
 * the hero comes into view; months after the as-of month are dashed (projected); the as-of point pings.
 */
function ProfitLine({ p, shown, play }: { p: HeroProfit; shown: boolean; play: boolean }) {
  const clip = useId();
  const cum: number[] = [];
  p.monthly.reduce((a, v, i) => (cum[i] = a + v), 0);
  const n = cum.length;
  if (n < 2) return null;
  const lo = Math.min(0, ...cum);
  const hi = Math.max(0, ...cum);
  const span = hi - lo || 1;
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => H - 6 - ((v - lo) / span) * (H - 18);
  const pts = cum.map((v, i) => [x(i), y(v)] as [number, number]);
  const segs = monotone(pts);
  const start = `M${r2(pts[0]![0])},${r2(pts[0]![1])}`;
  const split = p.firstProjected > 0 ? p.firstProjected : p.firstProjected === 0 ? 0 : n; // first dashed point
  const solid = split > 0 ? start + segs.slice(0, split - 1).join('') : '';
  const dashed = split < n ? `M${r2(pts[Math.max(0, split - 1)]![0])},${r2(pts[Math.max(0, split - 1)]![1])}` + segs.slice(Math.max(0, split - 1)).join('') : '';
  const zero = r2(y(0));
  const area = `${start}${segs.join('')}L${W},${zero}L0,${zero}Z`;
  const dot = p.asOfIndex >= 0 ? p.asOfIndex : p.firstProjected === 0 ? -1 : n - 1;
  const reveal = 1.3;
  const line = { fill: 'none', stroke: 'var(--color-neon)', strokeWidth: 2.25, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, vectorEffect: 'non-scaling-stroke' as const };
  return (
    <div className="relative h-[112px] sm:h-[140px] lg:h-[150px]">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full overflow-visible"
        role="img"
        aria-label={`Net profit as a running total by month, ${p.labels[0]} to ${p.labels[n - 1]}, ending at ${fmtUsd(p.value)}${
          split < n ? `; months after the as-of month are projected` : ''
        }.`}
      >
        <defs>
          <clipPath id={clip}>
            <motion.rect
              x={-8}
              y={-24}
              width={W + 16}
              height={H + 48}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: shown ? 1 : 0 }}
              style={{ transformBox: 'fill-box', transformOrigin: '0 0' }}
              transition={play ? { duration: reveal, delay: 0.35, ease: [0.2, 0.8, 0.2, 1] } : { duration: 0 }}
            />
          </clipPath>
        </defs>
        {lo < 0 && <line x1={0} x2={W} y1={zero} y2={zero} stroke="var(--color-line-strong)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
        <g clipPath={`url(#${clip})`}>
          <path d={area} fill="var(--color-neon)" fillOpacity={0.09} />
          {/* Neon: a soft glow under the line that slowly breathes. */}
          <g aria-hidden className="hidden dark:inline">
            <path d={start + segs.join('')} {...line} strokeWidth={7} className="breathe [filter:blur(6px)]" />
          </g>
          {solid && <path d={solid} {...line} />}
          {dashed && <path d={dashed} {...line} strokeDasharray="6 5" strokeOpacity={0.8} />}
        </g>
      </svg>
      {dot >= 0 && (
        <span aria-hidden className="pointer-events-none absolute" style={{ left: `${(x(dot) / W) * 100}%`, top: `${(pts[dot]![1] / H) * 100}%` }}>
          <motion.span
            className={`relative -mt-[5px] -ml-[5px] block h-2.5 w-2.5 rounded-full ring-2 ring-paper-solid ${p.asOfIndex >= 0 ? 'ping ping-slow bg-amber' : 'bg-ink'}`}
            initial={{ opacity: 0, scale: 0 }}
            animate={shown ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0 }}
            transition={play ? { duration: 0.35, delay: 0.35 + reveal * Math.min(1, (dot / (n - 1)) * 0.75 + 0.1), ease: [0.34, 1.56, 0.64, 1] } : { duration: 0 }}
          />
        </span>
      )}
    </div>
  );
}

/**
 * A Neon glow: a solid circle, blurred. The blur is an SVG filter, baked in when the glow is first drawn, so the
 * drift and the scroll only move a finished layer (a CSS blur this size is redrawn on every frame).
 */
function Glow({ className }: { className: string }) {
  const blur = useId();
  return (
    <svg aria-hidden viewBox="0 0 100 100" className={`hero-drift absolute overflow-visible ${className}`}>
      <defs>
        <filter id={blur} x="-1" y="-1" width="3" height="3">
          <feGaussianBlur stdDeviation="24" />
        </filter>
      </defs>
      <circle cx="50" cy="50" r="50" filter={`url(#${blur})`} />
    </svg>
  );
}

/**
 * On a full page load the server's figure is painted before the page wakes up. Count it in only while it is still
 * fading in (within 300ms of the first paint); on a slow start it stays as it is rather than flash back to 0.
 */
function stillFadingIn(): boolean {
  const paint = performance.getEntriesByName('first-contentful-paint')[0];
  return !paint || performance.now() - paint.startTime < 300;
}

/** The headline figure, counting up. The final figure holds the width, so the margin pill beside it never moves. */
function HeroFigure({ value, active }: { value: number; active: boolean }) {
  const hydrated = useHydrated();
  // Mounted by the browser (a client-side visit): nothing was painted yet, so it always counts in.
  const [countIn] = useState(() => hydrated || typeof performance === 'undefined' || stillFadingIn());
  const shown = useCountUp(value, active, countIn);
  return (
    <span className="relative inline-block">
      <span aria-hidden className="invisible print:visible">
        {fmtUsd(value)}
      </span>
      <span aria-hidden className="absolute inset-0 whitespace-nowrap print:hidden">
        {fmtUsd(shown === value ? value : Math.round(shown))}
      </span>
      <span className="sr-only">{fmtUsd(value)}</span>
    </span>
  );
}

/**
 * The top of the dashboard: the greeting and the month in a sentence on the left; on the right, net profit for the
 * selected range with how it built up month by month. It moves with the scroll, both ways: the words drift up
 * and fade as the page scrolls on, the chart trails behind, the Neon glow and dot grid slide at their own depths.
 * Its entrance plays on load and again each time it comes back into view. Reduced motion: all of it still.
 */
export function DashboardHero({
  firstName,
  serverHour,
  summary,
  chips,
  profit,
}: {
  firstName: string | null;
  serverHour: number;
  summary: string | null;
  chips: ReactNode;
  profit: HeroProfit | null;
}) {
  const ok = useMotionOK();
  const self = useRef<HTMLElement>(null);
  const dots = useId();
  const { inView } = useTwoWayInView(self, { initial: true });
  const play = ok && inView;

  // Scroll progress through the hero: 0 at the top of the page, 1 once its bottom reaches the top of the screen.
  const [end, setEnd] = useState(600);
  useLayoutEffect(() => {
    const el = self.current;
    if (!el) return;
    const measure = () => setEnd(Math.max(1, el.offsetTop + el.offsetHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { scrollY } = useScroll();
  const progress = useTransform(scrollY, (v) => (ok ? Math.min(1, Math.max(0, v / end)) : 0));
  const textY = useTransform(progress, [0, 1], [0, -64]);
  const textOpacity = useTransform(progress, [0, 0.8], [1, 0]);
  const chartY = useTransform(progress, [0, 1], [0, 26]);
  const chartScale = useTransform(progress, [0, 1], [1, 0.96]);
  const glowY = useTransform(progress, [0, 1], [0, 140]);
  const gridY = useTransform(progress, [0, 1], [0, 48]);
  const d = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

  return (
    <section
      ref={self}
      data-hero
      data-shown={inView || undefined}
      aria-labelledby="hero-title"
      className="relative mb-5 overflow-hidden rounded-[28px] border border-hairline bg-paper shadow-[var(--shadow-card)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
    >
      {/* Depth: a faint dot grid, and in Neon two slow-drifting glows (blurred solid shapes). */}
      <motion.svg aria-hidden style={{ y: gridY }} className="hero-fx pointer-events-none absolute inset-x-0 -top-12 h-[calc(100%+6rem)] w-full text-line">
        <defs>
          <pattern id={dots} width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.1" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${dots})`} />
      </motion.svg>
      <motion.div aria-hidden style={{ y: glowY }} className="hero-fx pointer-events-none absolute inset-0 hidden dark:block">
        <Glow className="-top-28 -right-16 h-[360px] w-[360px] fill-neon/25" />
        <Glow className="hero-drift-alt -bottom-40 left-[22%] h-[320px] w-[320px] fill-heat/20" />
      </motion.div>

      <div className="relative grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-12 lg:p-10">
        {/* On desktop the chips sit level with the figure's label and the greeting level with the chart's foot. */}
        <motion.div style={{ y: textY, opacity: textOpacity }} className="flex min-w-0 flex-col justify-between gap-6 sm:gap-8">
          <div className="hero-in flex flex-wrap gap-2" style={d(0)}>
            {chips}
          </div>
          <div>
            <div className="hero-in" style={d(90)}>
              <Greeting
                id="hero-title"
                firstName={firstName}
                serverHour={serverHour}
                className="text-[32px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance text-ink sm:text-[44px] lg:text-[52px]"
              />
            </div>
            {summary && (
              <p className="hero-in mt-4 max-w-[600px] text-[15px] leading-relaxed text-body sm:text-[16px]" style={d(180)}>
                {summary}
              </p>
            )}
          </div>
        </motion.div>

        {profit && (
          <motion.div style={{ y: chartY, scale: chartScale }} className="min-w-0 origin-bottom">
            <div className="hero-in" style={d(240)}>
              <p className="text-[12.5px] font-medium text-muted">Net profit / (loss) · {profit.scope}</p>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-2">
                <p className="tabular text-[40px] leading-none font-medium tracking-[-0.04em] text-ink sm:text-[52px]">
                  <HeroFigure value={profit.value} active={inView} />
                </p>
                {profit.margin !== null && (
                  <span
                    className={`tabular rounded-full px-2.5 py-1 text-[12px] font-semibold ${profit.margin >= 0 ? 'bg-signal-soft text-signal' : 'bg-danger-soft text-danger'}`}
                  >
                    {fmtPct(profit.margin)} margin
                  </span>
                )}
              </div>
              <p className="mt-2 text-[12.5px] leading-snug text-muted">
                Revenue {fmtUsd(profit.revenue)} − expenses {fmtUsd(profit.expenses)}
                {profit.projectedRevenue ? ` · includes ${fmtUsd(profit.projectedRevenue)} projected revenue` : ''}
              </p>
            </div>
            <div className="hero-in mt-5" style={d(320)}>
              <ProfitLine p={profit} shown={inView || !ok} play={play} />
              <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-muted">
                <span>{profit.labels[0]}</span>
                <span className="truncate">Running total by month{profit.firstProjected >= 0 ? ' · dashed: projected' : ''}</span>
                <span>{profit.labels[profit.labels.length - 1]}</span>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </section>
  );
}
