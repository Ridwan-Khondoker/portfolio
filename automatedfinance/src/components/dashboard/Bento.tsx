'use client';

import { motion } from 'motion/react';
import { Component, type ReactNode } from 'react';
import { PACKED_SPAN, WIDGETS, packedSpans, spanVars, type WidgetDef } from '@/lib/dashboard/widgets';
import { CARD_SPRING } from './motion';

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

export function WidgetCard({ def, node, children }: { def: WidgetDef; node: WidgetNode; children?: ReactNode }) {
  return (
    <section
      aria-label={typeof node.title === 'string' ? node.title : def.title}
      className={`surface lift relative flex h-full min-w-0 flex-col p-5 ${node.hero ? 'border-transparent bg-hero! text-hero-ink' : ''}`}
    >
      {(node.title || node.aside || children) && (
        <header className="mb-4 flex min-h-7 flex-wrap items-start justify-between gap-x-3 gap-y-1">
          {node.title ? <h2 className="text-[14px] leading-7 font-semibold tracking-[-0.01em]">{node.title}</h2> : <span />}
          <div className="ml-auto flex max-w-full min-w-0 items-center gap-1.5 text-right [&>span]:py-[5px] [&>span]:leading-[18px]">
            {node.aside}
            {children}
          </div>
        </header>
      )}
      <div className="min-h-0 flex-1">
        <WidgetBoundary name={def.id}>{node.body}</WidgetBoundary>
      </div>
      {node.note && <p className="mt-4 text-[11.5px] leading-snug text-muted">{node.note}</p>}
    </section>
  );
}

/** The bento grid: 12 columns on desktop, 6 on tablet, 1 on phones. Cards rise in once, 50ms apart. */
export function Bento({ widgets, order }: { widgets: WidgetNode[]; order: string[] }) {
  const byId = new Map(widgets.map((w) => [w.id, w]));
  const defs = new Map(WIDGETS.map((w) => [w.id, w]));
  const items = order.filter((id) => byId.has(id) && defs.has(id));
  const spans = packedSpans(items);
  return (
    <div className="grid grid-cols-1 gap-[14px] md:grid-cols-6 lg:grid-cols-12">
      {items.map((id, i) => {
        const def = defs.get(id)!;
        return (
          <motion.div
            key={id}
            className={PACKED_SPAN}
            style={spanVars(spans.get(id)!)}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...CARD_SPRING, delay: Math.min(i, 14) * 0.05 }}
          >
            <WidgetCard def={def} node={byId.get(id)!} />
          </motion.div>
        );
      })}
    </div>
  );
}
