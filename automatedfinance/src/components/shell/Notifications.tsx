'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import type { AttentionItem } from '@/lib/server/attention';
import { POP, usePopover } from './usePopover';

/** Bell with the "Needs you" count; the panel lists each item with a link to where it is handled. */
export function Notifications({ items }: { items: Pick<AttentionItem, 'id' | 'tone' | 'title' | 'detail' | 'href' | 'cta'>[] }) {
  const pop = usePopover();
  const alerts = items.some((i) => i.tone === 'alert');
  const count = items.length;
  return (
    <div ref={pop.root} className="relative">
      <button
        type="button"
        {...pop.buttonProps}
        aria-label={count ? `Notifications: ${count} ${count === 1 ? 'item needs' : 'items need'} attention` : 'Notifications: nothing needs attention'}
        className="press relative grid h-9 w-9 cursor-pointer place-items-center rounded-full text-ink hover:bg-line-soft"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 20a1.9 1.9 0 0 0 3.4 0" />
        </svg>
        {count > 0 && (
          <span
            aria-hidden
            className={`tabular absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-bold ${
              alerts ? 'bg-danger text-white dark:text-[#111]' : 'bg-ink text-on-ink'
            }`}
          >
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>
      <AnimatePresence>
        {pop.open && (
          <motion.div
            {...POP}
            id={pop.panelId}
            role="region"
            aria-label="Notifications"
            className="fixed inset-x-4 top-16 z-40 max-h-[70vh] origin-top overflow-y-auto rounded-[16px] border border-line bg-pop p-2 shadow-[var(--shadow-pop)] sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-[380px] sm:origin-top-right"
          >
            <p className="px-2 pt-1 pb-2 text-[12px] font-medium text-muted">Needs you</p>
            {count === 0 ? (
              <p className="px-2 pb-2 text-[13px] text-body">Nothing needs your attention right now.</p>
            ) : (
              <ul className="grid gap-0.5">
                {items.map((it) => (
                  <li key={it.id}>
                    <Link href={it.href} onClick={() => pop.close()} className="flex items-start gap-2.5 rounded-[12px] px-2 py-2 hover:bg-line-soft">
                      <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${it.tone === 'alert' ? 'bg-danger' : 'bg-muted'}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium text-ink">{it.title}</span>
                        <span className="block truncate text-[12px] text-muted">{it.detail}</span>
                      </span>
                      <span className="shrink-0 pt-0.5 text-[12px] font-semibold text-ink">{it.cta}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
