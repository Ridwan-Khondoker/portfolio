// Core logic: Haha record normalisation, local-time maths, uptime and the alert rules (against the test database).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { normalizeSale, type RawSale } from '@/lib/haha/types';
import { addDays, startOfDay, ymdIn } from '@/lib/time';
import { uptime } from '@/lib/server/uptime';
import { currentConditions, evaluateAlerts } from '@/lib/server/alerts';
import { DEFAULTS, productImageUrl } from '@/lib/server/settings';
import { sendEmail } from '@/lib/server/notify';
import { machineStock } from '@/lib/server/stock';
import { resetDb } from './db';

vi.mock('@/lib/server/notify', async (orig) => ({ ...(await orig<object>()), broadcast: vi.fn(async () => ({ sent: [], errors: [] })) }));

const TZ = 'America/New_York';

describe('normalizeSale', () => {
  const base: RawSale = {
    saleId: 'S1',
    marketId: 'B1',
    saleDtm: '2026-12-02T02:35:28-05:00',
    createdDtm: '2026-12-02T02:29:34-05:00',
    saleTaxes: { taxesTotal: '0.4' },
    saleItems: [
      { productId: 'P1', productName: 'Chips', quantity: 1, price: '2.5', itemFinalPrice: '2.71', itemSubTotal: '2.71', saleTaxes: { taxesTotal: '0.21' } },
      { productId: 'P2', productName: 'Water', quantity: 2, price: '2.25', itemSubTotal: '4.88', saleTaxes: { taxesTotal: '0.38' } },
    ],
    status: 'PAID',
  };

  it('reads the live field names (total) and the documented ones (saleTotal)', () => {
    expect(normalizeSale({ ...base, total: '7.59' }).sale.total).toBe('7.5900');
    expect(normalizeSale({ ...base, saleTotal: '7.59' }).sale.total).toBe('7.5900');
  });

  it('keeps the instant (offset applied), units, tax and paid flag', () => {
    const n = normalizeSale({ ...base, total: '7.59' });
    expect(n.sale.saleAt.toISOString()).toBe('2026-12-02T07:35:28.000Z');
    expect(n.sale.units).toBe(3);
    expect(n.sale.tax).toBe('0.4000');
    expect(n.items.every((i) => i.paid)).toBe(true);
    expect(normalizeSale({ ...base, total: '0', status: 'NOT_CONSUMED' }).items.every((i) => !i.paid)).toBe(true);
  });

  it('counts refunds per item, or the whole order when only the order is flagged', () => {
    const partial = normalizeSale({ ...base, total: '7.59', saleItems: [{ ...base.saleItems![0]!, isRefund: true }, base.saleItems![1]!] });
    expect(partial.sale.refunded).toBe('2.7100');
    expect(normalizeSale({ ...base, total: '7.59', isRefund: true }).sale.refunded).toBe('7.5900');
  });
});

describe('product image URLs', () => {
  it('encodes the path but keeps the CDN query, so the picture loads', () => {
    const base = 'https://overseas-resource-cdn.hahabianli.com';
    expect(productImageUrl('/img/202505/23/abc.jpg?imageMogr2/format/webp')).toBe(`${base}/img/202505/23/abc.jpg?imageMogr2/format/webp`);
    expect(productImageUrl('/cos/imgs/截图_1.jpg?imageMogr2/format/webp')).toBe(`${base}/cos/imgs/${encodeURIComponent('截图_1.jpg')}?imageMogr2/format/webp`);
    expect(productImageUrl('img/a b.png')).toBe(`${base}/img/a%20b.png`);
    expect(productImageUrl('/img/x.jpg?<script>')).toBe(`${base}/img/x.jpg?${encodeURIComponent('<script>')}`);
    expect(productImageUrl('https://example.com/x.png')).toBe('https://example.com/x.png');
    expect(productImageUrl(null)).toBeNull();
  });
});

describe('sending email', () => {
  it("passes on Resend's reason when a send is refused", async () => {
    process.env.RESEND_API_KEY = 'test';
    process.env.MAIL_FROM = 'Vending <vending@example.test>';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ statusCode: 403, message: 'The example.test domain is not verified.\nAdd it first.' }), { status: 403 }));
    try {
      await expect(sendEmail(['a@example.test'], 'Hi', 'Body', 'lead@example.test')).rejects.toThrow('Email failed (403): The example.test domain is not verified. Add it first.');
      const body = JSON.parse(String((fetchMock.mock.calls[0]![1] as RequestInit).body));
      expect(body).toMatchObject({ from: 'Vending <vending@example.test>', to: ['a@example.test'], reply_to: 'lead@example.test' });
    } finally {
      fetchMock.mockRestore();
      delete process.env.RESEND_API_KEY;
      delete process.env.MAIL_FROM;
    }
  });
});

