// The Vending page's rules, ported from the clone kit's tests (VendingDashboardTest.php): money removed on the server,
// the public view anonymised, the URL not trusted, recount validation, and recounts replacing Haha's counts until
// Haha records a newer operation.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { MONEY_KEYS, withoutMoney } from '@/lib/server/strip';
import { anonymize, publicAliases } from '@/lib/server/anonymize';
import { RecountError, recordRecount } from '@/lib/server/recount';
import { machineStock } from '@/lib/server/stock';
import { evaluateAlerts } from '@/lib/server/alerts';
import { alertsView, machineView, machinesView, overviewView, salesView, stockView } from '@/lib/server/views';
import { parseState, tabsFor } from '@/components/vending/state';
import { createSession } from '@/lib/security/session';
import { resetDb } from './db';
import { makeUser } from './security/helpers';

let token = '';
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (token ? { value: token } : undefined), set: () => undefined, delete: () => undefined }),
  headers: async () => new Headers({ 'x-real-ip': '127.0.0.1', 'user-agent': 'vitest' }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
vi.mock('@/lib/server/notify', async (orig) => ({ ...(await orig<object>()), broadcast: vi.fn(async () => ({ sent: [], errors: [] })) }));

const HTD_TOKEN = 'htd-test-token-0123456789abcdef0123456789';

async function seed() {
  await prisma.machine.create({ data: { id: 'B1', name: 'Alpha Lobby Cooler', isOnline: true } });
  await prisma.machine.create({ data: { id: 'B2', name: 'Elsewhere Gym Cooler', isOnline: true } });
  await prisma.product.createMany({ data: [{ id: 'P1', name: 'Granola Bar', price: '2.5', cost: '1' }, { id: 'P2', name: 'Lemonade', price: '3', cost: '1.2' }] });
  await prisma.slot.createMany({
    data: [
      { machineId: 'B1', rack: 'A', row: 1, col: 1, productId: 'P1', productName: 'Granola Bar', stock: -3 },
      { machineId: 'B1', rack: 'A', row: 1, col: 2, productId: 'P2', productName: 'Lemonade', stock: 1 },
      { machineId: 'B1', rack: 'A', row: 2, col: 1, productId: 'P2', productName: 'Lemonade', stock: 1 },
      { machineId: 'B2', rack: 'A', row: 1, col: 1, productId: 'P1', productName: 'Granola Bar', stock: 5 },
    ],
  });
}

async function sell(machineId: string, productId: string, quantity: number, at = new Date()) {
  const id = `S-${Math.random().toString(36).slice(2)}`;
  await prisma.sale.create({
    data: {
      id, machineId, saleAt: at, status: 'PAID', total: String(2.5 * quantity), units: quantity, raw: {},
      items: { create: { line: 0, machineId, saleAt: at, paid: true, productId, productName: productId, quantity, price: '2.5', subTotal: String(2.5 * quantity) } },
    },
  });
}

const deepKeys = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => deepKeys(x, out));
  else if (v && typeof v === 'object' && !(v instanceof Date)) for (const [k, x] of Object.entries(v)) (out.add(k), deepKeys(x, out));
  return out;
};

beforeEach(async () => {
  await resetDb();
  await seed();
});

