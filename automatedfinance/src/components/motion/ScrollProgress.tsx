'use client';

import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';

/**
 * A hairline along the bottom of the sticky top bar that fills as the page scrolls: neon cyan with a glow in Neon,
 * ink in Monotone. Decorative (the scrollbar says the same), so it is hidden from assistive tech.
 */
export function ScrollProgress() {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const eased = useSpring(scrollYProgress, { stiffness: 220, damping: 32, restDelta: 0.001 });
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] origin-left bg-neon print:hidden dark:shadow-[0_0_10px_var(--color-neon)]"
      style={{ scaleX: reduced ? scrollYProgress : eased }}
    />
  );
}
