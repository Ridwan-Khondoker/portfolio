'use client';

import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, useSortable } from '@dnd-kit/sortable';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Component, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PACKED_SPAN, WIDGETS, packedSpans, spanVars, type WidgetDef } from '@/lib/dashboard/widgets';
import { StaticCharts } from '@/components/charts/Charts';
import { CARD_SPRING, CardShown, MOVE_TRANSITION, useHydrated, useTwoWayInView } from './motion';
import { useDashboard } from './DashboardState';

export type WidgetNode = {
  id: string;
  /** Card heading; omitted for KPI tiles, which carry their own label. */
  title?: ReactNode;
  /** Small text or a control at the right of the heading. */
  aside?: ReactNode;
  /** A one-line note under the body. */
  note?: ReactNode;
  hero?: boolean;
  body: ReactNode;
};

class WidgetBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.error('[widget]', this.props.name, err);
  }
  render() {
    if (this.state.failed)
      return (
        <p role="alert" className="text-[13px] text-danger">
          This widget could not be shown. Reload the page to try again.
        </p>
      );
    return this.props.children;
  }
}

export function WidgetCard({ def, node, handle, editing = false, placeholder = false }: { def: WidgetDef; node: WidgetNode; handle?: ReactNode; editing?: boolean; placeholder?: boolean }) {
  return (
    <section
      aria-label={typeof node.title === 'string' ? node.title : def.title}
      className={`surface relative flex h-full min-w-0 flex-col p-5 ${editing ? '' : 'lift'} ${node.hero ? 'border-transparent bg-hero! text-hero-ink' : ''} ${
        placeholder ? 'opacity-35 outline-2 outline-offset-2 outline-line-strong outline-dashed' : ''
      }`}
    >
      {handle}
      {/* While customizing, the card's own links and charts are switched off so a drag never clicks through. */}
      <div className="flex min-h-0 flex-1 flex-col" inert={editing}>
        {(node.title || node.aside) && (
          <header className="mb-4 flex min-h-7 flex-wrap items-start justify-between gap-x-3 gap-y-1">
            {node.title ? <h2 className="text-[14px] leading-7 font-semibold tracking-[-0.01em]">{node.title}</h2> : <span />}
            <div className="ml-auto flex max-w-full min-w-0 items-center gap-1.5 text-right [&>span]:py-[5px] [&>span]:leading-[18px]">{node.aside}</div>
          </header>
        )}
        <div className="min-h-0 flex-1">
          <WidgetBoundary name={def.id}>{node.body}</WidgetBoundary>
        </div>
        {node.note && <p className="mt-4 text-[11.5px] leading-snug text-muted">{node.note}</p>}
      </div>
    </section>
  );
}

function Grip() {
  return (
    <svg viewBox="0 0 24 10" width="24" height="10" fill="currentColor" aria-hidden>
      {[3, 9, 15, 21].flatMap((x) => [<circle key={`a${x}`} cx={x} cy="2.5" r="1.6" />, <circle key={`b${x}`} cx={x} cy="7.5" r="1.6" />])}
    </svg>
  );
}

