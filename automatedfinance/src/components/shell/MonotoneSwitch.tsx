'use client';

import { setTheme, useTheme } from '@/lib/client/theme';

/**
 * The look switch. Off is Neon (black, every colour; the default); on is Monotone (white, black and greys only).
 * The choice is kept in a cookie so the server renders it on the next visit. On phones a contrast icon shows instead
 * of the word, which stays the switch's accessible name.
 */
export function MonotoneSwitch() {
  const mono = useTheme() === 'mono';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={mono}
      onClick={() => setTheme(mono ? 'neon' : 'mono')}
      title={mono ? 'Monotone is on: black, white and grey. Turn off for colour.' : 'Monotone: black, white and grey only'}
      className="press inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-2 text-[13px] font-medium text-body hover:bg-line-soft hover:text-ink sm:px-2.5"
    >
      <span className="sr-only sm:not-sr-only">Monotone</span>
      {/* On phones a half-filled circle (the usual contrast symbol) stands in for the word. */}
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden className="shrink-0 sm:hidden">
        <circle cx="12" cy="12" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 3.75a8.25 8.25 0 0 1 0 16.5z" fill="currentColor" />
      </svg>
      <span
        aria-hidden
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
          mono ? 'border-ink bg-ink' : 'border-line-strong bg-line-soft'
        }`}
      >
        <span
          className={`absolute left-[3px] h-3.5 w-3.5 rounded-full transition-transform duration-200 ease-[var(--ease-standard)] ${
            mono ? 'translate-x-4 bg-on-ink' : 'translate-x-0 bg-muted'
          }`}
        />
      </span>
    </button>
  );
}
