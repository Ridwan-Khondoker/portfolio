// Money removed on the server for everyone but admins (signed-in viewers and editors, and the public view): no
// revenue, totals, tax, prices, costs or margins ever reach their HTML. Activity stays: order counts, units sold and
// the charts of them. The same idea as the clone kit's withoutSales(), narrowed to money.

/** Money keys, dropped wherever they appear. */
export const MONEY_KEYS = ['revenue', 'net', 'tax', 'total', 'avgOrder', 'cost', 'costedNet', 'margin', 'price', 'refunds', 'refunded', 'subTotal', 'amount', 'todayRevenue'] as const;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);
}

export function withoutMoney<T>(data: T): T {
  if (Array.isArray(data)) return data.map((v) => withoutMoney(v)) as T;
  if (!isPlainObject(data)) return data;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if ((MONEY_KEYS as readonly string[]).includes(k)) continue;
    out[k] = withoutMoney(v);
  }
  return out as T;
}
