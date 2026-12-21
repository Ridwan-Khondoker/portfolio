import type { ReactNode } from 'react';

export function Card({ title, actions, children, className = '', note }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; note?: ReactNode }) {
  return (
    <section className={`surface min-w-0 p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          {title && <h3 className="text-[15px] font-semibold">{title}</h3>}
          {actions}
        </div>
      )}
      {/* The body is its own box, so a chart sized to fill its parent (h-full) fills the body, not the whole card
          with its title and note, which would push the note out of the card when a grid row stretches it. */}
      <div className="min-w-0">{children}</div>
      {note && <p className="mt-3 text-xs text-muted">{note}</p>}
    </section>
  );
}

/** Section heading. `tone` is accepted for older call sites; the marker is always ink in the monochrome theme. */
export function SectionTitle({ children, sub }: { children: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="mt-8 mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 className="text-lg font-semibold">{children}</h2>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  );
}
