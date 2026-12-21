'use client';

import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { StaticCharts } from '@/components/charts/Charts';

/** Spring for cards rising in on load (brief: stiffness 260, damping 24) and settling after a move. */
export const CARD_SPRING = { type: 'spring' as const, stiffness: 260, damping: 24 };
/** FLIP moves while rearranging: ~350ms with a little overshoot. */
export const MOVE_TRANSITION = { duration: 0.35, ease: [0.34, 1.56, 0.64, 1] as [number, number, number, number] };

/** True when movement should play (not reduced motion, not inside the drag preview). */
export function useMotionOK(): boolean {
  const reduced = useReducedMotion();
  const still = useContext(StaticCharts);
  return !reduced && !still;
}

/**
 * Counts a figure up from 0 on first load (800ms, ease-out) and eases between values when filters change (400ms).
 * The server renders the final figure; the count starts before the first paint, so nothing flickers.
 */
export function useCountUp(target: number): number {
  const ok = useMotionOK();
  const [value, setValue] = useState(target);
  const first = useRef(true);
  const prev = useRef(target);

  useLayoutEffect(() => {
    const from = first.current ? 0 : prev.current;
    first.current = false;
    prev.current = target;
    if (!ok || from === target || !Number.isFinite(target)) {
      setValue(target);
      return;
    }
    const duration = from === 0 ? 800 : 400;
    const start = performance.now();
    let raf = 0;
    setValue(from);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(t < 1 ? from + (target - from) * eased : target);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ok]);

  return value;
}
