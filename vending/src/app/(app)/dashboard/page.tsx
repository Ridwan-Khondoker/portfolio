// The dashboard: Lux Life's smart vending machines, as one page with tabs, ported from the Happy To Deliver backend's
// Analytics › Vending page (the vending page clone kit). It is public, as the landing page's live demo: signed out,
// machines and people are anonymised (lib/server/anonymize) and there is no money. Signed in, staff see every machine
// and a host business's people only their own (lib/server/access). Only admins see money (prices, costs, revenue,
// totals): for everyone else it is removed on the server before rendering (lib/server/strip). Order counts, units sold
// and their charts are for everyone. Staff editors and admins can recount shelves.
import '../../vending.css';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { currentUser } from '@/lib/server/auth';
import { hasRole } from '@/lib/security/roles';
import { isStaff, visibleMachines } from '@/lib/server/access';
import { loadSettings } from '@/lib/server/settings';
import { withoutMoney } from '@/lib/server/strip';
import { anonymize, publicAliases } from '@/lib/server/anonymize';
import { alertsView, machineView, machinesView, ordersView, overviewView, salesView, stockView } from '@/lib/server/views';
import type { AlertsData, MachineData, MachinesData, OrdersData, OverviewData, SalesData, StockData } from '@/lib/server/views';
import { Alerts } from '@/components/vending/Alerts';
import { Machine } from '@/components/vending/Machine';
import { Machines } from '@/components/vending/Machines';
import { Overview } from '@/components/vending/Overview';
import { Sales } from '@/components/vending/Sales';
import { Stock } from '@/components/vending/Stock';
import { LiveBadge, LiveProvider } from '@/components/vending/Live';
import { ago, plural } from '@/components/vending/format';
import { TABS, go, parseState, tabsFor } from '@/components/vending/state';

export const metadata = { title: 'Dashboard' };

type Params = Record<string, string | string[] | undefined>;

const publicCache = new Map<string, { at: number; data: Record<string, unknown> | null }>();

export default async function VendingPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await currentUser();
  const isPublic = !user;
  const money = user?.role === 'ADMIN';
  const staff = isStaff(user);
  const canRecount = staff && hasRole(user!.role, 'EDITOR');
  const tabs = tabsFor();
  const s = parseState(await searchParams, tabs);
  const view = s.machine ? 'machine' : s.tab;

  // Signed out, machines are addressed by their public alias (M1…); map it back to the real one for the queries.
  const aliases = isPublic ? await publicAliases() : null;
  const real = (id: string | null) => (id && aliases ? (aliases.toReal.get(id) ?? '\u0000') : id);
  const machineId = real(s.machine);

  const scope = await visibleMachines(user);
  const business = user?.businessId ? await prisma.business.findUnique({ where: { id: user.businessId }, select: { name: true } }) : null;
  const range = s.from && s.to ? { from: s.from, to: s.to } : { range: s.range };
  const load = async (): Promise<Record<string, unknown> | null> => {
    switch (view) {
      case 'machine':
        return machineView(machineId!, scope);
      case 'machines':
        return machinesView(scope);
      case 'sales':
        return s.salesView === 'orders' ? ordersView(scope, { ...range, status: s.status, q: s.search, page: String(s.ordersPage) }) : salesView(scope, range);
      case 'stock':
        return stockView(scope);
      case 'alerts':
        return alertsView(scope, staff);
      default:
        return overviewView(scope, staff, real(s.stockMachine));
    }
  };
  let data: Record<string, unknown> | null = null;
  if (scope.length) {
    if (isPublic) {
      // The same public view for everyone, so it's computed at most once a minute per address.
      const key = JSON.stringify({ view, machineId, s: { ...s, machine: null } });
      const hit = publicCache.get(key);
      if (hit && Date.now() - hit.at < 60_000) data = hit.data;
      else {
        const raw = await load();
        data = raw ? anonymize(withoutMoney(raw), aliases!) : null;
        publicCache.set(key, { at: Date.now(), data });
        if (publicCache.size > 500) publicCache.delete(publicCache.keys().next().value!);
      }
    } else {
      data = await load();
      if (data && !money) data = withoutMoney(data);
    }
  }
  const error = scope.length && view === 'machine' && !data ? 'That machine was not found.' : null;
  const tz = (data?.timeZone as string | undefined) ?? (await loadSettings()).timeZone;
  const lastSyncAt = data?.lastSyncAt as Date | null | undefined;

  return (
    <LiveProvider enabled>
      <div className="hb-page pb-page">
        <div className="hb-bar vd-tabs">
          <div className="hb-seg" role="tablist" aria-label="Vending">
            {tabs.map((t) => (
              <Link key={t} role="tab" href={go.tab(s, t)} aria-selected={s.tab === t && view !== 'machine'} aria-pressed={s.tab === t}>
                {TABS[t]}
              </Link>
            ))}
          </div>
          <span className="pb-sub" style={{ fontSize: '.85rem' }}>
            {business ? `${business.name} · ` : ''}
            {scope.length} {plural(scope.length, 'machine')}
            {lastSyncAt ? ` · synced ${ago(lastSyncAt)}` : ''}
            <LiveBadge />
          </span>
        </div>

        {isPublic && (
          <div className="hb-card vd-section" role="note" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '.75rem' }}>
            <span className="pb-sub" style={{ fontSize: '.9rem' }}>
              <strong style={{ color: 'var(--hb-ink)' }}>Public view.</strong> Machine names and locations, people, prices, costs and sales totals are hidden.
            </span>
            <Link className="hb-btn" href="/login">
              Sign in for the full dashboard
            </Link>
          </div>
        )}

        {error ? (
          <div className="pb-banner" role="alert">
            {error}
          </div>
        ) : scope.length === 0 ? (
          <div className="hb-card hb-empty" style={{ padding: '2rem' }}>
            {user?.businessId
              ? 'No machines are linked to your business yet. We will add them here once your machine is in place.'
              : 'The vending app has no machines yet. The first sync with Haha starts about 20 seconds after the server boots.'}
          </div>
        ) : data ? (
          view === 'machine' ? (
            <Machine data={data as MachineData} s={s} money={money} canRecount={canRecount} tz={tz} />
          ) : view === 'machines' ? (
            <Machines data={data as MachinesData} s={s} money={money} tz={tz} />
          ) : view === 'sales' ? (
            <Sales data={data as SalesData | OrdersData} s={s} money={money} tz={tz} />
          ) : view === 'stock' ? (
            <Stock data={data as StockData} s={s} tz={tz} canRecount={canRecount} email={user?.email ?? ''} />
          ) : view === 'alerts' ? (
            <Alerts data={data as AlertsData} s={s} tz={tz} />
          ) : (
            <Overview data={data as OverviewData} s={s} money={money} tz={tz} />
          )
        ) : null}

        <p className="pb-sub" style={{ marginTop: '.75rem', fontSize: '.85rem' }}>
          Synced from Haha Vending every few minutes; shelf recounts are the only thing saved here.
          {money && ' Revenue is what customers paid, tax included, minus refunds, for paid orders.'} Times are {tz.replace('_', ' ')}.
        </p>
      </div>
    </LiveProvider>
  );
}
