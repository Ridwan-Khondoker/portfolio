'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { setStatusAction } from '@/app/(app)/transactions/actions';
import type { AttentionItem } from '@/lib/server/attention';
import { useToast } from '@/components/ui/Toast';
import { useDashboard } from './DashboardState';

async function setStatus(key: string, status: string, dueDate: string | null, note: string | null) {
  const fd = new FormData();
  fd.set('key', key);
  fd.set('status', status);
  if (dueDate) fd.set('dueDate', dueDate);
  if (note) fd.set('note', note);
  return setStatusAction({ ok: true, message: '' }, fd);
}

/** The items that need a person's decision, each with one clear action. Settled rows collapse out. */
export function NeedsYou({ items }: { items: AttentionItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const { demo } = useDashboard();
  const visible = items.filter((i) => !hidden.has(i.id));
  const unhide = (id: string) =>
    setHidden((h) => {
      const n = new Set(h);
      n.delete(id);
      return n;
    });

  async function markPaid(item: AttentionItem) {
    if (demo) {
      // Sample data: settle it on screen only.
      setHidden((h) => new Set(h).add(item.id));
      toast({ message: 'Marked paid in the sample. Nothing was saved.', undo: () => unhide(item.id) });
      return;
    }
    const mp = item.markPaid!;
    setBusy(item.id);
    const r = await setStatus(mp.key, 'Paid', mp.dueDate, mp.note);
    setBusy(null);
    if (!r?.ok) {
      toast({ message: r?.message || 'Could not mark it paid.', tone: 'error' });
      return;
    }
    setHidden((h) => new Set(h).add(item.id));
    startTransition(() => router.refresh());
    toast({
      message: 'Marked paid',
      undo: async () => {
        const u = await setStatus(mp.key, mp.undoStatus, mp.dueDate, mp.note);
        if (!u?.ok) return toast({ message: u?.message || 'Could not undo.', tone: 'error' });
        unhide(item.id);
        startTransition(() => router.refresh());
      },
    });
  }

  if (!visible.length)
    return (
      <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 text-center">
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-line-soft text-ink">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <p className="text-[13px] text-body">Nothing needs your attention right now.</p>
      </div>
    );

  return (
    <ul data-stagger className="-mx-2 grid grid-cols-1">
      <AnimatePresence initial={false}>
        {visible.map((it) => (
          <motion.li
            key={it.id}
            layout
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="flex items-center gap-3 rounded-[12px] px-2 py-2.5 hover:bg-line-soft">
              {/* Overdue items ping; the rest sit still. */}
              <span aria-hidden className={`relative h-2 w-2 shrink-0 rounded-full ${it.tone === 'alert' ? 'ping bg-danger' : 'bg-muted'}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink" title={it.title}>
                  {it.title}
                </p>
                <p className="truncate text-[12px] text-muted" title={it.detail}>
                  {it.detail}
                </p>
              </div>
              {it.markPaid ? (
                <button
                  type="button"
                  disabled={busy === it.id}
                  onClick={() => markPaid(it)}
                  className="press shrink-0 cursor-pointer rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-on-ink hover:bg-ink/85 disabled:opacity-60"
                >
                  {busy === it.id ? 'Saving…' : 'Mark paid'}
                </button>
              ) : (
                <Link href={it.href} className="press shrink-0 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-kraft">
                  {it.cta}
                </Link>
              )}
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
