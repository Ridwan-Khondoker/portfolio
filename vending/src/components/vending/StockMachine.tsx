'use client';

// Vending › Stock & restocks, the selected machine (vending/stock.blade.php): the cooler, the recount, what to bring,
// what's low, and the stock sheet. The cooler's inputs and the sheet's "New count" column edit one shared map of
// counts ('p' + product id => text), as the kit's Alpine `counts` did.
import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveRecountAction } from '@/app/(app)/actions/recount';
import { Cooler, type CoolerItem, type CoolerSlot } from './Cooler';
import { at, plural } from './format';
import { Online, Pic, StockCount } from './parts';
import { useLive } from './Live';

type Item = CoolerItem & { suggest: number; daily?: number; cover: number | null; source: string; countedAt: string | null };
export type StockMachineData = {
  id: string;
  name: string;
  isOnline: boolean;
  health: { products: number; out: number; low: number; negative: number; ok: number };
  lastRestock: { at: string; source: string; by: string | null } | null;
  daysSinceRestock: number | null;
  restockDue: boolean;
  pickList: { since: string; sinceRestock: boolean; lines: { productId: string | null; name: string; units: number; image: string | null }[] };
  items: Item[];
  slots: CoolerSlot[];
};

type Toast = { tone: 'ok' | 'bad' | 'warn'; text: string } | null;

