// The home page's live data: anonymised, no money, no people.
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';
import { MONEY_KEYS } from '@/lib/server/strip';
import { resetDb } from './db';

beforeEach(async () => {
  await resetDb();
  await prisma.machine.createMany({
    data: [
      { id: 'B1', name: 'Alpha Lobby Cooler', isOnline: true },
      { id: 'B2', name: 'Elsewhere Gym Cooler', isOnline: true },
      { id: 'B3', name: 'Third Place Cooler', isOnline: false },
    ],
  });
  await prisma.product.create({ data: { id: 'P1', name: 'Granola Bar', price: '2.5', cost: '1', image: '/img/p1.jpg?imageMogr2/format/webp' } });
  await prisma.slot.createMany({
    data: [
      { machineId: 'B1', rack: 'A', row: 1, col: 1, productId: 'P1', productName: 'Granola Bar', stock: 6 },
      { machineId: 'B2', rack: 'A', row: 1, col: 1, productId: 'P1', productName: 'Granola Bar', stock: 2 },
    ],
  });
  await prisma.sale.create({
    data: {
      id: 'S1', machineId: 'B1', saleAt: new Date(), status: 'PAID', total: '12.5', units: 5, raw: {},
      items: { create: { line: 0, machineId: 'B1', saleAt: new Date(), paid: true, productId: 'P1', productName: 'Granola Bar', quantity: 5, price: '2.5', subTotal: '12.5' } },
    },
  });
});

describe('the home page', () => {
  it('shows live numbers and a cooler with no money, no machine names and no people', async () => {
    await prisma.machine.update({ where: { id: 'B1' }, data: { location: '350 Warren St', displayName: 'Alpha Lobby' } });
    const { landingData } = await import('@/lib/server/landing');
    const d = await landingData();
    expect(d.stats).toMatchObject({ machines: 3, online: 2, ordersToday: 1, unitsToday: 5 });
    expect(d.preview?.machine.name).toMatch(/^Machine \d$/);
    expect(d.top).toEqual([{ name: 'Granola Bar', image: 'https://overseas-resource-cdn.hahabianli.com/img/p1.jpg?imageMogr2/format/webp', units: 5 }]);
    const json = JSON.stringify(d);
    for (const secret of ['Alpha Lobby', 'Elsewhere Gym', 'Third Place', '350 Warren', '"B1"', '"B2"', '"B3"', '12.5']) expect(json).not.toContain(secret);
    const keys = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) (keys.add(k), walk(x));
    };
    walk(d);
    expect([...keys].filter((k) => (MONEY_KEYS as readonly string[]).includes(k))).toEqual([]);
  });
});
