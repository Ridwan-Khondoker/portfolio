'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

/** Open/close state for a button + panel: closes on Escape (focus back on the button) and on outside clicks. */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const close = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(true);
    };
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, close]);

  return {
    open,
    setOpen,
    close,
    root,
    button,
    buttonProps: { ref: button, 'aria-expanded': open, 'aria-controls': panelId, onClick: () => setOpen((o) => !o) },
    panelId,
  };
}

/** Panel motion: a short rise and fade; the reduced-motion setting turns the rise into a plain fade. */
export const POP = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.98 },
  transition: { type: 'spring' as const, stiffness: 520, damping: 34, mass: 0.7 },
};
