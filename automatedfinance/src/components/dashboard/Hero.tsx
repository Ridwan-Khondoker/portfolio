'use client';

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { motion, useMotionValue, useScroll, useSpring, useTransform } from 'motion/react';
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

/** Where the public sample sends people who want a dashboard of their own. */
const CONTACT_URL = 'https://ridwankhondoker.dev/contact';

const W = 600;
const H = 160;
const EASE: [number, number, number, number] = [0.2, 0.8, 0.2, 1];
const r2 = (v: number) => Math.round(v * 100) / 100; // identical server and client markup
const d = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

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

const signed = (v: number) => (v > 0 ? `+${fmtUsd(v)}` : fmtUsd(v));

/**
 * Net profit as a running total across the range, ending at the headline figure. Drawn left to right each time
 * the hero comes into view; months after the as-of month are dashed (projected); the as-of point pings.
 * Point at it (or drag along it on a touch screen, or focus it and use the arrow keys) to read each month: a
 * crosshair and a card with that month's profit and the running total follow the pointer.
 */
function ProfitLine({ p, shown, play }: { p: HeroProfit; shown: boolean; play: boolean }) {
  const clip = useId();
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const last = useRef(0);
  const clearLater = useRef(0);
  // The chart's width, to keep the month card inside it.
  const [cw, setCw] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setCw(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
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

  // Reading a month. The card stays where it was while it fades out, and appears where it is going: it slides
  // from one month to the next only once it is showing (from the frame after it appears; a transition switched
  // on in the same update as the move would not run).
  const visible = active !== null;
  const [slide, setSlide] = useState(false);
  useEffect(() => {
    if (!visible) return setSlide(false);
    const f = requestAnimationFrame(() => setSlide(true));
    return () => cancelAnimationFrame(f);
  }, [visible]);
  const move = slide ? 'transition-transform duration-200 ease-out' : '';
  if (active !== null) last.current = active;
  const i = active ?? last.current;
  const projected = p.firstProjected >= 0 && i >= p.firstProjected;
  const at = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width) return null;
    return Math.max(0, Math.min(n - 1, Math.round(((clientX - r.left) / r.width) * (n - 1))));
  };
  const point = (e: PointerEvent<HTMLDivElement>) => {
    window.clearTimeout(clearLater.current);
    setActive(at(e.clientX));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key];
    if (step) setActive((a) => Math.max(0, Math.min(n - 1, (a ?? last.current) + step)));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(n - 1);
    else if (e.key === 'Escape') setActive(null);
    else return;
    e.preventDefault();
  };
  const px = (x(i) / W) * 100;
  const py = (pts[i]![1] / H) * 100;
  // The card sits beside the point, on whichever side has room; where neither has (a phone), it centres over or
  // under the point, still inside the chart.
  const CARD = 176;
  const GAP = 12;
  const pointX = (px / 100) * cw;
  let cardLeft = pointX + GAP;
  if (cw && cardLeft + CARD > cw) cardLeft = pointX - GAP - CARD >= 0 ? pointX - GAP - CARD : Math.max(0, Math.min(cw - CARD, pointX - CARD / 2));
  const describe = (k: number) =>
    `${p.labels[k]}${p.firstProjected >= 0 && k >= p.firstProjected ? ' (projected)' : ''}: ${signed(p.monthly[k]!)} that month, ${fmtUsd(cum[k]!)} running total.`;

  return (
    <div
      ref={box}
      tabIndex={0}
      role="group"
      aria-label={`Net profit by month, ${p.labels[0]} to ${p.labels[n - 1]}. Use the arrow keys to read each month.`}
      onPointerDown={point}
      onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons ? point(e) : undefined)}
      onPointerLeave={(e) => (e.pointerType === 'mouse' ? setActive(null) : undefined)}
      onPointerUp={(e) => {
        if (e.pointerType !== 'mouse') clearLater.current = window.setTimeout(() => setActive(null), 2600);
      }}
      onFocus={() => setActive((a) => a ?? (dot >= 0 ? dot : n - 1))}
      onBlur={() => setActive(null)}
      onKeyDown={key}
      className="group/line relative h-[120px] cursor-crosshair touch-pan-y rounded-[10px] outline-offset-10! sm:h-[150px] lg:h-auto lg:min-h-[150px] lg:flex-1"
    >
      {/* The pointer reads a little past the drawing, so the first and last months (the latest, most wanted) stay
          easy to hit, also while the panel leans toward the pointer. */}
      <span aria-hidden className="absolute -inset-x-4 -inset-y-3" />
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
              transition={play ? { duration: reveal, delay: 0.35, ease: EASE } : { duration: 0 }}
            />
          </clipPath>
        </defs>
        {lo < 0 && <line x1={0} x2={W} y1={zero} y2={zero} stroke="var(--color-line-strong)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
        <g clipPath={`url(#${clip})`}>
          <path d={area} fill="var(--color-neon)" fillOpacity={0.09} />
          {/* Neon: a soft glow under the line that slowly breathes, and brightens while the line is being read. */}
          <g aria-hidden className="hidden opacity-70 transition-opacity duration-300 group-hover/line:opacity-100 group-focus-visible/line:opacity-100 dark:inline">
            <path d={start + segs.join('')} {...line} strokeWidth={7} className="breathe [filter:blur(6px)]" />
          </g>
          {solid && <path d={solid} {...line} />}
          {dashed && <path d={dashed} {...line} strokeDasharray="6 5" strokeOpacity={0.8} />}
        </g>
      </svg>
      {dot >= 0 && (
        <span aria-hidden className="pointer-events-none absolute" style={{ left: `${(x(dot) / W) * 100}%`, top: `${(pts[dot]![1] / H) * 100}%` }}>
          <motion.span
            className={`relative -mt-[5px] -ml-[5px] block h-2.5 w-2.5 rounded-full ring-2 ring-paper-solid ${p.asOfIndex >= 0 ? 'ping ping-slow bg-accent' : 'bg-ink'}`}
            initial={{ opacity: 0, scale: 0 }}
            animate={shown ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0 }}
            transition={play ? { duration: 0.35, delay: 0.35 + reveal * Math.min(1, (dot / (n - 1)) * 0.75 + 0.1), ease: [0.34, 1.56, 0.64, 1] } : { duration: 0 }}
          />
        </span>
      )}
      {/* The reading: a crosshair, a dot on the line and a card. Each layer is as wide (or tall) as the chart and
          is moved by a percentage of its own size, so it slides with transforms only. Not printed (hero-fx). */}
      <div
        aria-hidden
        className={`hero-fx pointer-events-none absolute inset-0 duration-200 ease-out ${slide ? 'transition-[transform,opacity]' : 'transition-opacity'} ${active === null ? 'opacity-0' : 'opacity-100'}`}
        style={{ transform: `translateX(${px}%)` }}
      >
        <div className="absolute inset-y-0 left-0 w-px bg-ink/25" />
        <div className={`absolute inset-0 ${move}`} style={{ transform: `translateY(${py}%)` }}>
          <span className="absolute top-0 left-0 -mt-[6px] -ml-[6px] block h-3 w-3 rounded-full bg-neon ring-[3px] ring-paper-solid" />
          <div
            className={`absolute left-0 w-[176px] rounded-[12px] border border-hairline bg-pop px-3 py-2 text-[12px] leading-snug shadow-[var(--shadow-pop)] ${move} ${
              py < 48 ? 'top-0 mt-3' : 'bottom-full mb-3'
            }`}
            style={{ transform: `translateX(${cardLeft - pointX}px)` }}
          >
            <p className="flex items-center gap-2 font-semibold text-ink">
              {p.labels[i]}
              {projected && <span className="rounded-full border border-line px-1.5 text-[10.5px] font-medium text-muted">Projected</span>}
            </p>
            <p className="mt-1 flex justify-between gap-4 text-muted">
              That month <span className="tabular text-ink">{signed(p.monthly[i]!)}</span>
            </p>
            <p className="flex justify-between gap-4 text-muted">
              Running total <span className="tabular text-ink">{fmtUsd(cum[i]!)}</span>
            </p>
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {active === null ? '' : describe(active)}
      </p>
    </div>
  );
}

