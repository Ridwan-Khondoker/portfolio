// The page's state lives in the URL, as the kit's Livewire #[Url] properties did, so a link reopens the same view.
// The URL is not trusted: every value is checked against its allowed list (kit rule 3).
import { isYmd } from '@/lib/time';

export type Tab = 'overview' | 'machines' | 'sales' | 'stock' | 'alerts';

export const TABS: Record<Tab, string> = { overview: 'Today', machines: 'Machines', sales: 'Sales', stock: 'Stock & restocks', alerts: 'Alerts' };
export const RANGE_KEYS = ['today', '7d', '30d', '90d', 'ytd', 'all'] as const;
export const RANGE_LABELS: Record<string, string> = { today: 'Today', '7d': '7 days', '30d': '30 days', '90d': '90 days', ytd: 'Year to date', all: 'All time' };
export const STATUSES = ['paid', 'problems', 'all'] as const;

export type VState = {
  tab: Tab;
  machine: string | null;
  range: string;
  from: string | null;
  to: string | null;
  salesView: 'sales' | 'orders';
  status: string;
  search: string;
  ordersPage: number;
  alertsView: 'open' | 'resolved';
  stockMachine: string | null;
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;
type Params = Record<string, string | string[] | undefined>;
const one = (p: Params, k: string) => {
  const v = p[k];
  return Array.isArray(v) ? v[0] : v;
};

/** The tabs this person has: Sales is for those who see sales (admins). */
export function tabsFor(seesSales: boolean): Tab[] {
  return (Object.keys(TABS) as Tab[]).filter((t) => t !== 'sales' || seesSales);
}

export function parseState(p: Params, tabs: Tab[]): VState {
  const tab = one(p, 'tab') as Tab;
  const from = one(p, 'from');
  const to = one(p, 'to');
  const range = one(p, 'range') ?? '30d';
  const page = Number.parseInt(one(p, 'ordersPage') ?? '1', 10);
  const machine = one(p, 'machine');
  const stockMachine = one(p, 'stockMachine');
  const custom = isYmd(from) && isYmd(to) && from <= to;
  return {
    tab: tabs.includes(tab) ? tab : 'overview',
    machine: machine && ID.test(machine) ? machine : null,
    range: (RANGE_KEYS as readonly string[]).includes(range) ? range : '30d',
    from: custom ? from! : null,
    to: custom ? to! : null,
    salesView: one(p, 'salesView') === 'orders' ? 'orders' : 'sales',
    status: (STATUSES as readonly string[]).includes(one(p, 'status') ?? '') ? one(p, 'status')! : 'paid',
    search: (one(p, 'search') ?? '').trim().slice(0, 100),
    ordersPage: Number.isFinite(page) ? Math.max(1, Math.min(1000, page)) : 1,
    alertsView: one(p, 'alertsView') === 'resolved' ? 'resolved' : 'open',
    stockMachine: stockMachine && ID.test(stockMachine) ? stockMachine : null,
  };
}

/** The URL for the current view with some state changed (defaults are left out). */
export function href(s: VState, patch: Partial<VState> = {}): string {
  const n = { ...s, ...patch };
  const q = new URLSearchParams();
  if (n.tab !== 'overview') q.set('tab', n.tab);
  if (n.machine) q.set('machine', n.machine);
  if (n.from && n.to) {
    q.set('from', n.from);
    q.set('to', n.to);
  } else if (n.range !== '30d') q.set('range', n.range);
  if (n.salesView !== 'sales') q.set('salesView', n.salesView);
  if (n.status !== 'paid') q.set('status', n.status);
  if (n.search) q.set('search', n.search);
  if (n.ordersPage > 1) q.set('ordersPage', String(n.ordersPage));
  if (n.alertsView !== 'open') q.set('alertsView', n.alertsView);
  if (n.stockMachine) q.set('stockMachine', n.stockMachine);
  const str = q.toString();
  return str ? `/?${str}` : '/';
}

/** The kit's actions as URL changes. */
export const go = {
  tab: (s: VState, tab: Tab) => href(s, { tab, machine: null }),
  machine: (s: VState, id: string) => href(s, { machine: id }),
  back: (s: VState) => href(s, { machine: null }),
  stock: (s: VState, id: string) => href(s, { tab: 'stock', machine: null, stockMachine: id }),
  range: (s: VState, range: string) => href(s, { range, from: null, to: null, ordersPage: 1 }),
};
