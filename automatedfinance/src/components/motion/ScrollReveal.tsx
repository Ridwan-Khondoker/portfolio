'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Sections (top-level `.surface` cards in <main>, outside the dashboard grid, which animates itself) rise in as they
 * reach the screen. Progressive: the server renders everything visible, and only sections that start below the fold
 * are hidden, after the page has loaded, so nothing on screen ever blinks. Sections entering together arrive top to
 * bottom, left to right, 70ms apart. Off for reduced motion; printing shows everything.
 */
export function ScrollReveal() {
  const path = usePathname();
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    const main = document.getElementById('main');
    if (!main) return;
    const seen = new WeakSet<Element>();

    const done = (e: TransitionEvent) => {
      const el = e.currentTarget as HTMLElement;
      if (e.target !== el || e.propertyName !== 'transform') return;
      // Hand the card back to its own hover transition.
      delete el.dataset.reveal;
      el.style.removeProperty('--reveal-delay');
      el.removeEventListener('transitionend', done);
    };
    const io = new IntersectionObserver(
      (entries) => {
        const entering = entries
          .filter((e) => e.isIntersecting)
          .map((e) => ({ el: e.target as HTMLElement, r: e.boundingClientRect }))
          .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
        entering.forEach(({ el }, i) => {
          io.unobserve(el);
          el.style.setProperty('--reveal-delay', `${Math.min(i, 6) * 70}ms`);
          el.addEventListener('transitionend', done);
          el.dataset.reveal = 'in';
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
    );

    const scan = () => {
      main.querySelectorAll<HTMLElement>('.surface').forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        if (el.closest('[data-bento]') || el.parentElement?.closest('.surface')) return;
        if (el.getBoundingClientRect().top < window.innerHeight * 0.94) return; // already on screen: leave it be
        el.dataset.reveal = 'pending';
        io.observe(el);
      });
    };
    let queued = 0;
    const later = () => {
      if (!queued) queued = requestAnimationFrame(() => ((queued = 0), scan()));
    };
    scan();
    const mo = new MutationObserver(later);
    mo.observe(main, { childList: true, subtree: true });
    const showAll = () => main.querySelectorAll<HTMLElement>('[data-reveal="pending"]').forEach((el) => (el.dataset.reveal = 'in'));
    addEventListener('beforeprint', showAll);
    return () => {
      cancelAnimationFrame(queued);
      io.disconnect();
      mo.disconnect();
      removeEventListener('beforeprint', showAll);
      showAll();
    };
  }, [path]);
  return null;
}
