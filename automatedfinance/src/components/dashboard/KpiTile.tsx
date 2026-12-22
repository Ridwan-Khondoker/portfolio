'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { fmtPct, fmtUsd } from '@/lib/format';
import { useCountUp, useMotionOK, useSeen } from './motion';

export type Trend = { change: number | null; goodWhenUp: boolean; vs: string };
export type Spark = { kind: 'line' | 'bars'; values: number[]; label: string };

/** Trend badge: arrow and percentage vs the previous period; green when the move is good for the business. */
export function TrendBadge({ trend, hero = false }: { trend: Trend; hero?: boolean }) {
  if (trend.change === null) return null;
  const c = trend.change;
  const flat = Math.abs(c) < 0.0005;
  const good = flat ? null : c > 0 === trend.goodWhenUp;
  const color = hero
    ? good === null
      ? 'text-hero-muted bg-hero-line'
      : good
        ? 'text-hero-good bg-hero-line'
        : 'text-hero-bad bg-hero-line'
    : good === null
      ? 'text-muted bg-line-soft'
      : good
        ? 'text-signal bg-signal-soft'
        : 'text-danger bg-danger-soft';
  const words = flat ? 'No change' : `${c > 0 ? 'Up' : 'Down'} ${fmtPct(Math.abs(c))}`;
  return (
    <span className={`tabular inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${color}`} title={`${words} ${trend.vs}`}>
      <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden fill="currentColor">
        {flat ? <rect x="2" y="5" width="8" height="2" rx="1" /> : c > 0 ? <path d="M6 2l4 5H7v3H5V7H2z" /> : <path d="M6 10L2 5h3V2h2v3h3z" />}
      </svg>
      <span className="sr-only">{words}</span>
      <span aria-hidden>{fmtPct(Math.abs(c))}</span>
      <span className="sr-only">{trend.vs}</span>
    </span>
  );
}

/**
 * A tiny line or bar set, drawn each time it scrolls into view. The last bar (the as-of month) is solid; the line ends
 * in a dot for the latest value, with a slowly breathing halo.
 */
export function Sparkline({ spark, hero = false }: { spark: Spark; hero?: boolean }) {
  const ok = useMotionOK();
  const [ref, seen] = useSeen<HTMLSpanElement>();
  // Off-screen the marks reset at once, ready to draw again on the way back.
  const play = ok && seen;
  const vals = spark.values;
  if (vals.length < 2 || vals.every((v) => v === 0)) return null;
  const w = 100;
  const h = 32;
  const min = Math.min(0, ...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const y = (v: number) => h - 2 - ((v - min) / span) * (h - 4);
  const ink = hero ? 'var(--color-hero-ink)' : 'var(--color-ink)';
  const soft = hero ? 'var(--color-hero-muted)' : 'var(--color-line-strong)';
  if (spark.kind === 'bars') {
    const bw = w / vals.length;
    return (
      <span ref={ref} className="inline-block">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-8 w-24" role="img" aria-label={spark.label}>
        {vals.map((v, i) => {
          const top = y(Math.max(v, 0));
          const base = y(Math.max(min, 0));
          const last = i === vals.length - 1;
          return (
            <motion.rect
              key={i}
              x={i * bw + bw * 0.18}
              width={bw * 0.64}
              y={top}
              height={Math.max(1.5, base - top)}
              rx={1.5}
              fill={last ? ink : soft}
              data-replay
              initial={{ scaleY: 0 }}
              animate={{ scaleY: seen ? 1 : 0 }}
              style={{ transformOrigin: `0 ${base}px`, transformBox: 'view-box' }}
              transition={play ? { duration: 0.45, delay: 0.35 + i * 0.03, ease: [0.2, 0.8, 0.2, 1] } : { duration: 0 }}
            />
          );
        })}
      </svg>
      </span>
    );
  }
  const step = w / (vals.length - 1);
  const d = vals.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  const endTop = `${((y(vals[vals.length - 1]!) / h) * 100).toFixed(2)}%`;
  return (
    <span ref={ref} className="relative inline-block">
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-8 w-24 overflow-visible" role="img" aria-label={spark.label}>
      <motion.path
        d={d}
        fill="none"
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        data-replay
        initial={{ pathLength: 0 }}
        animate={{ pathLength: seen ? 1 : 0 }}
        transition={play ? { duration: 0.8, delay: 0.3, ease: [0.2, 0.8, 0.2, 1] } : { duration: 0 }}
      />
    </svg>
    {/* The latest value: a dot (HTML, so it stays round on the stretched SVG) that appears as the line arrives. */}
    <span aria-hidden className={`pointer-events-none absolute left-full ${hero ? 'text-hero-ink' : 'text-ink'}`} style={{ top: endTop }}>
      <motion.span
        className="relative -mt-[3px] -ml-[3px] block h-1.5 w-1.5 rounded-full bg-current"
        data-replay
        initial={{ opacity: 0, scale: 0 }}
        animate={seen ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0 }}
        transition={play ? { duration: 0.3, delay: 1.0, ease: [0.34, 1.56, 0.64, 1] } : { duration: 0 }}
      >
        <span className="breathe absolute -inset-[4px] rounded-full bg-current/25" />
      </motion.span>
    </span>
    </span>
  );
}

function Figure({ value, format }: { value: number; format: 'usd' | 'pct' }) {
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const shown = useCountUp(value, seen);
  const final = format === 'usd' ? fmtUsd(value) : fmtPct(value);
  const text = shown === value ? final : format === 'usd' ? fmtUsd(Math.round(shown)) : fmtPct(shown);
  return (
    <span ref={ref}>
      <span aria-hidden className="print:hidden">
        {text}
      </span>
      <span className="sr-only print:not-sr-only">{final}</span>
    </span>
  );
}

export function KpiTile({
  label,
  value,
  format = 'usd',
  display,
  sub,
  trend,
  spark,
  href,
  hrefLabel,
  hero = false,
}: {
  label: string;
  value: number | null;
  format?: 'usd' | 'pct';
  /** Shown instead of the number (e.g. "n/a"). */
  display?: string;
  sub?: string;
  trend?: Trend;
  spark?: Spark;
  href?: string;
  hrefLabel?: string;
  hero?: boolean;
}) {
  const muted = hero ? 'text-hero-muted' : 'text-muted';
  return (
    <div className="flex h-full min-h-[128px] flex-col sm:min-h-[148px]">
      <div className="flex items-start justify-between gap-2">
        <p className={`text-[12px] leading-tight font-medium ${muted}`}>{label}</p>
        {href && (
          <Link
            href={href}
            aria-label={hrefLabel ?? `Open ${label}`}
            className={`press -mt-1 -mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full ${hero ? 'text-hero-ink hover:bg-hero-line' : 'text-ink hover:bg-line-soft'}`}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M7 17L17 7M9 7h8v8" />
            </svg>
          </Link>
        )}
      </div>
      <p className={`tabular mt-3 text-[30px] leading-none font-medium tracking-[-0.03em] sm:text-[32px] ${hero ? 'text-hero-ink' : 'text-ink'}`}>
        {display ?? (value === null ? '–' : <Figure value={value} format={format} />)}
      </p>
      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
        <div className="min-w-0">
          {trend && <TrendBadge trend={trend} hero={hero} />}
          {sub && <p className={`mt-1.5 text-[11.5px] leading-snug ${muted}`}>{sub}</p>}
        </div>
        {spark && <Sparkline spark={spark} hero={hero} />}
      </div>
    </div>
  );
}
