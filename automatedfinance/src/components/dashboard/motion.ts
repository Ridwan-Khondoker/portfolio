'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { useReducedMotion } from 'motion/react';

/** Charts and figures inside the drag preview render without animation. */
export const StaticCharts = createContext(false);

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
 * Counts a figure up from 0 (800ms, ease-out) each time it comes into view, and eases between values when filters
 * change (400ms). `active` holds the count at 0 while the figure is out of view, so it counts again on the way back.
 * `countIn: false` shows the figure as it is on first appearance and counts only on later ones.
 */
export function useCountUp(target: number, active = true, countIn = true): number {
  const ok = useMotionOK();
  const [value, setValue] = useState(target);
  const first = useRef(countIn);
  const prev = useRef(target);

  useLayoutEffect(() => {
    if (!ok || !Number.isFinite(target)) {
      first.current = false;
      prev.current = target;
      setValue(target);
      return;
    }
    if (!active) {
      first.current = true;
      setValue(0);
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

export type Side = 'top' | 'bottom';

/**
 * Two-way "in view", with a gap between showing and hiding so nothing ever vanishes where it can be seen. It turns
 * true when part of the element is inside the screen, less a band at the top (under the sticky header) and at the
 * bottom; it turns false only once the element is entirely off-screen. `from` is the edge it will come back
 * through: something that left over the top re-enters from the top when the page is scrolled back up.
 */
export function useTwoWayInView(ref: RefObject<Element | null>, { initial = false, enabled = true } = {}): { inView: boolean; from: Side } {
  const [state, setState] = useState<{ inView: boolean; from: Side }>({ inView: initial, from: 'bottom' });
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver === 'undefined') return;
    const show = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) setState((s) => (s.inView ? s : { ...s, inView: true }));
      },
      { rootMargin: '-12% 0px -6% 0px' },
    );
    const hide = new IntersectionObserver(([e]) => {
      if (!e || e.isIntersecting) return;
      const from: Side = e.boundingClientRect.bottom <= (e.rootBounds?.top ?? 0) ? 'top' : 'bottom';
      setState((s) => (!s.inView && s.from === from ? s : { inView: false, from }));
    });
    show.observe(el);
    hide.observe(el);
    return () => {
      show.disconnect();
      hide.disconnect();
    };
  }, [ref, enabled]);
  return state;
}

/** Whether the dashboard card around a widget is showing (null outside a card). Widgets follow their card. */
export const CardShown = createContext<boolean | null>(null);

/**
 * True while the element is in view, both ways: inside a dashboard card it follows the card; elsewhere it watches
 * the element itself. True straight after hydration when movement is off.
 */
export function useSeen<T extends Element>(): [RefObject<T | null>, boolean] {
  const ok = useMotionOK();
  const hydrated = useHydrated();
  const card = useContext(CardShown);
  const ref = useRef<T>(null);
  const { inView } = useTwoWayInView(ref, { enabled: card === null });
  return [ref, (card ?? inView) || (!ok && hydrated)];
}
