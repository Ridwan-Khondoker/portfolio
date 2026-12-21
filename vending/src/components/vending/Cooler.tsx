'use client';

// Vending › the machine itself (vending/cooler.blade.php): the real Lux Life cooler (a photo cut out of its
// background, public/images/vending), shown closed. A click swings the door open on its right hinge: the shelves follow
// Haha's planogram, door (rack) by door, shelf (row) by shelf, slot by slot, with each product's picture and how many
// are on the shelf. With `inputs` the door stays open and the first slot of each product takes the recount.
// The percentages placing the shelves and the door on the photo (vending.css, .vm-*) were measured against these two
// images: leave them alone unless the images change.
/* eslint-disable @next/next/no-img-element -- the cooler photo and Haha's product pictures */
import { useState, type ReactNode } from 'react';
import { at, initials, plural } from './format';
import { SafeImg } from './SafeImg';

export type CoolerItem = { productId: string; name: string; image: string | null; stock: number; par: number; slots: number; source?: string; countedAt?: string | Date | null };
export type CoolerSlot = { rack: string; row: number; col: number; productId: string | null; name: string | null; image: string | null };

type Props = {
  machine: { id: string; name: string; isOnline?: boolean };
  items: CoolerItem[];
  slots: CoolerSlot[];
  tz: string;
  inputs?: boolean;
  counts?: Record<string, string>;
  onCount?: (key: string, value: string) => void;
  /** Shown above the tallies, beside the machine (the Today tab puts the machine's name and links here). */
  children?: ReactNode;
};

const natural = new Intl.Collator('en', { numeric: true });

