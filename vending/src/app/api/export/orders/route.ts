// CSV of the orders matching the Orders page filters (one row per item, so it pivots cleanly in a spreadsheet).
import { prisma } from '@/lib/db';
import { apiUser } from '@/lib/server/auth';
import { loadSettings } from '@/lib/server/settings';
import { orderWhere, parseOrderFilters } from '@/lib/server/orders';
import { ymdIn } from '@/lib/time';
import { audit } from '@/lib/security/audit';

const MAX_ROWS = 100_000;

function cell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // keep spreadsheets from running cell text as a formula
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: Request): Promise<Response> {
  const auth = await apiUser(req, 'ADMIN'); // money: admins only
  if ('response' in auth) return auth.response;
  const { timeZone: tz } = await loadSettings();
  const url = new URL(req.url);
  const f = await parseOrderFilters(Object.fromEntries(url.searchParams), tz);
  const sales = await prisma.sale.findMany({
    where: orderWhere(f),
    orderBy: { saleAt: 'desc' },
    take: MAX_ROWS,
    include: { items: { orderBy: { line: 'asc' } }, machine: { select: { name: true, displayName: true } } },
  });
  const local = (d: Date) => d.toLocaleString('sv-SE', { timeZone: tz }).replace(' ', 'T');
  const lines = [['order_no', 'paid_at_local', 'machine_id', 'machine', 'status', 'product_id', 'product', 'quantity', 'unit_price', 'item_tax', 'item_subtotal', 'item_refunded', 'order_total', 'order_tax', 'order_refunded'].join(',')];
  for (const s of sales) {
    const items = s.items.length ? s.items : [null];
    for (const i of items) {
      lines.push(
        [s.id, local(s.saleAt), s.machineId, s.machine.displayName || s.machine.name, s.status, i?.productId, i?.productName, i?.quantity, i?.price, i?.tax, i?.subTotal, i ? (i.isRefund ? 'yes' : 'no') : '', s.total, s.tax, s.refunded]
          .map(cell)
          .join(','),
      );
    }
  }
  await audit({ userId: auth.user.userId, email: auth.user.email, action: 'export.orders', details: { rows: lines.length - 1, from: f.range.from, to: f.range.to } });
  return new Response(lines.join('\r\n') + '\r\n', {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="orders-${f.range.from}-to-${f.range.to}-${ymdIn(new Date(), tz)}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
