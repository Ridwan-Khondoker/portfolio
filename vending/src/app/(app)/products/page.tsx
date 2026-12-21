import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { hasRole } from '@/lib/security/roles';
import { loadSettings, productImageUrl } from '@/lib/server/settings';
import { parseRange, products as salesByProduct } from '@/lib/server/analytics';
import { sp, type SearchParams } from '@/lib/server/params';
import { fmtInt, fmtPct, fmtUsd } from '@/lib/time';
import { inputClass } from '@/components/ui/Field';
import { buttonClass } from '@/components/ui/Button';
import { Empty, PageHead, ProductThumb, RangeBar, rowCls, tableWrap, td, th } from '@/components/vend';
import { ParForm } from './ParForm';

export const metadata = { title: 'Products' };

const SORTS = { revenue: 'Revenue', units: 'Units', margin: 'Margin', name: 'Name' } as const;
type Sort = keyof typeof SORTS;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePageUser('ADMIN');
  const canEdit = hasRole(user.role, 'ADMIN');
  const params = await searchParams;
  const settings = await loadSettings();
  const range = await parseRange(params, settings.timeZone, '30d');
  const q = (sp(params, 'q') || '').trim().toLowerCase().slice(0, 100);
  const sort: Sort = (Object.keys(SORTS) as Sort[]).find((k) => k === sp(params, 'sort')) ?? 'revenue';
  const showAll = sp(params, 'all') === '1';

  const [catalogue, sales, stocked] = await Promise.all([
    prisma.product.findMany(),
    salesByProduct(range.fromAt, range.toAt, undefined, 5000),
    prisma.$queryRaw<{ productId: string; machines: number; stock: number }[]>`
      SELECT s."productId", COUNT(DISTINCT s."machineId")::int AS machines, SUM(GREATEST(s."stock", 0))::int AS stock
      FROM "Slot" s JOIN "Machine" m ON m."id" = s."machineId" AND m."removed" = false WHERE s."productId" IS NOT NULL GROUP BY 1`,
  ]);
  const salesBy = new Map(sales.map((s) => [s.productId, s]));
  const stockBy = new Map(stocked.map((s) => [s.productId, s]));
  const rows = catalogue
    .map((p) => {
      const s = salesBy.get(p.id);
      const price = p.price === null ? null : Number(p.price);
      const cost = p.cost === null || Number(p.cost) === 0 ? null : Number(p.cost);
      const badCost = cost !== null && !!price && cost > price;
      return { p, s, price, cost, badCost, unitMargin: price && cost !== null && !badCost ? (price - cost) / price : null, st: stockBy.get(p.id) };
    })
    .filter((r) => showAll || r.p.onSale || r.s || r.st)
    .filter((r) => !q || r.p.name.toLowerCase().includes(q) || (r.p.code ?? '').includes(q) || r.p.id.toLowerCase().includes(q))
    .sort((a, b) =>
      sort === 'name'
        ? a.p.name.localeCompare(b.p.name)
        : sort === 'units'
          ? (b.s?.units ?? 0) - (a.s?.units ?? 0)
          : sort === 'margin'
            ? (b.unitMargin ?? -1) - (a.unitMargin ?? -1)
            : (b.s?.revenue ?? 0) - (a.s?.revenue ?? 0) || a.p.name.localeCompare(b.p.name),
    );
  const unsold = rows.filter((r) => (r.p.onSale || r.st) && !r.s).length;
  const rangeParams: Record<string, string> = range.key === 'custom' ? { from: range.from, to: range.to } : { range: range.key };
  const link = (extra: Record<string, string>) => {
    const p: Record<string, string> = { ...rangeParams };
    if (q) p.q = q;
    if (sort !== 'revenue') p.sort = sort;
    if (showAll) p.all = '1';
    return `/products?${new URLSearchParams({ ...p, ...extra })}`;
  };

  return (
    <div>
      <PageHead title="Products" sub={`${rows.length} products · sales for ${range.label.toLowerCase()} · ${unsold} stocked or on sale with no sales in this period`} />
      <RangeBar range={range} path="/products" keep={{ q: q || undefined, sort: sort !== 'revenue' ? sort : undefined }} />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 text-[12.5px]">
          <span className="mr-1 text-muted">Sort by</span>
          {(Object.keys(SORTS) as Sort[]).map((k) => (
            <Link key={k} href={link({ sort: k })} aria-current={sort === k ? 'true' : undefined} className={`rounded-lg px-2.5 py-1.5 font-medium ${sort === k ? 'bg-ink text-white' : 'text-body hover:bg-line-soft'}`}>
              {SORTS[k]}
            </Link>
          ))}
          <Link href={link({ all: showAll ? '0' : '1' })} className="ml-2 text-amber-strong hover:underline">
            {showAll ? 'Hide delisted products' : 'Include delisted products'}
          </Link>
        </div>
        <form method="get" action="/products" className="flex gap-1.5">
          {Object.entries(rangeParams).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <label htmlFor="p-q" className="sr-only">
            Search products
          </label>
          <input id="p-q" name="q" defaultValue={q} placeholder="Name or barcode" className={`${inputClass} w-56! py-1.5!`} />
          <button type="submit" className={buttonClass('ghost', 'sm')}>
            Search
          </button>
        </form>
      </div>
      {rows.length ? (
        <div className={tableWrap}>
          <table className="w-full min-w-[1000px] text-[13px]">
            <thead className="bg-kraft">
              <tr>
                <th className={th}>Product</th>
                <th className={`${th} text-right!`}>Price</th>
                <th className={`${th} text-right!`}>Cost</th>
                <th className={`${th} text-right!`}>Margin</th>
                <th className={`${th} text-right!`}>Units sold</th>
                <th className={`${th} text-right!`}>Revenue</th>
                <th className={`${th} text-right!`}>Machines</th>
                <th className={th}>Par level</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, s, price, cost, badCost, unitMargin, st }) => (
                <tr key={p.id} className={`${rowCls} ${p.onSale ? '' : 'opacity-70'}`}>
                  <td className={td}>
                    <span className="flex items-center gap-2.5">
                      <ProductThumb src={productImageUrl(p.image)} name={p.name} size={36} />
                      <span className="min-w-0">
                        <span className="block text-ink">{p.name}</span>
                        <span className="block text-[11.5px] text-muted">
                          {p.code || p.id}
                          {!p.onSale && ' · delisted'}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className={`${td} tabular text-right`}>{price === null ? '—' : fmtUsd(price)}</td>
                  <td className={`${td} tabular text-right ${badCost ? 'font-semibold text-danger' : 'text-muted'}`} title={badCost ? 'Cost is above the selling price: probably a typo or a case cost in Haha. Left out of margins.' : undefined}>
                    {cost === null ? '—' : fmtUsd(cost)}
                    {badCost && <span className="block text-[11px] font-medium">Check in Haha</span>}
                  </td>
                  <td className={`${td} tabular text-right ${unitMargin !== null && unitMargin < 0.2 ? 'text-danger' : ''}`}>{fmtPct(unitMargin)}</td>
                  <td className={`${td} tabular text-right`}>{s ? fmtInt(s.units) : '—'}</td>
                  <td className={`${td} tabular text-right font-semibold text-ink`}>{s ? fmtUsd(s.revenue) : '—'}</td>
                  <td className={`${td} tabular text-right`}>{st ? st.machines : '—'}</td>
                  <td className={td}>{canEdit ? <ParForm productId={p.id} par={p.parLevel} fallback={settings.rules.defaultPar} /> : <span className="tabular">{p.parLevel ?? `${settings.rules.defaultPar} (default)`}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No products match.</Empty>
      )}
      <p className="mt-2 text-[12px] text-muted">
        Price and cost come from Haha (change them in the Haha app). Margin = (price − cost) ÷ price, before sales tax. Par level: a machine is “low” on a product when it holds this many or fewer; blank uses the default ({settings.rules.defaultPar}).
      </p>
    </div>
  );
}
