import Link from 'next/link';
import type { ReactNode } from 'react';

export type Stat = { label: string; value: string; sub?: string; href?: string; tone?: 'muted' | 'text' };

/** A calm grid of labelled figures (the dashboard's secondary numbers, with their notes). */
export function StatList({ items, cols }: { items: Stat[]; cols: string }) {
  return (
    <dl data-stagger className={`grid gap-x-6 gap-y-5 ${cols}`}>
      {items.map((s) => (
        <div key={s.label} className="min-w-0">
          <dt className="text-[12px] font-medium text-muted">
            {s.href ? (
              <Link href={s.href} className="inline-flex items-center gap-1 hover:text-ink">
                {s.label}
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M7 17L17 7M9 7h8v8" />
                </svg>
              </Link>
            ) : (
              s.label
            )}
          </dt>
          <dd
            className={`tabular mt-1 ${s.tone === 'text' ? 'text-[15px] leading-snug font-semibold text-ink' : s.tone === 'muted' ? 'text-[20px] leading-tight font-medium text-muted' : 'text-[20px] leading-tight font-medium tracking-[-0.02em] text-ink'}`}
          >
            {s.value}
          </dd>
          {s.sub && <dd className="mt-1 text-[11.5px] leading-snug text-muted">{s.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** A list row: a link when there is somewhere to go, plain otherwise (the sample dashboard has no pages behind it). */
function RowLink({ href, children }: { href?: string; children: ReactNode }) {
  const cls = 'flex items-center gap-3 rounded-[12px] px-2 py-2';
  return href ? (
    <Link href={href} className={`${cls} hover:bg-line-soft`}>
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
  );
}

export type DueItem = { id: string; title: string; detail: string; days: number; href?: string };

function daysBadge(days: number) {
  if (days < 0) return { text: `${-days}d late`, alert: true };
  if (days === 0) return { text: 'Today', alert: true };
  return { text: days === 1 ? '1 day' : `${days} days`, alert: days <= 7 };
}

export function DueSoon({ items }: { items: DueItem[] }) {
  if (!items.length) return <EmptyLine>Nothing is due soon. Renewal dates and payment due dates show up here.</EmptyLine>;
  return (
    <ul data-stagger className="-mx-2 grid grid-cols-1">
      {items.map((it) => {
        const b = daysBadge(it.days);
        return (
          <li key={it.id}>
            <RowLink href={it.href}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink">{it.title}</p>
                <p className="truncate text-[12px] text-muted">{it.detail}</p>
              </div>
              <span className={`tabular shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${b.alert ? 'bg-danger-soft text-danger' : 'bg-line-soft text-body'}`}>{b.text}</span>
            </RowLink>
          </li>
        );
      })}
    </ul>
  );
}

export type ActivityItem = { id: string; who: string; initials: string; text: string; when: string; whenIso: string; href?: string };

export function Activity({ items }: { items: ActivityItem[] }) {
  if (!items.length) return <EmptyLine>No imports or syncs yet. They appear here as soon as someone uploads or a sheet syncs.</EmptyLine>;
  return (
    <ul data-stagger className="-mx-2 grid grid-cols-1">
      {items.map((a) => (
        <li key={a.id}>
          <RowLink href={a.href}>
            <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-line-soft text-[11px] font-bold text-ink">
              {a.initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-ink">
                <span className="font-semibold">{a.who}</span>
              </p>
              <p className="truncate text-[12px] text-muted" title={a.text}>
                {a.text}
              </p>
            </div>
            <time dateTime={a.whenIso} className="shrink-0 text-[11.5px] text-muted">
              {a.when}
            </time>
          </RowLink>
        </li>
      ))}
    </ul>
  );
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="flex h-full min-h-[96px] items-center text-[13px] text-muted">{children}</p>;
}

export function WidgetError({ what }: { what: string }) {
  return (
    <div role="alert" className="flex h-full min-h-[96px] items-center gap-2 text-[13px] text-danger">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M12 8v5M12 16.5v.5M10.3 3.9L2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      </svg>
      {what} could not be loaded. Reload the page to try again.
    </div>
  );
}
