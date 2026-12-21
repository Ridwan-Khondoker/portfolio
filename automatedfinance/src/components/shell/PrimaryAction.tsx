'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { FILTER_KEYS } from './Nav';

/** The one primary button in the top bar: Upload for Editors and Admins, Export (with the current filters) for Viewers. */
export function PrimaryAction({ canUpload }: { canUpload: boolean }) {
  const path = usePathname();
  const params = useSearchParams();
  const cls = 'press hidden items-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-[13px] font-semibold text-on-ink hover:bg-ink/85 sm:inline-flex';
  if (canUpload)
    return (
      <Link href="/upload" aria-current={path.startsWith('/upload') ? 'page' : undefined} className={cls}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
        </svg>
        Upload
      </Link>
    );
  const q = new URLSearchParams();
  for (const k of FILTER_KEYS) {
    const v = params.get(k);
    if (v) q.set(k, v);
  }
  return (
    <a href={`/api/export/transactions${q.size ? `?${q}` : ''}`} className={cls}>
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
      </svg>
      Export
    </a>
  );
}
