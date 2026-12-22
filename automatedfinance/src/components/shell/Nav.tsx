'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { Suspense, useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export type NavItem = { href: string; label: string; keepFilters?: boolean };

export const FILTER_KEYS = ['start', 'end', 'dept', 'cat', 'status'] as const;

type Props = { items: NavItem[]; id?: string };

/**
 * Pill navigation; the solid ink pill slides to the current page. `id` keeps two instances' pills apart. The server
 * renders the pills with plain links (it cannot read the query string of a static shell); the browser then adds the
 * current filters to the links that keep them. Rendering the row on the server keeps the page from jumping down
 * when it arrives.
 */
export function Nav(props: Props) {
  return (
    <Suspense fallback={<NavRow {...props} q="" />}>
      <NavWithFilters {...props} />
    </Suspense>
  );
}

function NavWithFilters(props: Props) {
  const params = useSearchParams();
  const keep = new URLSearchParams();
  for (const k of FILTER_KEYS) {
    const v = params.get(k);
    if (v) keep.set(k, v);
  }
  return <NavRow {...props} q={keep.toString()} />;
}

function NavRow({ items, id = 'main', q }: Props & { q: string }) {
  const path = usePathname();
  const scroller = useRef<HTMLElement>(null);

  // On narrow screens the row scrolls: keep the current page's pill in view.
  useEffect(() => {
    const el = scroller.current;
    const active = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !active || el.scrollWidth <= el.clientWidth) return;
    const offset = active.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
    const left = offset - (el.clientWidth - active.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(0, left) });
  }, [path]);

  return (
    <nav ref={scroller} aria-label="Main" className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max items-center gap-0.5 rounded-full border border-hairline bg-paper p-1">
        {items.map((it) => {
          const active = it.href === '/' ? path === '/' : path.startsWith(it.href);
          return (
            <li key={it.href} className="relative">
              {active && (
                <motion.span
                  layoutId={`nav-pill-${id}`}
                  aria-hidden
                  className="absolute inset-0 rounded-full bg-ink"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <Link
                href={it.keepFilters && q ? `${it.href}?${q}` : it.href}
                aria-current={active ? 'page' : undefined}
                className={`press relative block rounded-full px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                  active ? 'text-on-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
