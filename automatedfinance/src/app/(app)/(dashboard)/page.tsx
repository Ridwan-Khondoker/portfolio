import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { hasRole } from '@/lib/security/roles';
import { cachedRecurring, cachedState, loadBudgets } from '@/lib/server/state';
import type { SearchParams } from '@/lib/server/filters';
import { loadAttention } from '@/lib/server/attention';
import { loadPageMeta } from '@/lib/server/meta';
import { resolveOrder } from '@/lib/dashboard/widgets';
import { loadDashboardOrder } from '@/lib/server/dashboard-layout';
import { ZERO } from '@/lib/money';
import { Alert } from '@/components/ui/Field';
import { StatusChips } from '@/components/shell/StatusChips';
import { DashboardView, type Loaded } from '@/components/dashboard/DashboardView';
import type { ActivityItem } from '@/components/dashboard/Lists';

export const metadata = { title: 'Dashboard' };

/** A failing secondary widget shows its own error state instead of taking the dashboard down. */
async function safe<T>(what: string, p: Promise<T>): Promise<Loaded<T>> {
  try {
    return await p;
  } catch (err) {
    console.error(`[dashboard] ${what}:`, err instanceof Error ? err.message : err);
    return { error: what };
  }
}

function ago(d: Date): string {
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86_400) return `${Math.round(s / 86_400)} d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
}

async function loadActivity(): Promise<ActivityItem[]> {
  const batches = await prisma.importBatch.findMany({
    where: { status: { in: ['COMMITTED', 'ROLLED_BACK', 'PREVIEW', 'HELD'] } },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: { id: true, status: true, origin: true, label: true, createdAt: true, createdById: true, committedAt: true, committedById: true, rolledBackAt: true, rolledBackById: true },
  });
  const ids = [...new Set(batches.flatMap((b) => [b.createdById, b.committedById, b.rolledBackById]).filter((v): v is string => !!v))];
  const users = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u]));
  const origin = { UPLOAD: 'an upload', GOOGLE_SYNC: 'a Google sync', MANUAL: 'a manual entry', SEED: 'the first-time setup' } as const;
  return batches
    .map((b) => {
      const at = b.rolledBackAt ?? b.committedAt ?? b.createdAt;
      const actorId = b.rolledBackById ?? b.committedById ?? b.createdById;
      const u = actorId ? users.get(actorId) : undefined;
      const who = u ? u.name || u.email.split('@')[0]! : b.origin === 'GOOGLE_SYNC' ? 'Google sync' : 'System';
      const initials = who
        .split(/[\s@.]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join('');
      const text =
        b.status === 'ROLLED_BACK'
          ? `Rolled back ${origin[b.origin]}: ${b.label}`
          : b.status === 'COMMITTED'
            ? `Committed ${origin[b.origin]}: ${b.label}`
            : b.status === 'HELD'
              ? `Sync held for review: ${b.label}`
              : `Started an import (waiting for review): ${b.label}`;
      return { id: b.id, who, initials, text, when: ago(at), whenIso: at.toISOString(), at: at.getTime(), href: `/upload/${b.id}` };
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 6)
    .map(({ at: _at, ...rest }) => rest);
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePageUser();
  const params = await searchParams;
  const state = await cachedState();
  const { ref, settings, rows, app } = state;
  const editor = hasRole(user.role, 'EDITOR');

  const [recurring, budgets, meta, attention, activity, layout] = await Promise.all([
    cachedRecurring(ref.departments),
    loadBudgets(),
    loadPageMeta(),
    safe('Needs you', loadAttention(user.role)),
    editor ? safe('Recent activity', loadActivity()) : Promise.resolve([] as ActivityItem[]),
    // A missing or unreadable saved layout falls back to the default arrangement.
    loadDashboardOrder(user.userId, user.role).catch((err) => {
      console.error('[dashboard] layout:', err instanceof Error ? err.message : err);
      return { order: resolveOrder(null, user.role), saved: false };
    }),
  ]);

  return (
    <DashboardView
      data={{
        rows,
        revenue: state.revenue,
        ref,
        settings,
        domainAlertDays: Number(app.domainAlertDays) || 60,
        subscriptionsMonthly: recurring.totalMonthlyDec ?? ZERO,
        domains: recurring.domains,
        budgets,
        attention,
        activity,
      }}
      params={params}
      firstName={user.name?.trim().split(/\s+/)[0] ?? null}
      chips={<StatusChips {...meta.chips} />}
      order={layout.order}
      defaultOrder={resolveOrder(null, user.role)}
      notice={
        params.denied && (
          <div className="mb-4">
            <Alert tone="warn">Your role does not have access to that page.</Alert>
          </div>
        )
      }
    />
  );
}