describe('money is removed on the server for everyone but admins', () => {
  it('leaves no price, cost, revenue or total anywhere, and keeps orders and units', async () => {
    await sell('B1', 'P2', 2);
    for (const [view, data] of [
      ['overview', await overviewView(['B1', 'B2'], false)],
      ['machine', (await machineView('B1', ['B1', 'B2']))!],
      ['stock', await stockView(['B1', 'B2'])],
      ['sales', await salesView(['B1', 'B2'], { range: '7d' })],
    ] as const) {
      const clean = withoutMoney(data as Record<string, unknown>);
      const keys = deepKeys(clean);
      expect([...keys].filter((k) => (MONEY_KEYS as readonly string[]).includes(k)), view).toEqual([]);
      if (view !== 'stock') expect(keys.has('orders'), view).toBe(true);
    }
    const o = withoutMoney(await overviewView(['B1'], false));
    expect(o.today).toEqual({ orders: 1, units: 2 });
    expect(o.trend.at(-1)).toMatchObject({ orders: 1 });
  });
  it('keeps what restockers need, and dates as dates', async () => {
    const stock = withoutMoney(await stockView(['B1']));
    expect(stock.machines[0]!.items.map((i: { productId: string; stock: number; suggest: number }) => [i.productId, i.stock, i.suggest])).toEqual([
      ['P1', -3, 3],
      ['P2', 2, 1],
    ]);
    const at = new Date('2026-12-01T00:00:00Z');
    expect(withoutMoney({ open: [{ openedAt: at, revenue: 3, orders: 2 }] })).toEqual({ open: [{ openedAt: at, orders: 2 }] });
  });
  it('takes amounts out of text too: an unpaid-order alert keeps its title without the dollars', async () => {
    await prisma.sale.create({ data: { id: 'S-UNPAID', machineId: 'B1', saleAt: new Date(), status: 'UNPAID', total: '12.5', units: 1, raw: {} } });
    await evaluateAlerts();
    const admin = await alertsView(['B1', 'B2'], true);
    expect(JSON.stringify(admin)).toContain('$12.50');
    const clean = withoutMoney(admin);
    expect(JSON.stringify(clean)).not.toMatch(/\$\s?\d/);
    expect(clean.open.find((a: { type: string }) => a.type === 'PAYMENT')).toMatchObject({ title: 'Alpha Lobby Cooler: unpaid order' });
    expect(withoutMoney('Refund -$3.00, then $1,204.75 and $5')).toBe('Refund, then and');
  });
});

describe('the cooler on Today', () => {
  it('shows the picked machine, else the first; the HTD API leaves it out; no prices without money', async () => {
    expect((await overviewView(['B1', 'B2'], false)).cooler).toBeNull();
    expect((await overviewView(['B1', 'B2'], false, null)).cooler?.machineId).toBe('B1');
    expect((await overviewView(['B1', 'B2'], false, 'nope')).cooler?.machineId).toBe('B1');
    const o = await overviewView(['B1', 'B2'], false, 'B1');
    expect(o.cooler!.slots.map((x) => [x.rack, x.row, x.col, x.productId])).toEqual([
      ['A', 1, 1, 'P1'],
      ['A', 1, 2, 'P2'],
      ['A', 2, 1, 'P2'],
    ]);
    expect(o.cooler!.items.map((i) => [i.productId, i.stock])).toEqual([
      ['P1', -3],
      ['P2', 2],
    ]);
    expect(deepKeys(withoutMoney(o.cooler)).has('price')).toBe(false);
    expect((await overviewView(['B1', 'B2'], false, 'B2')).cooler).toMatchObject({ machineId: 'B2', items: [{ productId: 'P1', stock: 5 }] });
  });
});

