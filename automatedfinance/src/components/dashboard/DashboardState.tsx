'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

type State = {
  /** A filter change is loading: the grid dims slightly and says so to assistive tech. */
  pending: boolean;
  setPending: (v: boolean) => void;
  /** Customize mode: drag handles show and cards can be moved. */
  customize: boolean;
  setCustomize: (v: boolean) => void;
};

const Ctx = createContext<State>({ pending: false, setPending: () => undefined, customize: false, setCustomize: () => undefined });

export function DashboardState({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(false);
  const [customize, setCustomize] = useState(false);
  return <Ctx.Provider value={{ pending, setPending, customize, setCustomize }}>{children}</Ctx.Provider>;
}

export function useDashboard() {
  return useContext(Ctx);
}