describe('local time', () => {
  it('finds local midnight across daylight saving changes', () => {
    expect(startOfDay('2026-12-02', TZ).toISOString()).toBe('2026-12-02T05:00:00.000Z');
    expect(startOfDay('2026-07-04', TZ).toISOString()).toBe('2026-07-04T04:00:00.000Z');
    expect(startOfDay('2026-11-01', TZ).toISOString()).toBe('2026-11-01T04:00:00.000Z'); // the day clocks fall back
  });
  it('assigns late-evening sales to the right local day', () => {
    expect(ymdIn(new Date('2026-12-02T04:30:00Z'), TZ)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('uptime and alerts', () => {
  beforeEach(async () => {
    await resetDb();
  });

  async function machine(id: string, online: boolean, since: Date) {
    await prisma.machine.create({ data: { id, name: `Machine ${id}`, isOnline: online, stateSince: since, firstSeenAt: new Date(since.getTime() - 86400_000) } });
  }

  it('computes uptime from observed transitions', async () => {
    const t0 = new Date('2026-12-01T00:00:00Z');
    await machine('U1', true, t0);
    await prisma.machineEvent.createMany({
      data: [
        { machineId: 'U1', online: true, at: new Date(t0.getTime() - 3600_000) },
        { machineId: 'U1', online: false, at: new Date(t0.getTime() + 6 * 3600_000) },
        { machineId: 'U1', online: true, at: new Date(t0.getTime() + 9 * 3600_000) },
      ],
    });
    const u = await uptime('U1', t0, new Date(t0.getTime() + 24 * 3600_000));
    expect(u.offlineMs).toBe(3 * 3600_000);
    expect(u.outages).toBe(1);
    expect(u.ratio).toBeCloseTo(21 / 24, 5);
  });

  it('flags a machine offline only after the threshold, and resolves it when it returns', async () => {
    const now = new Date();
    await machine('A', false, new Date(now.getTime() - 5 * 60_000));
    await machine('B', false, new Date(now.getTime() - 60 * 60_000));
    const keys = (await currentConditions(DEFAULTS, now)).map((c) => c.key);
    expect(keys).toContain('offline:B');
    expect(keys).not.toContain('offline:A');

    expect((await evaluateAlerts(now)).opened).toBe(1);
    expect((await evaluateAlerts(now)).opened).toBe(0); // persisting problem: same alert, not a new one
    await prisma.machine.update({ where: { id: 'B' }, data: { isOnline: true, stateSince: now } });
    const r = await evaluateAlerts(now);
    expect(r.resolved).toBe(1);
    expect(await prisma.alert.count({ where: { resolvedAt: null } })).toBe(0);
  });

  it('keeps negative Haha counts out of low-stock and reports them as a recount instead', async () => {
    await machine('S', true, new Date());
    await prisma.product.createMany({ data: [{ id: 'P1', name: 'Empty one' }, { id: 'P2', name: 'Negative one' }, { id: 'P3', name: 'Full one' }, { id: 'P4', name: 'High par', parLevel: 10 }] });
    await prisma.slot.createMany({
      data: [
        { machineId: 'S', rack: 'R', row: 1, col: 1, productId: 'P1', stock: 0 },
        { machineId: 'S', rack: 'R', row: 1, col: 2, productId: 'P2', stock: -7 },
        { machineId: 'S', rack: 'R', row: 1, col: 3, productId: 'P3', stock: 8 },
        { machineId: 'S', rack: 'R', row: 1, col: 4, productId: 'P4', stock: 6 },
      ],
    });
    const conds = await currentConditions(DEFAULTS);
    const low = conds.find((c) => c.key === 'lowstock:S')!;
    const names = (low.data as { items: { name: string }[] }).items.map((i) => i.name).sort();
    expect(names).toEqual(['Empty one', 'High par']);
    expect(conds.find((c) => c.key === 'recount:S')?.severity).toBe('INFO');
    const stock = (await machineStock(2)).get('S')!;
    expect(stock.find((i) => i.productId === 'P2')!.suggest).toBeGreaterThanOrEqual(3); // negative counts as empty
  });

  it('gives quiet machines more slack before calling them silent', async () => {
    const now = new Date();
    await machine('Q', true, new Date(now.getTime() - 10 * 86400_000));
    await machine('F', true, new Date(now.getTime() - 10 * 86400_000));
    const sale = (id: string, m: string, at: Date) => ({ id, machineId: m, saleAt: at, status: 'PAID', total: '3', raw: {} });
    // Q: 3 orders in 30 days (usual gap 10 days) and silent for 2 days -> fine. F: 60 orders, silent for 2 days -> flagged.
    await prisma.sale.createMany({
      data: [
        ...[2, 12, 22].map((d, i) => sale(`q${i}`, 'Q', new Date(now.getTime() - d * 86400_000))),
        ...Array.from({ length: 60 }, (_, i) => sale(`f${i}`, 'F', new Date(now.getTime() - (2 * 86400_000 + i * 3600_000)))),
      ],
    });
    const keys = (await currentConditions(DEFAULTS, now)).map((c) => c.key);
    expect(keys).toContain('nosales:F');
    expect(keys).not.toContain('nosales:Q');
  });
});
