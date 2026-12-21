// Sales removed on the server for people who don't see them (everyone but admins): no revenue, orders, units sold,
// best sellers, sales charts, order lists or prices ever reach their HTML. Ported from the clone kit's
// HasVendingDashboard::withoutSales(). What to bring on a visit stays: restockers need it.

/** Money, order counts and units-sold-per-day keys, dropped wherever they appear. */
export const SALES_KEYS = ['revenue', 'net', 'tax', 'total', 'totals', 'avgOrder', 'cost', 'costedNet', 'margin', 'price', 'refunds', 'refunded', 'subTotal', 'amount', 'todayRevenue', 'orders', 'todayOrders', 'daily', 'byHour', 'byWeekday'] as const;

const DROP_BY_VIEW: Record<string, string[]> = {
  overview: ['today', 'yesterdaySoFar', 'month', 'prevMonthSoFar', 'trend', 'topProducts', 'recent'],
  machine: ['sales', 'daily', 'byHour', 'topProducts', 'recent'],
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);
}

export function withoutSalesKeys<T>(data: T): T {
  if (Array.isArray(data)) return data.map((v) => withoutSalesKeys(v)) as T;
  if (!isPlainObject(data)) return data;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if ((SALES_KEYS as readonly string[]).includes(k)) continue;
    out[k] = withoutSalesKeys(v);
  }
  return out as T;
}

/** The view's data without sales. The Sales view has nothing left at all. */
export function withoutSales<T extends Record<string, unknown>>(view: string, data: T): T {
  if (view === 'sales') return {} as T;
  const drop = DROP_BY_VIEW[view] ?? [];
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(data).filter(([k]) => !drop.includes(k)));
  if ((view === 'overview' || view === 'machines') && Array.isArray(out.machines)) {
    out.machines = (out.machines as Record<string, unknown>[]).map((m) => Object.fromEntries(Object.entries(m).filter(([k]) => !['sales', 'todayOrders', 'lastSaleAt'].includes(k))));
  }
  return withoutSalesKeys(out) as T;
}
