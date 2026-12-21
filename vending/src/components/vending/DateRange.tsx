'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Custom dates for the Sales tab: applies as soon as both dates are set (the kit's wire:model.live inputs). */
export function DateRange({ from, to, base }: { from: string; to: string; base: string }) {
  const router = useRouter();
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const apply = (nf: string, nt: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nf) || !/^\d{4}-\d{2}-\d{2}$/.test(nt) || nf > nt) return;
    const q = new URLSearchParams(base);
    q.delete('range');
    q.delete('ordersPage');
    q.set('from', nf);
    q.set('to', nt);
    router.push(`/dashboard?${q}`);
  };
  return (
    <span className="pb-range" aria-label="Custom dates">
      <input
        type="date"
        className="hb-btn hb-btn--ghost"
        aria-label="From"
        value={f}
        onChange={(e) => {
          setF(e.target.value);
          apply(e.target.value, t);
        }}
      />
      <span className="pb-sub">to</span>
      <input
        type="date"
        className="hb-btn hb-btn--ghost"
        aria-label="To"
        value={t}
        onChange={(e) => {
          setT(e.target.value);
          apply(f, e.target.value);
        }}
      />
    </span>
  );
}
