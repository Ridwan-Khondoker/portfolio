'use client';

import { createContext, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';

type State = {
  /** A filter change is loading: the grid dims slightly and says so to assistive tech. */
  pending: boolean;
  setPending: (v: boolean) => void;
  /** Customize mode: drag handles show and cards can be moved. */
  customize: boolean;
  setCustomize: (v: boolean) => void;
  /** A card is being dragged (Escape then cancels the drag, not the mode). */
  dragging: boolean;
  setDragging: (v: boolean) => void;
  /** Widget ids in the order shown. */
  order: string[];
  setOrder: Dispatch<SetStateAction<string[]>>;
  /** The order as last saved (or the default), to tell whether there is anything to save. */
  persisted: string[];
  setPersisted: (v: string[]) => void;
  defaultOrder: string[];
  /** The public sample dashboard: actions change only what this visitor sees and nothing is sent to the server. */
  demo: boolean;
};

const noop = () => undefined;
const Ctx = createContext<State>({
  pending: false,
  setPending: noop,
  customize: false,
  setCustomize: noop,
  dragging: false,
  setDragging: noop,
  order: [],
  setOrder: noop,
  persisted: [],
  setPersisted: noop,
  defaultOrder: [],
  demo: false,
});

export function DashboardState({ children, initialOrder, defaultOrder, demo = false }: { children: ReactNode; initialOrder: string[]; defaultOrder: string[]; demo?: boolean }) {
  const [pending, setPending] = useState(false);
  const [customize, setCustomize] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [order, setOrder] = useState(initialOrder);
  const [persisted, setPersisted] = useState(initialOrder);
  return (
    <Ctx.Provider value={{ pending, setPending, customize, setCustomize, dragging, setDragging, order, setOrder, persisted, setPersisted, defaultOrder, demo }}>
      {children}
    </Ctx.Provider>
  );
}

export function useDashboard() {
  return useContext(Ctx);
}

export const sameOrder = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
