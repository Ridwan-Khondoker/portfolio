'use client';

import { motion } from 'motion/react';
import { fmtPct } from '@/lib/format';
import { useCountUp, useMotionOK } from './motion';

const TICKS = 41;

/** Half-circle gauge of tick marks, 0% to 100%, with the figure in the centre. Sweeps to its value once. */
export function Gauge({ value, sentence }: { value: number | null; sentence: string }) {
  const ok = useMotionOK();
  const shown = useCountUp(value ?? 0);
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
      <div className="relative mx-auto w-full max-w-[240px]">
        <svg viewBox="0 0 200 108" className="w-full" role="img" aria-label={value === null ? 'Profit margin not available' : `Profit margin ${fmtPct(value)}, on a scale of 0 to 100%`}>
          {ticks.map((t, i) => (
            <line key={`b${i}`} {...t} stroke="var(--color-line)" strokeWidth={3.2} strokeLinecap="round" />
          ))}
          <g className="[filter:drop-shadow(0_0_3px_color-mix(in_oklab,var(--color-neon)_45%,transparent))] dark:[filter:drop-shadow(0_0_5px_var(--color-neon))]">
          {ticks.slice(0, lit).map((t, i) => (
            <motion.line
              key={`l${i}`}
              {...t}
              stroke="var(--color-neon)"
              strokeWidth={3.2}
              strokeLinecap="round"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={ok ? { duration: 0.18, delay: 0.25 + i * 0.018 } : { duration: 0.15 }}
            />
          ))}
          </g>
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="tabular text-[30px] leading-none font-medium tracking-[-0.03em] text-ink">
            {value === null ? 'n/a' : <span aria-hidden>{fmtPct(shown === value ? value : shown)}</span>}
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
