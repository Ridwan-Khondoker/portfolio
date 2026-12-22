'use client';

import { motion } from 'motion/react';
import { fmtPct } from '@/lib/format';
import { useCountUp, useMotionOK, useSeen } from './motion';

const TICKS = 41;

/**
 * Half-circle gauge of tick marks, 0% to 100%, with the figure in the centre. Sweeps to its value each time it
 * scrolls into view. In Neon the lit ticks sit on a soft glow that slowly breathes.
 */
export function Gauge({ value, sentence }: { value: number | null; sentence: string }) {
  const ok = useMotionOK();
  const [ref, seen] = useSeen<HTMLDivElement>();
  const shown = useCountUp(value ?? 0, seen);
  const lit = value === null ? 0 : Math.round(Math.max(0, Math.min(1, value)) * (TICKS - 1)) + (value > 0 ? 1 : 0);
  const cx = 100;
  const cy = 100;
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const a = Math.PI - (i / (TICKS - 1)) * Math.PI;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const r2 = (v: number) => Math.round(v * 100) / 100; // identical server and client markup
    return { x1: r2(cx + cos * 74), y1: r2(cy - sin * 74), x2: r2(cx + cos * 90), y2: r2(cy - sin * 90) };
  });
  return (
    <div className="flex h-full flex-col">
      <div ref={ref} className="relative mx-auto w-full max-w-[240px]">
        <svg viewBox="0 0 200 108" className="w-full" role="img" aria-label={value === null ? 'Profit margin not available' : `Profit margin ${fmtPct(value)}, on a scale of 0 to 100%`}>
          {ticks.map((t, i) => (
            <line key={`b${i}`} {...t} stroke="var(--color-line)" strokeWidth={3.2} strokeLinecap="round" />
          ))}
          {/* Neon only: a blurred copy of the lit arc under the ticks, fading in after the sweep and then breathing. */}
          {seen && lit > 0 && (
            <motion.g
              aria-hidden
              className="hidden dark:inline"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: ok ? 0.35 + lit * 0.018 : 0 }}
            >
              <g className="breathe [filter:blur(3px)]">
                {ticks.slice(0, lit).map((t, i) => (
                  <line key={`g${i}`} {...t} stroke="var(--color-neon)" strokeWidth={5} strokeLinecap="round" />
                ))}
              </g>
            </motion.g>
          )}
          {ticks.slice(0, lit).map((t, i) => (
            <motion.line
              key={`l${i}`}
              {...t}
              stroke="var(--color-neon)"
              strokeWidth={3.2}
              strokeLinecap="round"
              data-replay
              initial={{ opacity: 0 }}
              animate={{ opacity: seen ? 1 : 0 }}
              transition={!seen ? { duration: 0 } : ok ? { duration: 0.18, delay: 0.25 + i * 0.018 } : { duration: 0.15 }}
            />
          ))}
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="tabular text-[30px] leading-none font-medium tracking-[-0.03em] text-ink">
            {/* The final figure, invisible, holds the centered box; the count runs left-aligned inside it, so the
                text never moves as its width changes. */}
            {value === null ? (
              'n/a'
            ) : (
              <span aria-hidden className="relative inline-block">
                <span className="invisible print:visible">{fmtPct(value)}</span>
                <span className="absolute inset-0 text-left whitespace-nowrap print:hidden">{fmtPct(shown === value ? value : shown)}</span>
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="mt-1 flex justify-between px-1 text-[11px] text-muted" aria-hidden>
        <span>0%</span>
        <span>100%</span>
      </div>
      <p className="mt-3 text-[12.5px] leading-snug text-body">{sentence}</p>
    </div>
  );
}
