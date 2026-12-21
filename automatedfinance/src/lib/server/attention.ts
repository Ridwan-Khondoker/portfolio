// "Needs you": the things that need a person's decision, read from the same rules the report pages use.
// Company-wide parts are computed once per data generation (src/lib/server/cache.ts); role-specific parts
// (import previews, held syncs) are cheap queries per request and only reach Editors and Admins.
import { prisma } from '@/lib/db';
import { hasRole } from '@/lib/security/roles';
import { flagKey } from '@/lib/finance/derive';
import { runChecks } from '@/lib/finance/reconciliation';
import { fmtUsd } from '@/lib/money';
import { daysBetween } from '@/lib/months';
import type { Role } from '@prisma/client';
import { cached } from './cache';
import { cachedState, loadChecks, loadSheetSnapshots } from './state';

export interface AttentionItem {
  id: string;
  kind: 'overdue' | 'flags' | 'issues' | 'reconciliation' | 'batch' | 'sync';
  tone: 'alert' | 'info';
  title: string;
  detail: string;
  href: string;
  cta: string;
  /** Present for an overdue payment an Editor can settle from the dashboard; `undo` restores the stored status. */
  markPaid?: { key: string; dueDate: string | null; note: string | null; undoStatus: string };
}

const MAX_OVERDUE = 4;

async function companyItems() {
  return cached('attention', async () => {
    const [state, resolutions, openIssues, checks, sheets] = await Promise.all([
      cachedState(),
      prisma.flagResolution.findMany({ select: { flagKey: true } }),
      prisma.issueLogItem.count({ where: { resolved: false } }),
      loadChecks(),
      loadSheetSnapshots(),
    ]);
    const asOf = state.settings.asOf;

    const overdue = state.rows
      .filter((r) => r.counted && r.status === 'Overdue')
      .sort((a, b) => (b.amountUsd?.toNumber() ?? 0) - (a.amountUsd?.toNumber() ?? 0));

    const resolved = new Set(resolutions.map((r) => r.flagKey));
    const byType = new Map<string, number>();
    let openFlags = 0;
    for (const r of state.rows)
      for (const f of r.flags) {
        if (resolved.has(flagKey(r, f))) continue;
        openFlags++;
        const t = f.replace(/\s*[(“].*$/, '');
        byType.set(t, (byType.get(t) ?? 0) + 1);
      }

    const results = runChecks({ checks, rows: state.rows, revenue: state.revenue, sheets });
    const failing = results.filter((r) => r.status === 'CHECK');

    return {
      asOf,
      overdue: overdue.map((r) => ({
        key: r.key,
        label: r.vendor || r.description || r.item || r.category,
        department: r.department ?? 'Shared / Unassigned',
        amount: r.amountUsd?.toNumber() ?? 0,
        dueDate: r.dueDate,
        storedStatus: r.storedStatus,
        storedNote: state.statuses.get(r.key)?.note ?? null,
      })),
      openFlags,
      flagTypes: [...byType.entries()].sort((a, b) => b[1] - a[1]),
      openIssues,
      failing: failing.map((r) => r.name),
    };
  });
}

export async function loadAttention(role: Role): Promise<AttentionItem[]> {
  const editor = hasRole(role, 'EDITOR');
  const admin = hasRole(role, 'ADMIN');
  const [core, batches, failedSync] = await Promise.all([
    companyItems(),
    editor
      ? prisma.importBatch.findMany({
          where: { status: { in: ['PREVIEW', 'HELD'] } },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { id: true, status: true, label: true, origin: true, heldReason: true },
        })
      : Promise.resolve([]),
    editor ? prisma.googleSheetSource.findMany({ where: { enabled: true, lastStatus: 'Failed' }, select: { id: true, label: true, lastMessage: true } }) : Promise.resolve([]),
  ]);

  const items: AttentionItem[] = [];

  for (const o of core.overdue.slice(0, MAX_OVERDUE)) {
    const late = o.dueDate ? daysBetween(o.dueDate, core.asOf) : null;
    items.push({
      id: `overdue:${o.key}`,
      kind: 'overdue',
      tone: 'alert',
      title: `${o.label} · ${fmtUsd(o.amount)}`,
      detail: `${o.department}${late !== null ? ` · ${late === 1 ? '1 day' : `${late} days`} past due` : ' · overdue'}`,
      href: `/transactions?status=Overdue`,
      cta: 'View',
      ...(editor ? { markPaid: { key: o.key, dueDate: o.dueDate, note: o.storedNote, undoStatus: o.storedStatus } } : {}),
    });
  }
  if (core.overdue.length > MAX_OVERDUE) {
    const rest = core.overdue.length - MAX_OVERDUE;
    items.push({
      id: 'overdue:more',
      kind: 'overdue',
      tone: 'alert',
      title: `${rest} more overdue ${rest === 1 ? 'payment' : 'payments'}`,
      detail: `${fmtUsd(core.overdue.slice(MAX_OVERDUE).reduce((a, o) => a + o.amount, 0))} in total`,
      href: '/transactions?status=Overdue',
      cta: 'View all',
    });
  }

  for (const b of batches)
    items.push({
      id: `batch:${b.id}`,
      kind: 'batch',
      tone: b.status === 'HELD' ? 'alert' : 'info',
      title: b.status === 'HELD' ? `Sync held for review: ${b.label}` : `Import waiting for review: ${b.label}`,
      detail: b.status === 'HELD' ? (b.heldReason ?? 'Held for review.') : 'Nothing changes until it is committed.',
      href: `/upload/${b.id}`,
      cta: 'Review',
    });

  for (const s of failedSync)
    items.push({ id: `sync:${s.id}`, kind: 'sync', tone: 'alert', title: `Google sync failed: ${s.label}`, detail: s.lastMessage ?? 'See Upload & sync.', href: '/upload', cta: 'Open' });

  if (core.failing.length)
    items.push({
      id: 'reconciliation',
      kind: 'reconciliation',
      tone: 'alert',
      title: `${core.failing.length} reconciliation ${core.failing.length === 1 ? 'check does' : 'checks do'} not tie out`,
      detail: core.failing.slice(0, 2).join(', ') + (core.failing.length > 2 ? ', …' : ''),
      href: '/reconciliation',
      cta: admin ? 'Review' : 'View',
    });

  if (core.openFlags)
    items.push({
      id: 'flags',
      kind: 'flags',
      tone: 'info',
      title: `${core.openFlags.toLocaleString()} data-quality ${core.openFlags === 1 ? 'flag' : 'flags'} open`,
      detail: core.flagTypes
        .slice(0, 2)
        .map(([t, n]) => `${n} ${t.toLowerCase()}`)
        .join(' · '),
      href: '/quality',
      cta: admin ? 'Review' : 'View',
    });

  if (core.openIssues)
    items.push({
      id: 'issues',
      kind: 'issues',
      tone: 'info',
      title: `${core.openIssues} open ${core.openIssues === 1 ? 'item' : 'items'} in the issues log`,
      detail: 'Notes carried over from the source workbook.',
      href: '/quality',
      cta: admin ? 'Review' : 'View',
    });

  return items;
}