describe('the public view', () => {
  it('numbers machines by Haha id and maps the alias back', async () => {
    const a = await publicAliases();
    expect(a.toAlias.get('B1')).toEqual({ id: 'M1', name: 'Machine 1' });
    expect(a.toReal.get('M2')).toBe('B2');
  });
  it('leaves no machine name, address, sticker number, rack id or person anywhere', async () => {
    await prisma.machine.update({ where: { id: 'B1' }, data: { location: '350 Warren St', notes: 'Door code 1234', networkCard: '8901', displayName: 'Alpha Lobby' } });
    await recordRecount({ machineId: 'B1', by: 'restocker@example.test', counts: [{ productId: 'P1', count: 4 }] });
    await prisma.alert.create({ data: { key: 'x', type: 'RESTOCK_DUE', severity: 'WARNING', machineId: 'B1', title: 'Alpha Lobby: last restock 9 days ago', detail: 'Last restocked by asiahgreen.' } });
    const a = await publicAliases();
    const views = [
      await overviewView(['B1', 'B2'], false, null),
      await machinesView(['B1', 'B2']),
      (await machineView('B1', ['B1', 'B2']))!,
      await stockView(['B1', 'B2']),
      await alertsView(['B1', 'B2'], false),
    ];
    for (const v of views) {
      const json = JSON.stringify(anonymize(withoutMoney(v as Record<string, unknown>), a));
      for (const secret of ['Alpha Lobby', 'Elsewhere Gym', '350 Warren', 'Door code', '8901', 'restocker@', 'asiahgreen', '"B1"', '"B2"']) expect(json).not.toContain(secret);
    }
    const machine = anonymize(withoutMoney((await machineView('B1', ['B1', 'B2']))!), a);
    expect(machine.machine).toMatchObject({ id: 'M1', name: 'Machine 1', location: '', notes: null });
    expect(machine.slots.map((x: { rack: string }) => x.rack)).toEqual(['A', 'A', 'A']);
    expect(machine.stock.map((x: { name: string }) => x.name).sort()).toEqual(['Granola Bar', 'Lemonade']);
    const alerts = anonymize(await alertsView(['B1'], false), a);
    expect(alerts.open[0]).toMatchObject({ title: 'Machine 1: last restock 9 days ago', detail: null, machineId: 'M1', machineName: 'Machine 1' });
  });
});

describe('the URL is not trusted', () => {
  it('sends a tab the viewer may not have back to Today, and checks every value against its list', () => {
    expect(parseState({ tab: 'sales' }, tabsFor()).tab).toBe('sales');
    expect(parseState({ tab: 'sales' }, ['overview', 'stock']).tab).toBe('overview');
    expect(parseState({ tab: 'link' }, tabsFor()).tab).toBe('overview');
    const s = parseState({ range: 'forever', status: 'evil', salesView: 'x', alertsView: 'y', ordersPage: '99999', search: ` ${'a'.repeat(150)} `, machine: "B1' OR 1=1", from: '2026-12-10', to: '2026-12-01' }, tabsFor());
    expect(s).toMatchObject({ range: '30d', status: 'paid', salesView: 'sales', alertsView: 'open', ordersPage: 1000, machine: null, from: null, to: null });
    expect(s.search).toHaveLength(100);
    expect(parseState({ ordersPage: '-4' }, tabsFor()).ordersPage).toBe(1);
    expect(parseState({ from: '2026-12-01', to: '2026-12-10' }, tabsFor())).toMatchObject({ from: '2026-12-01', to: '2026-12-10' });
  });
});

describe('recounts', () => {
  it('replace Haha counts: stock is the count minus what sold since, marked as a recount', async () => {
    const r = await recordRecount({ machineId: 'B1', by: 'Restocker@Example.test', counts: [{ productId: 'P1', count: 10 }] });
    expect(r.counted).toBe(1);
    await sell('B1', 'P1', 3);
    const items = (await machineStock(2, 7, 'B1')).get('B1')!;
    const p1 = items.find((i) => i.productId === 'P1')!;
    expect(p1).toMatchObject({ stock: 7, source: 'count', hahaStock: -3 });
    expect(items.find((i) => i.productId === 'P2')).toMatchObject({ stock: 2, source: 'haha' });
    const visit = await prisma.restockVisit.findFirstOrThrow({ where: { machineId: 'B1' } });
    expect(visit.userEmail).toBe('restocker@example.test');
  });
  it('step aside once Haha records a newer stock operation', async () => {
    await recordRecount({ machineId: 'B1', by: 'a@example.test', counts: [{ productId: 'P1', count: 10 }] });
    await prisma.restockRecord.create({ data: { id: 'op1', machineId: 'B1', opType: 1, opLabel: 'Restock', at: new Date(Date.now() + 1000) } });
    const p1 = (await machineStock(2, 7, 'B1')).get('B1')!.find((i) => i.productId === 'P1')!;
    expect(p1).toMatchObject({ stock: -3, source: 'haha' });
  });
  it('are validated: products on the machine only, whole numbers 0 to 999, at least one, a live machine', async () => {
    const bad = (input: Parameters<typeof recordRecount>[0]) => expect(recordRecount(input)).rejects.toBeInstanceOf(RecountError);
    await bad({ machineId: 'B1', by: 'a@example.test', counts: [] });
    await bad({ machineId: 'B1', by: 'a@example.test', counts: [{ productId: 'P9', count: 1 }] });
    await bad({ machineId: 'B1', by: 'a@example.test', counts: [{ productId: 'P1', count: 1000 }] });
    await bad({ machineId: 'B1', by: 'a@example.test', counts: [{ productId: 'P1', count: 1.5 }] });
    await bad({ machineId: 'B9', by: 'a@example.test', counts: [{ productId: 'P1', count: 1 }] });
    expect(await prisma.stockCount.count()).toBe(0);
  });
});

