import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { hasRole } from '@/lib/security/roles';
import { loadSettings } from '@/lib/server/settings';
import { channelsConfigured } from '@/lib/server/notify';
import { TYPE_LABEL } from '@/lib/server/alerts';
import { sp, type SearchParams } from '@/lib/server/params';
import { ago, duration, fmtDateTime } from '@/lib/time';
import { ActionForm, Submit } from '@/components/ui/ActionForm';
import { Alert as Notice } from '@/components/ui/Field';
import { Empty, PageHead, SeverityBadge } from '@/components/vend';
import { acknowledgeAction } from './actions';

export const metadata = { title: 'Alerts' };

export default async function AlertsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePageUser();
  const canEdit = hasRole(user.role, 'EDITOR');
  const params = await searchParams;
  const tab = sp(params, 'tab') === 'resolved' ? 'resolved' : 'open';
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const channels = channelsConfigured(settings);
  const [open, resolved] = await Promise.all([
    prisma.alert.findMany({ where: { resolvedAt: null }, orderBy: [{ severity: 'asc' }, { openedAt: 'desc' }] }),
    prisma.alert.findMany({ where: { resolvedAt: { not: null } }, orderBy: { resolvedAt: 'desc' }, take: 100 }),
  ]);
  const list = tab === 'open' ? open : resolved;
  const now = Date.now();

  return (
    <div>
      <PageHead title="Alerts" sub="Checked every minute after each Haha sync. Alerts close on their own when the problem clears." />
      {!channels.email && !channels.chat && (
        <div className="mb-4">
          <Notice tone="warn">
            Alerts only show here for now: no email or Slack channel is connected.{' '}
            {hasRole(user.role, 'ADMIN') ? (
              <Link href="/settings#notifications" className="font-semibold underline">
                Set up notifications
              </Link>
            ) : (
              'Ask an admin to set up notifications.'
            )}
          </Notice>
        </div>
      )}
      <div role="tablist" className="mb-4 flex gap-1 rounded-xl border border-line bg-paper p-1 text-[13px] sm:w-fit">
        {(['open', 'resolved'] as const).map((t) => (
          <Link key={t} role="tab" aria-selected={tab === t} href={`/alerts?tab=${t}`} className={`rounded-lg px-3 py-1.5 font-medium ${tab === t ? 'bg-ink text-white' : 'text-body hover:bg-line-soft'}`}>
            {t === 'open' ? `Open (${open.length})` : 'Resolved'}
          </Link>
        ))}
      </div>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((a) => {
            const items = ((a.data as { items?: { name: string; stock: number; par?: number }[] } | null)?.items ?? []).slice(0, 40);
            return (
              <li key={a.id} className={`rounded-xl border bg-paper p-4 ${a.severity === 'CRITICAL' && !a.resolvedAt ? 'border-[#fecaca]' : 'border-line'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={a.severity} />
                      <span className="text-[12px] text-muted">{TYPE_LABEL[a.type as keyof typeof TYPE_LABEL] ?? a.type}</span>
                      {a.acknowledgedAt && !a.resolvedAt && <span className="text-[12px] text-signal">· Being handled by {a.acknowledgedBy}</span>}
                    </div>
                    <p className="mt-1 font-semibold text-ink">
                      {a.machineId ? (
                        <Link href={`/machines/${encodeURIComponent(a.machineId)}`} className="hover:underline">
                          {a.title}
                        </Link>
                      ) : (
                        a.title
                      )}
                    </p>
                    {a.detail && <p className="mt-1 text-[13px] text-body">{a.detail}</p>}
                    {items.length > 0 && (
                      <details className="mt-2 text-[12.5px]">
                        <summary className="cursor-pointer text-amber-strong">Show {items.length} product{items.length === 1 ? '' : 's'}</summary>
                        <ul className="mt-1.5 grid gap-x-6 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">
                          {items.map((i) => (
                            <li key={i.name} className="flex justify-between gap-2 border-b border-line-soft py-0.5">
                              <span className="truncate">{i.name}</span>
                              <span className="tabular text-muted">{i.stock}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <p className="mt-2 text-[12px] text-muted">
                      Opened {fmtDateTime(a.openedAt, tz)}
                      {a.resolvedAt ? ` · resolved ${fmtDateTime(a.resolvedAt, tz)} after ${duration(a.resolvedAt.getTime() - a.openedAt.getTime())}` : ` · ${ago(a.openedAt)} · still true at ${fmtDateTime(a.lastSeenAt, tz)}`}
                      {a.notifiedAt ? ' · notified' : ''}
                      {a.notifyError ? ` · notification failed: ${a.notifyError}` : ''}
                    </p>
                  </div>
                  {canEdit && !a.resolvedAt && (
                    <ActionForm action={acknowledgeAction}>
                      <input type="hidden" name="alertId" value={a.id} />
                      <Submit variant={a.acknowledgedAt ? 'link' : 'ghost'} size="sm">
                        {a.acknowledgedAt ? 'Not handled' : "I'm on it"}
                      </Submit>
                    </ActionForm>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>{tab === 'open' ? 'No open alerts. Everything looks fine.' : 'Nothing resolved yet.'}</Empty>
      )}
      <p className="mt-4 text-[12px] text-muted">
        Rules: offline for {settings.rules.offlineMinutes}+ min · stock at or below par (default {settings.rules.defaultPar}) · no restock for {settings.rules.restockDays} days · no sales for {settings.rules.noSalesHours}+ h and 4× the machine&apos;s usual gap · failed payments · sync failures. Updated {ago(new Date(now))}.
      </p>
    </div>
  );
}
