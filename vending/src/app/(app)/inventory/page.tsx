import Link from 'next/link';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings, productImageUrl } from '@/lib/server/settings';
import { machineList } from '@/lib/server/analytics';
import { lastRestocks, machineStock, soldSince, type StockItem } from '@/lib/server/stock';
import { sp, type SearchParams } from '@/lib/server/params';
import { addDays, fmtDateTime, startOfDay, ymdIn } from '@/lib/time';
import { inputClass } from '@/components/ui/Field';
import { buttonClass } from '@/components/ui/Button';
import { Empty, MachineSwatch, PageHead, ProductThumb, StockBadge, rowCls, tableWrap, td, th } from '@/components/vend';

export const metadata = { title: 'Inventory' };

const VIEWS = [
  { key: 'attention', label: 'Low or empty' },
  { key: 'recount', label: 'Count below zero' },
  { key: 'all', label: 'All products' },
] as const;

export default async function InventoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePageUser();
  const params = await searchParams;
  const view = VIEWS.find((v) => v.key === sp(params, 'view'))?.key ?? 'attention';
  const q = (sp(params, 'q') || '').trim().toLowerCase().slice(0, 100);
  const settings = await loadSettings();
  const tz = settings.timeZone;
  const [machines, stock, restocks] = await Promise.all([machineList(), machineStock(settings.rules.defaultPar, settings.coverDays), lastRestocks()]);

  // Pick-list size per machine (units sold since its last restock, or the last 7 days when none is recorded).
  const weekAgo = startOfDay(addDays(ymdIn(new Date(), tz), -6), tz);
  const picks = await Promise.all(machines.map(async (m) => ({ m, since: restocks.get(m.id)?.at ?? null, lines: await soldSince(m.id, restocks.get(m.id)?.at ?? weekAgo) })));

  // Product rows with one cell per machine.
  const rows = new Map<string, { productId: string; name: string; image: string | null; cells: Map<string, StockItem>; daily: number }>();
  for (const [machineId, items] of stock) {
    for (const it of items) {
      const r = rows.get(it.productId) ?? { productId: it.productId, name: it.name, image: it.image, cells: new Map(), daily: 0 };
      r.cells.set(machineId, it);
      r.daily += it.daily;
      rows.set(it.productId, r);
    }
  }
  const matches = (r: { name: string; productId: string }) => !q || r.name.toLowerCase().includes(q) || r.productId.toLowerCase().includes(q);
  const shown = [...rows.values()]
    .filter(matches)
    .filter((r) => {
      const cells = [...r.cells.values()];
      if (view === 'attention') return cells.some((c) => c.stock >= 0 && c.stock <= c.par);
      if (view === 'recount') return cells.some((c) => c.stock < 0);
      return true;
    })
    .sort((a, b) => b.daily - a.daily || a.name.localeCompare(b.name));
  const counts = {
    attention: [...rows.values()].filter((r) => [...r.cells.values()].some((c) => c.stock >= 0 && c.stock <= c.par)).length,
    recount: [...rows.values()].filter((r) => [...r.cells.values()].some((c) => c.stock < 0)).length,
    all: rows.size,
  };

  return (
    <div>
      <PageHead title="Inventory" sub="Stock per product and machine, as counted by Haha. Counts below zero mean sales were recorded against stock that was never logged at a restock." />

      <h2 className="mb-3 text-lg font-semibold">Pick lists</h2>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {picks.map(({ m, since, lines }) => (
          <Link key={m.id} href={`/machines/${encodeURIComponent(m.id)}`} className="rounded-xl border border-line bg-paper p-4 transition-shadow hover:shadow-[var(--shadow-card)]">
            <p className="flex items-center gap-2 font-semibold text-ink">
              <MachineSwatch color={m.color} />
              {m.name}
            </p>
            <p className="tabular mt-2 text-[20px] font-semibold text-ink">{lines.reduce((a, l) => a + l.units, 0)} items</p>
            <p className="text-[12px] text-muted">
              {lines.length} products sold {since ? `since restock ${fmtDateTime(since, tz)}` : 'in the last 7 days (no restock recorded)'}
            </p>
          </Link>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1 rounded-xl border border-line bg-paper p-1">
          {VIEWS.map((v) => (
            <Link
              key={v.key}
              href={`/inventory?${new URLSearchParams({ view: v.key, ...(q ? { q } : {}) })}`}
              aria-current={view === v.key ? 'true' : undefined}
              className={`rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium ${view === v.key ? 'bg-ink text-white' : 'text-body hover:bg-line-soft'}`}
            >
              {v.label} <span className={view === v.key ? 'text-white/70' : 'text-muted'}>{counts[v.key]}</span>
            </Link>
          ))}
        </div>
        <form method="get" action="/inventory" className="flex gap-1.5">
          <input type="hidden" name="view" value={view} />
          <label htmlFor="inv-q" className="sr-only">
            Search products
          </label>
          <input id="inv-q" name="q" defaultValue={q} placeholder="Search products" className={`${inputClass} w-56! py-1.5!`} />
          <button type="submit" className={buttonClass('ghost', 'sm')}>
            Search
          </button>
        </form>
      </div>

      {shown.length ? (
        <div className={tableWrap}>
          <table className="w-full min-w-[900px] text-[13px]">
            <thead className="bg-kraft">
              <tr>
                <th className={th}>Product</th>
                {machines.map((m) => (
                  <th key={m.id} className={th}>
                    <span className="flex items-center gap-1.5">
                      <MachineSwatch color={m.color} />
                      {m.name}
                    </span>
                  </th>
                ))}
                <th className={`${th} text-right!`}>Sells / day (all)</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.productId} className={rowCls}>
                  <td className={td}>
                    <span className="flex items-center gap-2.5">
                      <ProductThumb src={productImageUrl(r.image)} name={r.name} size={30} />
                      <span className="text-ink">{r.name}</span>
                    </span>
                  </td>
                  {machines.map((m) => {
                    const c = r.cells.get(m.id);
                    return <td key={m.id} className={td}>{c ? <StockBadge stock={c.stock} par={c.par} /> : <span className="text-muted">—</span>}</td>;
                  })}
                  <td className={`${td} tabular text-right`}>{r.daily.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{q ? 'No products match that search.' : view === 'attention' ? 'Nothing is low or empty.' : 'Nothing to show.'}</Empty>
      )}
      <p className="mt-2 text-[12px] text-muted">
        Low = at or below par (default {settings.rules.defaultPar}, set per product on the Products page). “—” = not on that machine&apos;s shelves.
      </p>
    </div>
  );
}