export function StockMachine({ m, tz, canRecount, seesSales, email, machineHref }: { m: StockMachineData; tz: string; canRecount: boolean; seesSales: boolean; email: string; machineHref: string }) {
  const router = useRouter();
  const { setPaused } = useLive();
  const [editing, setEditing] = useState(false);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<Toast>(null);
  const [saving, startSaving] = useTransition();
  useEffect(() => setPaused(editing), [editing, setPaused]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const items = m.items;
  const current = Object.fromEntries(items.map((i) => [`p${i.productId}`, String(Math.max(0, Math.min(999, i.stock)))]));
  const toTarget = Object.fromEntries(items.map((i) => [`p${i.productId}`, String(Math.min(999, Math.max(0, i.stock) + i.suggest))]));
  const attention = items.filter((i) => i.stock >= 0 && i.stock <= i.par).sort((a, b) => a.stock - b.stock);
  const off = items.filter((i) => i.stock < 0).length;
  const counted = items.filter((i) => i.source === 'count');
  const setCount = (key: string, value: string) => setCounts((c) => ({ ...c, [key]: value }));
  const last = m.lastRestock ? `${at(m.lastRestock.at, tz)} (${m.daysSinceRestock} ${plural(m.daysSinceRestock ?? 0, 'day')} ago${m.lastRestock.by ? `, ${m.lastRestock.by}` : ''})` : 'none recorded';

  const save = () =>
    startSaving(async () => {
      const r = await saveRecountAction(m.id, counts);
      if (r?.ok) {
        setEditing(false);
        setCounts({});
        setToast({ tone: 'ok', text: r.message });
        router.refresh();
      } else {
        setToast({ tone: r?.message === 'Enter at least one count.' ? 'warn' : 'bad', text: r?.message ?? 'Nothing was saved.' });
      }
    });

  return (
    <div>
      <div className="vs-layout">
        <div className="vs-main">
          <div className="hb-card vd-section">
            <div className="vd-head">
              <div>
                <Link className="vd-link" style={{ fontSize: '1.1rem' }} href={machineHref}>
                  {m.name}
                </Link>{' '}
                <Online on={m.isOnline} />
                {m.restockDue && <span className="hb-badge hb-badge--warn">Restock due</span>}
                {editing && <span className="hb-badge hb-badge--soft">Recounting</span>}
              </div>
              <span className="pb-sub" style={{ fontSize: '.85rem' }}>
                {m.health.ok} of {m.health.products} products above par{off ? ` · ${off} to recount` : ''}
              </span>
            </div>
            <Cooler key={editing ? 'count' : 'view'} machine={m} items={items} slots={m.slots} tz={tz} inputs={editing} counts={counts} onCount={setCount} />
          </div>
        </div>

        <aside className="vs-side">
          {canRecount ? (
            <div className="hb-card vd-section">
              <strong>Recount the shelf</strong>
              {editing ? (
                <>
                  <p className="pb-sub" style={{ fontSize: '.85rem', margin: '.35rem 0 .6rem' }}>
                    Enter how many of each product are in the machine now, after the visit. Saving records a restock by {email}; the pick list starts fresh.
                  </p>
                  <div className="vs-actions">
                    <button type="button" className="hb-btn" onClick={save} disabled={saving}>
                      {saving ? 'Saving…' : 'Save recount'}
                    </button>
                    <button
                      type="button"
                      className="hb-btn hb-btn--ghost"
                      onClick={() => {
                        setEditing(false);
                        setCounts({});
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="vs-actions" style={{ marginTop: '.5rem' }}>
                    <button type="button" className="hb-btn hb-btn--ghost vs-small" onClick={() => setCounts(current)}>
                      Reset to shown
                    </button>
                    <button type="button" className="hb-btn hb-btn--ghost vs-small" onClick={() => setCounts(toTarget)} title="What's there now plus the suggested restock">
                      Fill to target
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="pb-sub" style={{ fontSize: '.85rem', margin: '.35rem 0 .6rem' }}>
                    After a restock, count what&apos;s on each shelf. Your counts replace Haha&apos;s until Haha records a newer restock.
                  </p>
                  <button
                    type="button"
                    className="hb-btn"
                    onClick={() => {
                      setCounts(current);
                      setEditing(true);
                    }}
                  >
                    Recount this machine
                  </button>
                </>
              )}
              <div className="pb-sub" style={{ fontSize: '.8rem', marginTop: '.6rem' }}>
                Last restock: {last}
                {counted.length > 0 && (
                  <>
                    <br />
                    {counted.length} {plural(counted.length, 'product')} from a shelf recount.
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="hb-card vd-section pb-sub" style={{ fontSize: '.85rem' }}>
              Last restock: {m.lastRestock ? `${at(m.lastRestock.at, tz)} (${m.daysSinceRestock} ${plural(m.daysSinceRestock ?? 0, 'day')} ago)` : 'none recorded'}
            </div>
          )}

          <div className="hb-card vd-section">
            <strong>Bring on the next visit</strong>
            <div className="pb-sub" style={{ fontSize: '.8rem' }}>
              {seesSales ? 'sold' : 'taken'} {m.pickList.sinceRestock ? 'since the last restock' : 'in the last 7 days (no restock recorded)'}
            </div>
            <ul className="vs-list">
              {m.pickList.lines.length ? (
                m.pickList.lines.map((line) => (
                  <li key={line.productId ?? line.name}>
                    <Pic image={line.image} />
                    <span className="vs-list__name">{line.name}</span>
                    <strong>{line.units}</strong>
                  </li>
                ))
              ) : (
                <li className="pb-sub">Nothing sold since.</li>
              )}
            </ul>
          </div>

          <div className="hb-card vd-section">
            <strong>Low or empty</strong>
            <ul className="vs-list">
              {attention.length ? (
                attention.map((i) => (
                  <li key={i.productId}>
                    <Pic image={i.image} />
                    <span className="vs-list__name">{i.name}</span>
                    <span className={`hb-badge ${i.stock === 0 ? 'hb-badge--bad' : 'hb-badge--warn'}`}>{i.stock}</span>
                  </li>
                ))
              ) : (
                <li className="pb-sub">Nothing at or below par.</li>
              )}
            </ul>
          </div>
        </aside>
      </div>

      {/* The sheet: every product, live; editable during a recount. */}
      <div className="hb-card pb-scroll" style={{ marginBottom: '1rem' }}>
        <table className="hb-table pb-table vs-sheet">
          <caption className="pb-caption">Stock sheet, {m.name}</caption>
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col" className="hb-num">
                On shelf
              </th>
              {editing && (
                <th scope="col" className="hb-num">
                  New count
                </th>
              )}
              <th scope="col" className="hb-num">
                Par
              </th>
              <th scope="col" className="hb-num">
                Slots
              </th>
              {seesSales && (
                <th scope="col" className="hb-num">
                  Sold / day
                </th>
              )}
              <th scope="col" className="hb-num">
                Days left
              </th>
              <th scope="col" className="hb-num">
                Bring
              </th>
              <th scope="col">Source</th>
            </tr>
          </thead>
          <tbody>
            {items.length ? (
              [...items]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((i) => (
                  <tr key={i.productId}>
                    <th scope="row">
                      <Pic image={i.image} />
                      {i.name}
                    </th>
                    <td className="hb-num">
                      <StockCount stock={i.stock} par={i.par} />
                    </td>
                    {editing && (
                      <td className="hb-num">
                        <input
                          className="vs-count"
                          type="number"
                          min={0}
                          max={999}
                          step={1}
                          inputMode="numeric"
                          value={counts[`p${i.productId}`] ?? ''}
                          onChange={(e) => setCount(`p${i.productId}`, e.target.value)}
                          aria-label={`${i.name}: new count`}
                        />
                      </td>
                    )}
                    <td className="hb-num">{i.par}</td>
                    <td className="hb-num">{i.slots}</td>
                    {seesSales && <td className="hb-num">{(i.daily ?? 0).toFixed(1)}</td>}
                    <td className="hb-num">{i.cover === null ? '—' : Math.round(i.cover)}</td>
                    <td className="hb-num hb-strong">{i.suggest || '—'}</td>
                    <td className="pb-sub" style={{ fontSize: '.8rem' }}>
                      {i.source === 'count' ? `Recount ${at(i.countedAt, tz, 'day')}` : 'Haha'}
                    </td>
                  </tr>
                ))
            ) : (
              <tr>
                <td colSpan={8 + (editing ? 1 : 0) - (seesSales ? 0 : 1)} className="hb-empty">
                  No products in this machine yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {toast && (
        <div role="status" className={`vd-toast vd-toast--${toast.tone}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
