// What the public landing page shows: live, anonymised numbers and one machine's cooler, with no money. Built from the
// same views as the dashboard and passed through the same filters (withoutMoney, then anonymize), and computed at most
// once a minute for everyone.
import { anonymize, publicAliases } from './anonymize';
import { visibleMachines } from './access';
import { loadSettings } from './settings';
import { withoutMoney } from './strip';
import { overviewView } from './views';

export type LandingItem = { productId: string; name: string; image: string | null; stock: number; par: number; slots: number; daily?: number; source?: string; countedAt?: string | null };
export type LandingSlot = { rack: string; row: number; col: number; productId: string | null; name: string | null; image: string | null };

export type LandingData = {
  company: string;
  timeZone: string;
  stats: { machines: number; online: number; ordersToday: number; unitsToday: number; ordersWeek: number; ordersMonth: number; unitsMonth: number };
  /** Best sellers over the last 7 days, by units (no money). */
  top: { name: string; image: string | null; units: number }[];
  /** Product photos for the hero's shelves, best sellers first. */
  products: { name: string; image: string }[];
  /** One machine as the dashboard shows it (the best-stocked one), and the last 14 days of orders. */
  preview: { machine: { id: string; name: string; isOnline: boolean }; items: LandingItem[]; slots: LandingSlot[]; trend: { day: string; orders: number }[] } | null;
};

let cache: { at: number; data: LandingData } | null = null;

export async function landingData(): Promise<LandingData> {
  if (cache && Date.now() - cache.at < 60_000) return cache.data;
  const [settings, scope, aliases] = await Promise.all([loadSettings(), visibleMachines(null), publicAliases()]);
  const pub = <T,>(v: T): T => anonymize(withoutMoney(v), aliases);

  const first = pub(await overviewView(scope, false, false));
  // Show off the machine with the most products in good shape (fewest empty, low or uncounted).
  const share = (h: { ok: number; products: number }) => (h.products ? h.ok / h.products : 0);
  const best = [...first.machines].sort((a, b) => share(b.stock) - share(a.stock))[0] ?? null;
  const o = best ? pub(await overviewView(scope, false, aliases.toReal.get(best.id) ?? null)) : first;

  const items = (o.cooler?.items ?? []) as unknown as (LandingItem & { daily: number })[];
  const seen = new Set<string>();
  const products: LandingData['products'] = [];
  for (const p of [...o.topProducts, ...[...items].sort((a, b) => (b.daily ?? 0) - (a.daily ?? 0))]) {
    if (!p.image || seen.has(p.image)) continue;
    seen.add(p.image);
    products.push({ name: p.name, image: p.image });
  }
  const sel = o.machines.find((m) => m.id === o.cooler?.machineId);

  const data: LandingData = {
    company: settings.companyName,
    timeZone: settings.timeZone,
    stats: {
      machines: o.machines.length,
      online: o.machines.filter((m) => m.isOnline).length,
      ordersToday: o.today.orders,
      unitsToday: o.today.units,
      ordersWeek: o.trend.slice(-7).reduce((a, t) => a + t.orders, 0),
      ordersMonth: o.month.orders,
      unitsMonth: o.month.units,
    },
    products: products.slice(0, 20),
    top: [...o.topProducts]
      .sort((a, b) => b.units - a.units)
      .slice(0, 5)
      .map((p) => ({ name: p.name, image: p.image, units: p.units })),
    preview:
      o.cooler && sel
        ? {
            machine: { id: sel.id, name: sel.name, isOnline: sel.isOnline },
            items: JSON.parse(JSON.stringify(o.cooler.items)) as LandingItem[],
            slots: o.cooler.slots as LandingSlot[],
            trend: o.trend.map((t) => ({ day: t.day, orders: t.orders })),
          }
        : null,
  };
  cache = { at: Date.now(), data };
  return data;
}