describe('the recount action (Stock tab)', () => {
  it('skips blank boxes, refuses bad numbers, needs one count, and saves as the signed-in person', async () => {
    const { saveRecountAction } = await import('@/app/(app)/actions/recount');
    const u = await makeUser('editor@example.test', 'EDITOR');
    token = (await createSession({ userId: u.id, mfaVerified: true, ip: '127.0.0.1', userAgent: 'vitest' })).token;
    expect(await saveRecountAction('B1', { pP1: '', pP2: ' ' })).toMatchObject({ ok: false, message: 'Enter at least one count.' });
    expect(await saveRecountAction('B1', { pP1: '2.5' })).toMatchObject({ ok: false, message: 'Counts must be whole numbers from 0 to 999.' });
    expect(await saveRecountAction('B1', { pP1: '-1' })).toMatchObject({ ok: false });
    expect(await saveRecountAction('B1', { pP1: '1000' })).toMatchObject({ ok: false });
    expect(await saveRecountAction('B1', { 'p x': '3' })).toMatchObject({ ok: false, message: 'Enter at least one count.' });
    const ok = await saveRecountAction('B1', { pP1: '4', pP2: '', pP3x: '' });
    expect(ok).toMatchObject({ ok: true });
    expect(await prisma.stockCount.findMany({ select: { productId: true, count: true, userEmail: true } })).toEqual([{ productId: 'P1', count: 4, userEmail: 'editor@example.test' }]);
    const viewer = await makeUser('viewer@example.test', 'VIEWER');
    token = (await createSession({ userId: viewer.id, mfaVerified: true, ip: '127.0.0.1', userAgent: 'vitest' })).token;
    expect((await saveRecountAction('B1', { pP1: '9' }))?.message).toMatch(/permission/i);
    token = '';
  });
});

describe('POST /api/htd/restocks (the HTD backend recount)', () => {
  const post = async (query: string, body: unknown, auth = `Bearer ${HTD_TOKEN}`) => {
    process.env.HTD_API_TOKEN = HTD_TOKEN;
    const { POST } = await import('@/app/api/htd/restocks/route');
    return POST(new Request(`http://x/api/htd/restocks${query}`, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  };
  it('records a recount for a machine in scope, by the HTD user', async () => {
    const r = await post('?machines=B1,B2', { machineId: 'B1', by: 'manager@happytodeliver.test', counts: [{ productId: 'P2', count: 6 }] });
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ ok: true, counted: 1 });
    const v = await prisma.restockVisit.findFirstOrThrow();
    expect(v.userEmail).toBe('manager@happytodeliver.test');
  });
  it('refuses a machine outside the scope, a bad body, a bad count, and a missing token', async () => {
    expect((await post('?machines=B2', { machineId: 'B1', by: 'm@x.test', counts: [{ productId: 'P1', count: 1 }] })).status).toBe(404);
    expect((await post('?machines=B1', { machineId: 'B1', counts: [] })).status).toBe(400);
    expect((await post('?machines=B1', { machineId: 'B1', by: 'm@x.test', counts: [{ productId: 'P1', count: 5000 }] })).status).toBe(400);
    expect((await post('?machines=B1', { machineId: 'B1', by: 'm@x.test', counts: [{ productId: 'P1', count: 1 }] }, 'Bearer nope')).status).toBe(401);
    expect(await prisma.stockCount.count()).toBe(0);
  });
});
