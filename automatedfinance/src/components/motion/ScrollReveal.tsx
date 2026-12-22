'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Sections (top-level `.surface` cards in <main>, outside the dashboard grid and hero, which animate themselves) rise
 * in as they reach the screen, both ways: a section that has gone fully off-screen is reset, and rises in again when
 * it comes back, from the edge it comes back through (down from the top when the page is scrolled back up).
 * Progressive: the server renders everything visible, and only sections that are off-screen are hidden, so nothing
 * on screen ever blinks. Sections arriving together follow the scroll, 70ms apart. Off for reduced motion; printing
 * shows everything.
 */
export function ScrollReveal() {
  const path = usePathname();
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    const main = document.getElementById('main');
    if (!main) return;
    const tracked = new WeakSet<Element>();
    const sections = new Set<HTMLElement>();

    const settle = (el: HTMLElement) => {
      delete el.dataset.reveal;
      delete el.dataset.from;
      el.style.removeProperty('--reveal-delay');
    };
    // Once risen, hand the section back to its own transitions (hover and the like).
    const done = (e: TransitionEvent) => {
      const el = e.currentTarget as HTMLElement;
      if (e.target === el && e.propertyName === 'transform' && el.dataset.reveal === 'in') settle(el);
    };
    // Shows a section once part of it is inside the screen, less a band under the sticky header and at the bottom.
    const show = new IntersectionObserver(
      (entries) => {
        const entering = entries
          .filter((e) => e.isIntersecting && (e.target as HTMLElement).dataset.reveal === 'pending')
          .map((e) => ({ el: e.target as HTMLElement, r: e.boundingClientRect }));
        const up = entering.some(({ el }) => el.dataset.from === 'top');
        entering.sort((a, b) => (up ? b.r.top - a.r.top : a.r.top - b.r.top) || a.r.left - b.r.left);
        entering.forEach(({ el }, i) => {
          el.style.setProperty('--reveal-delay', `${Math.min(i, 6) * 70}ms`);
          el.dataset.reveal = 'in';
        });
      },
      { rootMargin: '-12% 0px -6% 0px' },
    );
    // Resets a section only when it is entirely off-screen, so it never vanishes where it can be seen.
    const hide = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        el.style.removeProperty('--reveal-delay');
        el.dataset.from = e.boundingClientRect.bottom <= (e.rootBounds?.top ?? 0) ? 'top' : 'bottom';
        el.dataset.reveal = 'pending';
      }
    });

    const scan = () => {
      main.querySelectorAll<HTMLElement>('.surface').forEach((el) => {
        if (tracked.has(el)) return;
        tracked.add(el);
        if (el.closest('[data-bento], [data-hero]') || el.parentElement?.closest('.surface')) return;
        sections.add(el);
        el.addEventListener('transitionend', done);
        show.observe(el);
        hide.observe(el);
      });
    };
    let queued = 0;
    const later = () => {
      if (!queued) queued = requestAnimationFrame(() => ((queued = 0), scan()));
    };
    scan();
    const mo = new MutationObserver(later);
    mo.observe(main, { childList: true, subtree: true });
    const showAll = () => sections.forEach(settle);
    addEventListener('beforeprint', showAll);
    return () => {
      cancelAnimationFrame(queued);
      show.disconnect();
      hide.disconnect();
      mo.disconnect();
      removeEventListener('beforeprint', showAll);
      sections.forEach((el) => el.removeEventListener('transitionend', done));
      showAll();
    };
  }, [path]);
  return null;
}
