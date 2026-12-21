'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { POP, usePopover } from './usePopover';

/** Searches transactions (description, vendor, category, business, source cell). Press "/" to open. */
export function Search() {
  const pop = usePopover();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      pop.setOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pop]);

  useEffect(() => {
    if (pop.open) input.current?.focus();
  }, [pop.open]);

  return (
    <div ref={pop.root} className="relative">
      <button
        type="button"
        {...pop.buttonProps}
        aria-label="Search transactions"
        title="Search transactions ( / )"
        className="press grid h-9 w-9 cursor-pointer place-items-center rounded-full text-ink hover:bg-line-soft"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
          <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5" />
        </svg>
      </button>
      <AnimatePresence>
        {pop.open && (
          <motion.form
            {...POP}
            id={pop.panelId}
            role="search"
            action="/transactions"
            method="get"
            className="fixed inset-x-4 top-16 z-40 origin-top rounded-[16px] border border-line bg-pop p-2 shadow-[var(--shadow-pop)] sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-[360px] sm:origin-top-right"
          >
            <label htmlFor="top-search" className="sr-only">
              Search transactions
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={input}
                id="top-search"
                name="q"
                type="search"
                maxLength={100}
                placeholder="Vendor, description, category…"
                className="min-w-0 flex-1 rounded-[12px] border border-line bg-paper px-3 py-2 text-[13.5px] text-ink placeholder:text-muted focus:border-ink focus:ring-2 focus:ring-ink/15 focus:outline-none"
              />
              <button type="submit" className="press cursor-pointer rounded-[12px] bg-ink px-3 py-2 text-[13px] font-semibold text-on-ink">
                Search
              </button>
            </div>
            <p className="mt-1.5 px-1 text-[11.5px] text-muted">Searches every transaction. Press Esc to close.</p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