function SortableCard({
  def,
  node,
  span,
  index,
  editing,
  onKeyMove,
  registerHandle,
}: {
  def: WidgetDef;
  node: WidgetNode;
  span: { lg: number; md: number };
  index: number;
  editing: boolean;
  onKeyMove: (id: string, e: KeyboardEvent<HTMLButtonElement>) => void;
  registerHandle: (id: string, el: HTMLButtonElement | null) => void;
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging } = useSortable({ id: def.id, disabled: !editing });
  // Cards on the first screen rise in on load, 50ms apart. Cards further down wait until they scroll into view and
  // then rise left to right across their row. It works both ways: a card that has gone fully off-screen resets, and
  // plays its entrance again when it comes back, from the edge it comes back through (down from the top when the
  // page is scrolled back up). [data-shown] and CardShown start the card's own rows, cells, charts and figures.
  const reduced = useReducedMotion();
  const hydrated = useHydrated();
  const self = useRef<HTMLDivElement | null>(null);
  const { inView, from } = useTwoWayInView(self, { enabled: !editing });
  // While customizing, every card stays visible.
  const shown = inView || editing;
  const [delay, setDelay] = useState(Math.min(index, 14) * 0.05);
  const columnDelay = () => {
    const el = self.current;
    const grid = el?.parentElement;
    if (!el || !grid) return 0;
    const r = el.getBoundingClientRect();
    const g = grid.getBoundingClientRect();
    return ((r.left - g.left) / Math.max(1, g.width)) * 0.2;
  };
  useLayoutEffect(() => {
    const el = self.current;
    if (el && el.getBoundingClientRect().top >= window.innerHeight) setDelay(columnDelay());
  }, []);
  // After the first pass every entrance is staggered by column (the card's place may have changed since).
  const wasIn = useRef(false);
  useEffect(() => {
    if (inView) wasIn.current = true;
    else if (wasIn.current) setDelay(columnDelay());
  }, [inView]);
  const handle = editing ? (
    <button
      type="button"
      ref={(el) => {
        setActivatorNodeRef(el);
        registerHandle(def.id, el);
      }}
      {...attributes}
      {...listeners}
      aria-label={`Move ${def.title}`}
      aria-roledescription="movable card"
      onKeyDown={(e) => onKeyMove(def.id, e)}
      className={`absolute top-1 left-1/2 z-10 grid h-7 w-14 -translate-x-1/2 cursor-grab touch-none place-items-center rounded-full active:cursor-grabbing ${
        node.hero ? 'text-hero-muted hover:bg-hero-line hover:text-hero-ink' : 'text-muted hover:bg-line-soft hover:text-ink'
      }`}
    >
      <Grip />
    </button>
  ) : null;
  return (
    <motion.div
      ref={(el) => {
        setNodeRef(el);
        self.current = el;
      }}
      layout={editing ? 'position' : false}
      className={PACKED_SPAN}
      style={spanVars(span)}
      data-shown={shown || (reduced && hydrated) || undefined}
      initial={{ opacity: 0, y: 16 }}
      // With reduced motion nothing waits for the scroll: every card simply fades in on load. Off-screen, a card
      // resets at once (it cannot be seen) to the side it will come back from.
      animate={reduced || shown ? { opacity: 1, y: 0 } : { opacity: 0, y: from === 'top' ? -16 : 16 }}
      transition={reduced || shown ? { ...CARD_SPRING, delay, layout: MOVE_TRANSITION } : { duration: 0, layout: MOVE_TRANSITION }}
    >
      <CardShown.Provider value={shown}>
        <WidgetCard def={def} node={node} handle={handle} editing={editing} placeholder={isDragging} />
      </CardShown.Provider>
    </motion.div>
  );
}

const noStrategy = () => null;
const MOVE_COOLDOWN = 240;

/**
 * The bento grid: 12 columns on desktop, 6 on tablet, 1 on phones. Cards rise in as they reach the screen, both ways. In customize mode
 * each card has a handle: drag it (mouse, pen or touch), or focus it and use the arrow keys. Cards around it glide
 * to their new places (FLIP); the layout is saved by the Done button.
 */
