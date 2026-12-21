// Vending: Lux Life's smart vending machines, as one page with tabs, ported from the Happy To Deliver backend's
// Analytics › Vending page (the vending page clone kit). Everyone signed in sees every machine. Only admins see sales:
// for everyone else the Sales tab doesn't exist, its data is never loaded, and every money, order-count and
// units-sold field is removed on the server before rendering (lib/server/strip). Editors and admins can recount shelves.
import '../vending.css';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { hasRole } from '@/lib/security/roles';
import { loadSettings } from '@/lib/server/settings';
import { withoutSales } from '@/lib/server/strip';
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

export const metadata = { title: 'Vending' };

type Params = Record<string, string | string[] | undefined>;

export default async function VendingPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requirePageUser();
  const seesSales = user.role === 'ADMIN';
  const canRecount = hasRole(user.role, 'EDITOR');
  const tabs = tabsFor(seesSales);
  const s = parseState(await searchParams, tabs);
  const view = s.machine ? 'machine' : s.tab;

  const scope = (await prisma.machine.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).map((m) => m.id);
  const range = s.from && s.to ? { from: s.from, to: s.to } : { range: s.range };
  let data: Record<string, unknown> | null = null;
  let error: string | null = null;
  if (scope.length) {
    switch (view) {
      case 'machine':
        data = await machineView(s.machine!, scope);
        if (!data) error = 'That machine was not found.';
        break;
      case 'machines':
        data = await machinesView(scope);
        break;
      case 'sales':
        data = s.salesView === 'orders' ? await ordersView(scope, { ...range, status: s.status, q: s.search, page: String(s.ordersPage) }) : await salesView(scope, range);
        break;
      case 'stock':
        data = await stockView(scope);
        break;
      case 'alerts':
        data = await alertsView(scope, seesSales);
        break;
      default:
        data = await overviewView(scope, seesSales);
    }
  }
  if (data && !seesSales) data = withoutSales(view, data);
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
            {scope.length} {plural(scope.length, 'machine')}
            {lastSyncAt ? ` · synced ${ago(lastSyncAt)}` : ''}
            <LiveBadge />
          </span>
        </div>

        {error ? (
          <div className="pb-banner" role="alert">
            {error}
          </div>
        ) : scope.length === 0 ? (
          <div className="hb-card hb-empty" style={{ padding: '2rem' }}>
            The vending app has no machines yet. The first sync with Haha starts about 20 seconds after the server boots.
          </div>
        ) : data ? (
          view === 'machine' ? (
            <Machine data={data as MachineData} s={s} seesSales={seesSales} canRecount={canRecount} tz={tz} />
          ) : view === 'machines' ? (
            <Machines data={data as MachinesData} s={s} seesSales={seesSales} tz={tz} />
          ) : view === 'sales' ? (
            <Sales data={data as SalesData | OrdersData} s={s} tz={tz} />
          ) : view === 'stock' ? (
            <Stock data={data as StockData} s={s} tz={tz} canRecount={canRecount} seesSales={seesSales} email={user.email} />
          ) : view === 'alerts' ? (
            <Alerts data={data as AlertsData} s={s} tz={tz} />
          ) : (
            <Overview data={data as OverviewData} s={s} seesSales={seesSales} tz={tz} />
          )
        ) : null}

        <p className="pb-sub" style={{ marginTop: '.75rem', fontSize: '.85rem' }}>
          Synced from Haha Vending every few minutes; shelf recounts are the only thing saved here.
          {seesSales && ' Revenue is what customers paid, tax included, minus refunds, for paid orders.'} Times are {tz.replace('_', ' ')}.
        </p>
      </div>
    </LiveProvider>
  );
}
