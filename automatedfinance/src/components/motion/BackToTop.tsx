'use client';

import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from 'motion/react';
import { useState } from 'react';

/** A round "back to top" button that springs in once the page has been scrolled about a screen and a half. */
export function BackToTop() {
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  const [show, setShow] = useState(false);
  useMotionValueEvent(scrollY, 'change', (y) => setShow(y > window.innerHeight * 1.5));
  return (
    <AnimatePresence>
      {show && (
        <motion.button
          type="button"
          aria-label="Back to top"
          title="Back to top"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
            document.getElementById('main')?.focus({ preventScroll: true });
          }}
          initial={{ opacity: 0, y: 16, scale: 0.8 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.8 }}
          transition={{ type: 'spring', stiffness: 380, damping: 26 }}
          className="press fixed right-4 bottom-5 z-30 print:hidden grid h-11 w-11 cursor-pointer place-items-center rounded-full border border-line bg-pop text-ink shadow-[var(--shadow-pop)] hover:border-line-strong sm:right-6 sm:bottom-6"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
