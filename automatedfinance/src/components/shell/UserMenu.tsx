'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { signOutAction } from '@/app/(app)/actions/session';
import { POP, usePopover } from './usePopover';

export function UserMenu({ email, name, roleLabel, links }: { email: string; name: string | null; roleLabel: string; links: { href: string; label: string }[] }) {
  const pop = usePopover();
  const initials = (name || email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
  return (
    <div ref={pop.root} className="relative">
      <button type="button" {...pop.buttonProps} className="press flex cursor-pointer items-center gap-2 rounded-full p-1 hover:bg-line-soft md:pr-2.5">
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-ink text-[11px] font-bold text-on-ink">
          {initials}
        </span>
        <span className="hidden max-w-[140px] truncate text-[13px] font-medium text-ink md:inline">{name || email.split('@')[0]}</span>
        <span className="sr-only">Account menu</span>
      </button>
      <AnimatePresence>
        {pop.open && (
          <motion.div
            {...POP}
            id={pop.panelId}
            className="absolute right-0 z-40 mt-2 w-64 origin-top-right rounded-[16px] border border-line bg-pop p-2 shadow-[var(--shadow-pop)]"
          >
            <div className="border-b border-line-soft px-2 pt-1 pb-2">
              <p className="truncate text-sm font-semibold text-ink">{email}</p>
              <p className="text-xs text-muted">{roleLabel}</p>
            </div>
            <nav aria-label="Account" className="mt-1 grid">
              {links.map((l) => (
                <Link key={l.href} href={l.href} onClick={() => pop.close()} className="rounded-[10px] px-2 py-2 text-sm text-ink hover:bg-line-soft">
                  {l.label}
                </Link>
              ))}
            </nav>
            <form action={signOutAction} className="mt-1 border-t border-line-soft pt-1">
              <button type="submit" className="block w-full cursor-pointer rounded-[10px] px-2 py-2 text-left text-sm text-ink hover:bg-line-soft">
                Sign out
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