export function Cooler({ machine, items, slots: rawSlots, tz, inputs = false, counts = {}, onCount, children }: Props) {
  const [open, setOpen] = useState(inputs);
  const isOpen = inputs || open;
  const byId = new Map(items.map((i) => [i.productId, i]));
  // No planogram from Haha yet: one slot per product, four to a shelf.
  const slots: CoolerSlot[] = rawSlots.length
    ? rawSlots
    : items.map((i, n) => ({ rack: 'A', row: Math.floor(n / 4) + 1, col: (n % 4) + 1, productId: i.productId, name: i.name, image: i.image }));
  const doors = new Map<string, Map<number, CoolerSlot[]>>();
  for (const s of [...slots].sort((a, b) => natural.compare(a.rack, b.rack) || a.row - b.row || a.col - b.col)) {
    const rows = doors.get(s.rack) ?? new Map<number, CoolerSlot[]>();
    rows.set(s.row, [...(rows.get(s.row) ?? []), s]);
    doors.set(s.rack, rows);
  }
  const seen = new Set<string>();
  const online = machine.isOnline ?? true;
  const tally = {
    products: items.length,
    low: items.filter((i) => i.stock > 0 && i.stock <= i.par).length,
    empty: items.filter((i) => i.stock === 0).length,
    recount: items.filter((i) => i.stock < 0).length,
  };
  const many = doors.size > 1;

  return (
    <div className="vm-wrap">
      <div className="vm-machines">
        {[...doors].map(([rack, shelves]) => (
          <figure key={rack} className={['vm', isOpen && 'vm--open', !online && 'vm--off'].filter(Boolean).join(' ')}>
            <div className="vm-stage">
              <img className="vm-body" src="/images/vending/lux-life-cooler.webp" alt="" width={567} height={1216} />

              <div className="vm-inside" role="list" aria-label={`${machine.name}${many ? `, door ${rack}` : ''}: what's on the shelves`}>
                {[...shelves].map(([row, cells]) => (
                  <div className="vm-shelf" key={row}>
                    {cells.map((cell) => {
                      const pid = cell.productId;
                      const item = pid !== null ? byId.get(pid) : undefined;
                      const first = pid !== null && !seen.has(pid);
                      if (pid !== null) seen.add(pid);
                      const stock = item?.stock ?? null;
                      const state = !item ? 'none' : stock! < 0 ? 'off' : stock === 0 ? 'empty' : stock! <= item.par ? 'low' : 'ok';
                      const name = cell.name ?? item?.name ?? null;
                      const title = !item
                        ? 'Empty slot'
                        : `${item.name}: ${state === 'off' ? `count off (Haha says ${stock}), recount at the visit` : state === 'empty' ? 'empty' : `${stock} on the shelf, par ${item.par}`}` +
                          (item.source === 'count' && item.countedAt ? ` · recounted ${at(item.countedAt, tz)}` : '');
                      const image = cell.image ?? item?.image ?? null;
                      const key = `p${pid}`;
                      return (
                        <div key={`${cell.col}`} role="listitem" className={`vm-item vm-item--${state}`} title={title}>
                          <span className="vm-pack">
                            {image ? (
                              <SafeImg
                                src={image}
                                fallback={
                                  <span className="vm-pack__initials" aria-hidden="true">
                                    {initials(name)}
                                  </span>
                                }
                              />
                            ) : pid !== null ? (
                              <span className="vm-pack__initials" aria-hidden="true">
                                {initials(name)}
                              </span>
                            ) : null}
                          </span>
                          <span className="sr-only">{title}</span>
                          {item &&
                            (inputs && first ? (
                              <input
                                className="vm-input"
                                type="number"
                                min={0}
                                max={999}
                                step={1}
                                inputMode="numeric"
                                value={counts[key] ?? ''}
                                onChange={(e) => onCount?.(key, e.target.value)}
                                aria-label={`${item.name}: units on the shelf${item.slots > 1 ? `, all ${item.slots} slots` : ''}`}
                              />
                            ) : !inputs ? (
                              <span className="vm-count" aria-hidden="true">
                                {state === 'off' ? '?' : stock}
                                {item.source === 'count' && <i className="vm-count__dot" />}
                              </span>
                            ) : null)}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              <button
                type="button"
                className="vm-door"
                onClick={() => setOpen(inputs || !open)}
                aria-expanded={isOpen}
                aria-label={`${machine.name}${many ? `, door ${rack}` : ''}: open or close the door`}
              >
                <span className="vm-glass" />
                <img src="/images/vending/lux-life-cooler-door.webp" alt="" width={440} height={815} />
              </button>
              {!inputs && (
                <span className="vm-hint" aria-hidden="true">
                  {online ? 'Click to open' : 'Offline · click to open'}
                </span>
              )}
            </div>
            {many && <figcaption className="vm-caption">Door {rack}</figcaption>}
          </figure>
        ))}
      </div>

      <div className="vm-info">
        {children}
        <div className="vm-stats">
          <div className="vm-stat">
            <b>{tally.products}</b>
            <span>{plural(tally.products, 'product')}</span>
          </div>
          <div className="vm-stat">
            <b>{tally.low}</b>
            <span>low</span>
          </div>
          <div className="vm-stat">
            <b>{tally.empty}</b>
            <span>empty</span>
          </div>
          {tally.recount > 0 && (
            <div className="vm-stat">
              <b>{tally.recount}</b>
              <span>to recount</span>
            </div>
          )}
        </div>
        {!inputs ? (
          <div>
            <button type="button" className="hb-btn hb-btn--ghost vs-small" onClick={() => setOpen(!open)}>
              {open ? 'Close the door' : 'Open the door'}
            </button>
          </div>
        ) : (
          <p className="pb-sub" style={{ fontSize: '.85rem', margin: 0 }}>
            Type the count on each product&apos;s first slot, or in the stock sheet below.
          </p>
        )}
        <p className="vm-legend">
          <span>
            <i className="vm-key vm-key--ok" />
            Above par
          </span>
          <span>
            <i className="vm-key vm-key--low" />
            At or below par
          </span>
          <span>
            <i className="vm-key vm-key--empty" />
            Empty
          </span>
          <span>
            <i className="vm-key vm-key--off" />? Count off, recount
          </span>
          <span>
            <i className="vm-key vm-key--count" />
            From a shelf recount
          </span>
        </p>
      </div>
    </div>
  );
}
