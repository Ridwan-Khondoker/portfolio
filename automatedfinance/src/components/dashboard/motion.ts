'use client';

import { useContext, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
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
 * Counts a figure up from 0 (800ms, ease-out) the first time it is shown, and eases between values when filters
 * change (400ms). `active` holds the count at 0 until the figure has scrolled into view. The server renders the
 * final figure; the hold and the count start before the first paint, so nothing flickers.
 */
export function useCountUp(target: number, active = true): number {
  const ok = useMotionOK();
  const [value, setValue] = useState(target);
  const first = useRef(true);
  const prev = useRef(target);

  useLayoutEffect(() => {
    if (!ok || !Number.isFinite(target)) {
      first.current = false;
      prev.current = target;
      setValue(target);
      return;
    }
    if (!active) {
      if (first.current) setValue(0);
      return;
    }
    const from = first.current ? 0 : prev.current;
    first.current = false;
    prev.current = target;
    if (from === target) {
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
  }, [target, ok, active]);

  return value;
}

const noSubscribe = () => () => {};
/**
 * False on the server and during hydration, true afterwards. Anything that depends on the reduced-motion setting
 * (which the server cannot know) waits for this, so the first client render matches the server's HTML.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/** True once the element has scrolled into view (true straight after hydration when movement is off). */
export function useSeen<T extends Element>(amount = 0.4): [RefObject<T | null>, boolean] {
  const ok = useMotionOK();
  const hydrated = useHydrated();
  const ref = useRef<T>(null);
  const seen = useInView(ref, { once: true, amount });
  return [ref, seen || (!ok && hydrated)];
}
