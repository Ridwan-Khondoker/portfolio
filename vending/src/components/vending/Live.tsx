'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

// The page refreshes every 60 seconds while it's visible (the kit's wire:poll.60s.visible), except during a recount.
const LiveContext = createContext<{ paused: boolean; setPaused: (paused: boolean) => void }>({ paused: false, setPaused: () => undefined });

export function LiveProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const router = useRouter();
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!enabled || paused) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, 60_000);
    return () => clearInterval(t);
  }, [enabled, paused, router]);
  return <LiveContext.Provider value={{ paused, setPaused }}>{children}</LiveContext.Provider>;
}

export function useLive() {
  return useContext(LiveContext);
}

/** "· Live" in the tab bar, hidden while a recount is open. */
export function LiveBadge() {
  const { paused } = useLive();
  if (paused) return null;
  return (
    <>
      {' · '}
      <span className="vd-live" title="Refreshes every minute">
        Live
      </span>
    </>
  );
}
