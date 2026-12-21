'use client';

import { useEffect, useRef, useState } from 'react';
import { resetDashboardLayoutAction, saveDashboardLayoutAction } from '@/app/(app)/actions/layout';
import { useToast } from '@/components/ui/Toast';
import { sameOrder, useDashboard } from './DashboardState';

const pill = 'press inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold disabled:cursor-wait disabled:opacity-60';

async function save(order: string[]) {
  const fd = new FormData();
  fd.set('order', JSON.stringify(order));
  return saveDashboardLayoutAction(null, fd);
}

/** Customize / Reset layout / Done, in the filter row. The layout is saved when Done is pressed. */
export function CustomizeControls() {
  const { customize, setCustomize, dragging, order, setOrder, persisted, setPersisted, defaultOrder, demo } = useDashboard();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  async function restore(prev: string[], next: string[]) {
    setOrder(prev);
    if (demo) {
      setPersisted(prev);
      return toast({ message: 'Layout restored.' });
    }
    const r = await save(prev);
    if (r?.ok) {
      setPersisted(prev);
      toast({ message: 'Layout restored.' });
    } else {
      setOrder(next);
      toast({ message: r?.message ?? 'The layout could not be restored.', tone: 'error' });
    }
  }

  async function done() {
    setCustomize(false);
    requestAnimationFrame(() => toggle.current?.focus());
    if (sameOrder(order, persisted)) return;
    const prev = persisted;
    const next = order;
    if (demo) {
      // The sample dashboard keeps the arrangement for this visit only.
      setPersisted(next);
      return toast({ message: 'Layout changed for this visit. Sign in to save your own.', undo: () => restore(prev, next) });
    }
    setBusy(true);
    const r = await save(next);
    setBusy(false);
    if (!r?.ok) {
      setOrder(prev);
      toast({ message: r?.message ?? 'The layout could not be saved.', tone: 'error' });
      return;
    }
    setPersisted(next);
    toast({ message: 'Layout saved.', undo: () => restore(prev, next) });
  }

  async function reset() {
    const prev = order;
    setOrder(defaultOrder);
    if (demo) {
      setPersisted(defaultOrder);
      return toast({ message: 'Layout reset to the default.', undo: () => restore(prev, defaultOrder) });
    }
    setBusy(true);
    const r = await resetDashboardLayoutAction(null, new FormData());
    setBusy(false);
    if (!r?.ok) {
      setOrder(prev);
      toast({ message: r?.message ?? 'The layout could not be reset.', tone: 'error' });
      return;
    }
    setPersisted(defaultOrder);
    toast({ message: 'Layout reset to the default.', undo: () => restore(prev, defaultOrder) });
  }

  // Escape finishes customizing (while a card is being dragged, Escape cancels only the drag).
  const doneRef = useRef(done);
  doneRef.current = done;
  useEffect(() => {
    if (!customize) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dragging && !e.defaultPrevented) void doneRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [customize, dragging]);

  if (!customize)
    return (
      <button
        ref={toggle}
        type="button"
        onClick={() => setCustomize(true)}
        disabled={busy}
        aria-label="Customize layout"
        className={`${pill} border border-line bg-paper text-ink hover:bg-kraft`}
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="4" rx="1.5" />
          <rect x="13.5" y="10.5" width="7" height="10" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        </svg>
        <span className="hidden sm:inline">Customize</span>
      </button>
    );

  const isDefault = sameOrder(order, defaultOrder);
  return (
    <div className="flex items-center gap-1.5">
      {!isDefault && (
        <button type="button" onClick={reset} disabled={busy} className={`${pill} text-ink hover:bg-line-soft`}>
          Reset layout
        </button>
      )}
      <button type="button" onClick={done} disabled={busy} className={`${pill} bg-ink text-on-ink`}>
        Done
      </button>
    </div>
  );
}
