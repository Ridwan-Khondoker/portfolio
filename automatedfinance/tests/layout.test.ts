// Saved dashboard layouts: per person, validated against the widget list, never widening what a role can see.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { createSession } from '@/lib/security/session';
import { DASHBOARD, DEFAULT_ORDER, packRow, packedSpans, resolveOrder } from '@/lib/dashboard/widgets';
import { loadDashboardOrder } from '@/lib/server/dashboard-layout';
import { resetDb } from './db';
import { makeUser } from './security/helpers';

let token = '';
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (token ? { value: token } : undefined), set: () => undefined, delete: () => undefined }),
  headers: async () => new Headers({ 'x-real-ip': '127.0.0.1', 'user-agent': 'vitest' }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));

const { saveDashboardLayoutAction, resetDashboardLayoutAction } = await import('@/app/(app)/actions/layout');

async function signIn(email: string, role: 'VIEWER' | 'EDITOR' | 'ADMIN') {
  const u = await makeUser(email, role, { totp: false });
  token = (await createSession({ userId: u.id, mfaVerified: true, ip: '127.0.0.1', userAgent: 'vitest' })).token;
  return u;
}

function form(order: unknown) {
  const fd = new FormData();
  fd.set('order', typeof order === 'string' ? order : JSON.stringify(order));
  return fd;
}

const viewerDefault = resolveOrder(null, 'VIEWER');
const editorDefault = resolveOrder(null, 'EDITOR');

describe('dashboard layouts', () => {
  beforeEach(async () => {
    await resetDb();
    token = '';
  });

  it('a new person gets the default order for their role', async () => {
    const u = await signIn('fresh@example.test', 'VIEWER');
    expect(await loadDashboardOrder(u.id, 'VIEWER')).toEqual({ order: viewerDefault, saved: false });
    expect(viewerDefault).not.toContain('activity');
    expect(editorDefault).toContain('activity');
  });

  it('saves an order and loads it back', async () => {
    const u = await signIn('saver@example.test', 'EDITOR');
    const mine = [...editorDefault].reverse();
    const r = await saveDashboardLayoutAction(null, form(mine));
    expect(r).toMatchObject({ ok: true });
    expect(await loadDashboardOrder(u.id, 'EDITOR')).toEqual({ order: mine, saved: true });
    const row = await prisma.dashboardLayout.findUniqueOrThrow({ where: { userId_dashboard: { userId: u.id, dashboard: DASHBOARD } } });
    expect(row.layout).toEqual({ order: mine });
  });

  it('keeps each person’s layout separate', async () => {
    const a = await signIn('a@example.test', 'VIEWER');
    const aOrder = [viewerDefault[1]!, viewerDefault[0]!, ...viewerDefault.slice(2)];
    await saveDashboardLayoutAction(null, form(aOrder));
    const b = await signIn('b@example.test', 'VIEWER');
    const bOrder = [...viewerDefault].reverse();
    await saveDashboardLayoutAction(null, form(bOrder));
    expect((await loadDashboardOrder(a.id, 'VIEWER')).order).toEqual(aOrder);
    expect((await loadDashboardOrder(b.id, 'VIEWER')).order).toEqual(bOrder);
    // Resetting b leaves a alone.
    await resetDashboardLayoutAction(null, new FormData());
    expect((await loadDashboardOrder(b.id, 'VIEWER')).order).toEqual(viewerDefault);
    expect((await loadDashboardOrder(a.id, 'VIEWER')).order).toEqual(aOrder);
  });

  it('rejects unknown ids, repeats, junk and oversized layouts without storing anything', async () => {
    await signIn('bad@example.test', 'ADMIN');
    for (const bad of [['kpi-total', 'not-a-widget'], ['kpi-total', 'kpi-total'], [], 'not json', { order: ['kpi-total'] }, Array(60).fill('kpi-total'), [42]]) {
      const r = await saveDashboardLayoutAction(null, form(bad));
      expect(r?.ok, JSON.stringify(bad)).toBe(false);
    }
    expect(await prisma.dashboardLayout.count()).toBe(0);
  });

  it('reset removes the saved layout and returns the default', async () => {
    const u = await signIn('reset@example.test', 'EDITOR');
    await saveDashboardLayoutAction(null, form([...editorDefault].reverse()));
    const r = await resetDashboardLayoutAction(null, new FormData());
    expect(r).toMatchObject({ ok: true, data: { order: editorDefault } });
    expect(await prisma.dashboardLayout.count()).toBe(0);
    expect(await loadDashboardOrder(u.id, 'EDITOR')).toEqual({ order: editorDefault, saved: false });
  });

  it('a saved layout never shows a widget the role may not see', async () => {
    const u = await signIn('viewer@example.test', 'VIEWER');
    // A viewer sends an order that names the editor-only activity feed: it is dropped, not stored.
    await saveDashboardLayoutAction(null, form(['activity', ...viewerDefault]));
    expect((await prisma.dashboardLayout.findFirstOrThrow()).layout).toEqual({ order: viewerDefault });
    // Even a stored row that names it (e.g. saved while the person was an Editor) is filtered on load.
    await prisma.dashboardLayout.update({ where: { userId_dashboard: { userId: u.id, dashboard: DASHBOARD } }, data: { layout: { order: ['activity', ...viewerDefault] } } });
    expect((await loadDashboardOrder(u.id, 'VIEWER')).order).toEqual(viewerDefault);
  });

  it('signed-out callers are refused', async () => {
    token = '';
    expect(await saveDashboardLayoutAction(null, form(viewerDefault))).toMatchObject({ ok: false, message: expect.stringMatching(/session has ended/i) });
    expect(await resetDashboardLayoutAction(null, new FormData())).toMatchObject({ ok: false, message: expect.stringMatching(/session has ended/i) });
    expect(await prisma.dashboardLayout.count()).toBe(0);
  });
});

describe('layout helpers', () => {
  it('slots widgets added since a layout was saved in at their default place', () => {
    const saved = DEFAULT_ORDER.filter((id) => id !== 'margin' && id !== 'activity').reverse();
    const out = resolveOrder(saved, 'ADMIN');
    expect(new Set(out)).toEqual(new Set(DEFAULT_ORDER));
    expect(out.length).toBe(DEFAULT_ORDER.length);
    // margin follows its default predecessor (profit-bars) wherever that now sits.
    expect(out.indexOf('margin')).toBe(out.indexOf('profit-bars') + 1);
  });

  it('widens the last card of each row so rows are always full', () => {
    const spans = { a: 8, b: 4, c: 6, d: 3, e: 8 } as Record<string, number>;
    const packed = packRow(['a', 'b', 'c', 'd', 'e'], 12, (id) => spans[id]!);
    // a+b fill row one; c+d leave 3, so d widens to 6; e is alone and fills its row.
    expect(Object.fromEntries(packed)).toEqual({ a: 8, b: 4, c: 6, d: 6, e: 12 });
    for (const role of ['VIEWER', 'EDITOR'] as const) {
      const order = resolveOrder(null, role);
      const p = packedSpans(order);
      for (const [key, cols] of [['lg', 12], ['md', 6]] as const) {
        const total = order.reduce((a, id) => a + p.get(id)![key], 0);
        expect(total % cols, `${role} ${key}`).toBe(0);
      }
    }
  });
});