export function Bento({ widgets }: { widgets: WidgetNode[] }) {
  const { customize, order, setOrder, setDragging, pending } = useDashboard();
  const byId = new Map(widgets.map((w) => [w.id, w]));
  const defs = new Map(WIDGETS.map((w) => [w.id, w]));
  const items = order.filter((id) => byId.has(id) && defs.has(id));
  const spans = packedSpans(items);

  const [active, setActive] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [announce, setAnnounce] = useState('');
  const startOrder = useRef<string[]>([]);
  const lastMove = useRef(0);
  const overId = useRef<string | null>(null);
  const pendingMove = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const refocus = useRef<string | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const titleOf = (id: string | number) => defs.get(String(id))?.title ?? String(id);

  const move = (id: string, to: number) =>
    setOrder((o) => {
      const from = o.indexOf(id);
      if (from < 0 || to < 0 || to >= o.length || from === to) return o;
      const next = [...o];
      next.splice(from, 1);
      next.splice(to, 0, id);
      return next;
    });

  // React may move the focused handle's node while reordering; put focus back on it.
  useLayoutEffect(() => {
    const id = refocus.current;
    if (!id) return;
    refocus.current = null;
    const el = handles.current.get(id);
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest' });
  }, [order]);

  function onKeyMove(id: string, e: KeyboardEvent<HTMLButtonElement>) {
    const from = items.indexOf(id);
    const to =
      e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? from - 1
        : e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? from + 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : null;
    if (to === null) return;
    e.preventDefault();
    if (to < 0 || to >= items.length || to === from) return setAnnounce(`${titleOf(id)} is already ${from === 0 ? 'first' : 'last'}.`);
    refocus.current = id;
    move(id, to);
    setAnnounce(`${titleOf(id)} moved to position ${to + 1} of ${items.length}.`);
  }

  function onDragStart(e: DragStartEvent) {
    startOrder.current = order;
    setActive(String(e.active.id));
    setDragging(true);
  }
  function onDragOver(e: DragOverEvent) {
    const over = e.over ? String(e.over.id) : null;
    overId.current = over;
    if (!over || over === e.active.id) return;
    // Cards of different sizes trade places; let each glide settle before the next swap so they don't flicker.
    // dnd-kit reports a target only when it changes, so a swap held back here is applied once the pause ends.
    const id = String(e.active.id);
    const wait = MOVE_COOLDOWN - (performance.now() - lastMove.current);
    if (pendingMove.current) clearTimeout(pendingMove.current);
    const apply = () => {
      pendingMove.current = null;
      const target = overId.current;
      if (!target || target === id) return;
      lastMove.current = performance.now();
      setOrder((o) => {
        const from = o.indexOf(id);
        const to = o.indexOf(target);
        if (from < 0 || to < 0 || from === to) return o;
        const next = [...o];
        next.splice(from, 1);
        next.splice(to, 0, id);
        return next;
      });
    };
    if (wait > 0) pendingMove.current = setTimeout(apply, wait);
    else apply();
  }
  function finish(e: DragEndEvent | null) {
    if (pendingMove.current) clearTimeout(pendingMove.current);
    pendingMove.current = null;
    overId.current = null;
    setActive(null);
    setDragging(false);
    if (!e) {
      setOrder(startOrder.current);
      return;
    }
    const id = String(e.active.id);
    const over = e.over ? String(e.over.id) : null;
    const to = over && over !== id ? items.indexOf(over) : items.indexOf(id);
    if (over && over !== id) move(id, to);
    setAnnounce(`${titleOf(id)} dropped at position ${to + 1} of ${items.length}.`);
  }

  const activeDef = active ? defs.get(active) : undefined;
  const activeNode = active ? byId.get(active) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={finish}
      onDragCancel={() => finish(null)}
      accessibility={{
        screenReaderInstructions: { draggable: 'Use the arrow keys to move this card one place, or Home and End to move it to the start or end. Press Done when you are finished.' },
        announcements: {
          onDragStart: ({ active: a }) => `Picked up ${titleOf(a.id)}.`,
          onDragOver: ({ active: a, over }) => (over ? `${titleOf(a.id)} is over ${titleOf(over.id)}.` : `${titleOf(a.id)} is not over a card.`),
          onDragEnd: ({ active: a }) => `${titleOf(a.id)} dropped.`,
          onDragCancel: ({ active: a }) => `Moving ${titleOf(a.id)} was cancelled; it is back where it was.`,
        },
      }}
    >
      <AnimatePresence initial={false}>
        {customize && (
          <motion.div
            key="hint"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <p className="pb-3 text-[12.5px] text-muted">Drag a card by its handle, or focus the handle and use the arrow keys. Press Done to save this layout for your account.</p>
          </motion.div>
        )}
      </AnimatePresence>
      <SortableContext items={items} strategy={noStrategy}>
        <div data-bento className={`grid grid-cols-1 gap-[14px] transition-opacity duration-150 md:grid-cols-6 lg:grid-cols-12 ${pending ? 'opacity-70' : ''}`} aria-busy={pending}>
          {items.map((id, i) => (
            <SortableCard
              key={id}
              def={defs.get(id)!}
              node={byId.get(id)!}
              span={spans.get(id)!}
              index={i}
              editing={customize}
              onKeyMove={onKeyMove}
              registerHandle={(k, el) => (el ? handles.current.set(k, el) : handles.current.delete(k))}
            />
          ))}
        </div>
      </SortableContext>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
      {mounted &&
        createPortal(
          <DragOverlay dropAnimation={{ duration: 250, easing: 'cubic-bezier(.2,.8,.2,1)' }}>
            {activeDef && activeNode ? (
              <StaticCharts.Provider value={true}>
                <motion.div className="h-full cursor-grabbing rounded-[20px] shadow-[var(--shadow-lift)]" initial={{ scale: 1 }} animate={{ scale: 1.03 }} transition={{ duration: 0.15 }}>
                  <WidgetCard def={activeDef} node={activeNode} editing />
                </motion.div>
              </StaticCharts.Provider>
            ) : null}
          </DragOverlay>,
          document.body,
        )}
    </DndContext>
  );
}