/**
 * A glow: a solid circle, blurred. The blur is an SVG filter, baked in when the glow is first drawn, so moving it
 * (the drift, the scroll, the pointer) only moves a finished layer (a CSS blur this size is redrawn on every frame).
 */
function Glow({ className, drift = true }: { className: string; drift?: boolean }) {
  const blur = useId();
  return (
    <svg aria-hidden viewBox="0 0 100 100" className={`${drift ? 'hero-drift ' : ''}absolute overflow-visible ${className}`}>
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
 * On a full page load the server's figures are painted before the page wakes up. Count them in only while they
 * are still fading in (within 300ms of the first paint); on a slow start they stay as they are rather than flash
 * back to 0.
 */
function stillFadingIn(): boolean {
  const paint = performance.getEntriesByName('first-contentful-paint')[0];
  return !paint || performance.now() - paint.startTime < 300;
}

/** A figure that counts up each time the hero comes into view. The final figure holds the width, so nothing moves. */
function CountFigure({ value, active, format = 'usd' }: { value: number; active: boolean; format?: 'usd' | 'pct' }) {
  const hydrated = useHydrated();
  // Mounted by the browser (a client-side visit): nothing was painted yet, so it always counts in.
  const [countIn] = useState(() => hydrated || typeof performance === 'undefined' || stillFadingIn());
  const shown = useCountUp(value, active, countIn);
  const fmt = (v: number) => (format === 'usd' ? fmtUsd(v) : fmtPct(v));
  const text = shown === value ? fmt(value) : fmt(format === 'usd' ? Math.round(shown) : shown);
  return (
    <span className="relative inline-block">
      <span aria-hidden className="invisible print:visible">
        {fmt(value)}
      </span>
      <span aria-hidden className="absolute inset-0 whitespace-nowrap print:hidden">
        {text}
      </span>
      <span className="sr-only">{fmt(value)}</span>
    </span>
  );
}

/**
 * One of the range's three figures under the headline. Its bar shows the figure as a share of revenue, growing in
 * with the count; the tile lifts on hover.
 */
function StatTile({
  label,
  value,
  format = 'usd',
  share,
  fill,
  sub,
  active,
  play,
  delay,
  className = '',
}: {
  label: string;
  value: number | null;
  format?: 'usd' | 'pct';
  share: number;
  fill: string;
  sub?: string;
  active: boolean;
  play: boolean;
  delay: number;
  className?: string;
}) {
  const ok = useMotionOK();
  return (
    <div className={`hero-in lift min-w-0 rounded-[16px] border border-hairline bg-paper px-3 py-3 sm:px-3.5 ${className}`} style={d(delay)}>
      <p className="text-[12px] text-muted">{label}</p>
      {/* Shrinks a little on narrow phones, so an eight-figure amount still fits half the width. */}
      <p className="tabular mt-1 text-[clamp(15px,4.6vw,21px)] leading-tight font-medium tracking-[-0.02em] text-ink">
        {value === null ? 'n/a' : <CountFigure value={value} active={active} format={format} />}
      </p>
      <div aria-hidden className="mt-2.5 h-1 overflow-hidden rounded-full bg-line-soft">
        <motion.div
          data-share
          className={`h-full origin-left rounded-full ${fill}`}
          style={{ ['--share' as string]: Math.max(0, Math.min(1, share)) }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: active || !ok ? Math.max(0, Math.min(1, share)) : 0 }}
          transition={play ? { duration: 0.9, delay: delay / 1000 + 0.2, ease: EASE } : { duration: 0 }}
        />
      </div>
      {sub && <p className="mt-1.5 text-[11.5px] leading-snug text-muted">{sub}</p>}
    </div>
  );
}

/** A heading whose words rise in one after another (globals.css, .hero-word). */
function Words({ text }: { text: string }) {
  return text.split(' ').map((w, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="hero-word" style={{ ['--w' as string]: i }}>
        {w}
      </span>
    </Fragment>
  ));
}

/**
 * The top of the dashboard. On the left: the greeting and the month in a sentence (on the public sample: what the
 * sample is, plainly, and where to ask for a dashboard of your own), then the range's revenue, expenses and margin.
 * On the right: net profit for the selected range and how it built up month by month, readable month by month
 * under the pointer.
 *
 * Motion: the entrance (words one after another, figures counting up, the line drawing in) plays on load and each
 * time the hero comes back into view. Scrolling moves it at several depths, both ways. With a mouse, a soft light
 * follows the pointer and the chart panel leans toward it. Reduced motion: all of it still; touch: no lean or
 * light, and the chart reads by tapping or dragging along it.
 */
export function DashboardHero({
  firstName,
  serverHour,
  summary,
  chips,
  profit,
  demoCompany = null,
}: {
  firstName: string | null;
  serverHour: number;
  summary: string | null;
  chips: ReactNode;
  profit: HeroProfit | null;
  /** The public sample: the fictional company's name. */
  demoCompany?: string | null;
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

  // The pointer, for a mouse or pen: where the light sits, and how far the chart panel leans (a few degrees).
  const lean = { stiffness: 150, damping: 20, mass: 0.6 };
  const nx = useMotionValue(0);
  const ny = useMotionValue(0);
  const rotateY = useSpring(useTransform(nx, [-0.5, 0.5], [-4, 4]), lean);
  const rotateX = useSpring(useTransform(ny, [-0.5, 0.5], [3, -3]), lean);
  const lightX = useSpring(0, { stiffness: 260, damping: 32 });
  const lightY = useSpring(0, { stiffness: 260, damping: 32 });
  const lightOpacity = useSpring(0, { stiffness: 200, damping: 30 });
  const follow = (e: PointerEvent<HTMLElement>) => {
    if (!ok || e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - r.left;
    const ly = e.clientY - r.top;
    if (lightOpacity.get() < 0.05) {
      lightX.jump(lx);
      lightY.jump(ly);
    }
    lightX.set(lx);
    lightY.set(ly);
    lightOpacity.set(1);
    nx.set(lx / r.width - 0.5);
    ny.set(ly / r.height - 0.5);
  };
  const rest = () => {
    nx.set(0);
    ny.set(0);
    lightOpacity.set(0);
  };

  const explore = (e: MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById('explore');
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: ok ? 'smooth' : 'auto', block: 'start' });
  };

  const tiles = profit && (
    <div className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      <StatTile
        label="Revenue"
        value={profit.revenue}
        share={profit.revenue > 0 ? 1 : 0}
        fill="bg-neon"
        sub={profit.projectedRevenue ? `Includes ${fmtUsd(profit.projectedRevenue)} projected` : undefined}
        active={inView}
        play={play}
        delay={260}
      />
      <StatTile
        label="Expenses"
        value={profit.expenses}
        share={profit.expenses / Math.max(profit.revenue, profit.expenses, 1)}
        fill="bg-heat"
        active={inView}
        play={play}
        delay={320}
      />
      <StatTile
        label="Margin"
        value={profit.margin}
        format="pct"
        share={Math.abs(profit.margin ?? 0)}
        fill={(profit.margin ?? 0) >= 0 ? 'bg-signal' : 'bg-danger'}
        active={inView}
        play={play}
        delay={380}
        className="col-span-2 sm:col-span-1"
      />
    </div>
  );

  return (
    <section
      ref={self}
      data-hero
      data-shown={inView || undefined}
      aria-labelledby="hero-title"
      onPointerMove={follow}
      onPointerLeave={rest}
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
      {/* The light under the pointer (a mouse or pen only): cyan in Neon, a faint grey in Monotone. Its own layer, so
          its blur is drawn once and moving it costs nothing (without that it was redrawn on every move). */}
      <motion.div
        aria-hidden
        style={{ x: lightX, y: lightY, opacity: lightOpacity }}
        className="hero-fx pointer-events-none absolute top-0 left-0 -mt-[200px] -ml-[200px] h-[400px] w-[400px] [will-change:transform,opacity]"
      >
        <Glow drift={false} className="inset-0 h-full w-full fill-ink/[0.05] dark:fill-neon/[0.16]" />
      </motion.div>

      <div className="relative grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-12 lg:p-10">
        <motion.div style={{ y: textY, opacity: textOpacity }} className="flex min-w-0 flex-col">
          <div className="hero-in flex flex-wrap gap-2" style={d(0)}>
            {chips}
          </div>
          {demoCompany ? (
            <>
              <h1
                id="hero-title"
                className="mt-6 text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] text-balance text-ink sm:mt-8 sm:text-[40px] lg:text-[44px]"
                style={d(80)}
              >
                <Words text="A private finance dashboard, filled with made-up numbers" />
              </h1>
              <p className="hero-in mt-4 max-w-[600px] text-[15px] leading-relaxed text-body sm:text-[16px]" style={d(220)}>
                This is a working sample of an invite-only tool. {demoCompany} and its businesses are fictional: try the filters, rearrange the
                cards or mark a payment paid. Nothing is saved, and there&rsquo;s no sign-up.
              </p>
              <div className="hero-in mt-6 flex flex-wrap items-center gap-x-5 gap-y-3" style={d(300)}>
                <a
                  href="#explore"
                  onClick={explore}
                  className="press inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[13.5px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                >
                  Explore the sample
                  <svg aria-hidden viewBox="0 0 16 16" className="hero-nudge h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" />
                  </svg>
                </a>
                <p className="text-[13.5px] leading-snug text-body">
                  Want a dashboard like this for your business?{' '}
                  <a href={CONTACT_URL} className="group/contact font-semibold whitespace-nowrap text-accent-strong underline-offset-4 hover:underline">
                    Get in touch
                    <span aria-hidden className="hero-arrow ml-1">
                      →
                    </span>
                  </a>
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="mt-6 sm:mt-8" style={d(80)}>
                <Greeting
                  id="hero-title"
                  words
                  firstName={firstName}
                  serverHour={serverHour}
                  className="text-[32px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance text-ink sm:text-[44px] lg:text-[52px]"
                />
              </div>
              {summary && (
                <p className="hero-in mt-4 max-w-[600px] text-[15px] leading-relaxed text-body sm:text-[16px]" style={d(200)}>
                  {summary}
                </p>
              )}
            </>
          )}
          <div className="mt-auto">{tiles}</div>
        </motion.div>

        {profit && (
          <motion.div
            style={{ y: chartY, scale: chartScale, rotateX, rotateY, transformPerspective: 1100 }}
            className="flex min-w-0 origin-bottom flex-col"
          >
            <div className="hero-in" style={d(240)}>
              <p className="text-[12.5px] font-medium text-muted">Net profit / (loss) · {profit.scope}</p>
              <p className="tabular mt-2 text-[40px] leading-none font-medium tracking-[-0.04em] text-ink sm:text-[52px]">
                <CountFigure value={profit.value} active={inView} />
              </p>
            </div>
            <div className="hero-in mt-6 flex flex-1 flex-col" style={d(320)}>
              <ProfitLine p={profit} shown={inView || !ok} play={play} />
              <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-muted">
                <span>{profit.labels[0]}</span>
                <span className="truncate">
                  Running total{profit.firstProjected >= 0 ? ' · dashed: projected' : ''}
                  <span className="hidden [@media(hover:hover)]:inline"> · point to read a month</span>
                  <span className="[@media(hover:hover)]:hidden"> · tap to read a month</span>
                </span>
                <span>{profit.labels[profit.labels.length - 1]}</span>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </section>
  );
}
