// Acceptance test 7 (HTTP level, against a production build): every non-public route returns 401 or redirects when
// logged out; viewers and editors cannot reach higher-role pages or APIs; lockout, timeouts, CSRF and headers hold.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';
import { totpAt } from '@/lib/security/totp';
import { resetDb } from '../db';
import { makeUser, PASSWORD } from './helpers';

const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const ORIGIN = { origin: BASE };
const manifestPath = path.join(process.cwd(), '.next', 'app-path-routes-manifest.json');
const hasBuild = fs.existsSync(manifestPath);
const suite = hasBuild ? describe : describe.skip;
if (!hasBuild) console.warn('[security] no production build found: run `npm run build` first (npm run test:security does this).');

let server: ChildProcess | null = null;
const TOKEN = 'A'.repeat(43);
// Bearer token for the HTD backend's read-only API (/api/htd/*).
const HTD_TOKEN = 'htd-test-token-0123456789abcdef0123456789';

function routes() {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, string>;
  return [...new Set(Object.values(manifest))]
    .filter((r) => !r.startsWith('/_'))
    .map((r) => r.replace('[token]', TOKEN).replace('[batchId]', 'cmissingbatch0000000000000').replace('[id]', 'missing'));
}
// The home page, the Vending dashboard and their artwork (favicon, cooler photos) are public; see public-routes.ts.
const isPublic = (p: string) => p === '/' || p === '/dashboard' || p === '/icon.svg' || p === '/login' || p.startsWith('/invite/') || p.startsWith('/reset/') || p.startsWith('/api/auth/');
// Haha's webhook authenticates by HMAC signature instead of a session (tested on its own below).
const isWebhook = (p: string) => p === '/api/webhooks/haha';

async function req(p: string, init: RequestInit & { cookie?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set('cookie', init.cookie);
  return fetch(BASE + p, { ...init, headers, redirect: 'manual' });
}

function cookieFrom(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  return raw.map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
}

let stepOffset = 0;
async function signIn(email: string, secret: string): Promise<string> {
  const r1 = await req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ email, password: PASSWORD }) });
  expect(r1.status, await r1.clone().text()).toBe(200);
  const pending = cookieFrom(r1);
  // Codes can't be replayed, so repeated test sign-ins within one 30-second step clear the replay marker first
  // (the replay guard itself is tested separately below).
  await prisma.user.update({ where: { email }, data: { totpLastStep: null } });
  const code = totpAt(secret, Date.now() + (stepOffset++ % 2) * 30_000);
  const r2 = await req('/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ code }), cookie: pending });
  expect(r2.status, await r2.clone().text()).toBe(200);
  return cookieFrom(r2);
}

suite('acceptance 7: access control (production build over HTTP)', () => {
  let viewer: Awaited<ReturnType<typeof makeUser>>;
  let editor: Awaited<ReturnType<typeof makeUser>>;
  let admin: Awaited<ReturnType<typeof makeUser>>;

  beforeAll(async () => {
    await resetDb();
    viewer = await makeUser('viewer@example.test', 'VIEWER');
    editor = await makeUser('editor@example.test', 'EDITOR');
    admin = await makeUser('admin@example.test', 'ADMIN');
    // One machine with a sale, so "no dollar amounts for non-admins" is checked against real figures.
    await prisma.machine.create({ data: { id: 'B1', name: 'Test Cooler', isOnline: true } });
    await prisma.product.create({ data: { id: 'P1', name: 'Test Soda', price: '2.5', cost: '1' } });
    await prisma.slot.create({ data: { machineId: 'B1', rack: 'A', row: 1, col: 1, productId: 'P1', productName: 'Test Soda', stock: 4 } });
    await prisma.sale.create({ data: { id: 'S1', machineId: 'B1', saleAt: new Date(), status: 'PAID', total: '12.5', units: 5, raw: {}, items: { create: { line: 0, machineId: 'B1', saleAt: new Date(), paid: true, productId: 'P1', productName: 'Test Soda', quantity: 5, price: '2.5', subTotal: '12.5' } } } });
    server = spawn('npx', ['next', 'start', '-p', String(PORT)], {
      env: { ...process.env, APP_URL: BASE, NODE_ENV: 'production', DISABLE_SCHEDULER: '1', HTD_API_TOKEN: HTD_TOKEN },
      stdio: 'ignore',
      detached: true,
    });
    for (let i = 0; i < 120; i++) {
      try {
        const r = await fetch(`${BASE}/login`);
        if (r.status === 200) return;
      } catch {
        /* not up yet */
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('server did not start');
  });

  afterAll(() => {
    if (server?.pid) process.kill(-server.pid, 'SIGTERM');
  });

  it('every non-public route redirects (pages) or returns 401 (APIs) when logged out', async () => {
    const all = [...routes(), '/does-not-exist', '/api/does-not-exist', '/.env', '/package.json', '/prisma/schema.prisma', '/.env.example'];
    const failures: string[] = [];
    for (const p of all) {
      if (isPublic(p) || isWebhook(p)) continue;
      const api = p.startsWith('/api/');
      const get = await req(p);
      if (api ? get.status !== 401 : !(get.status === 302 && (get.headers.get('location') ?? '').includes('/login'))) failures.push(`GET ${p} -> ${get.status} ${get.headers.get('location') ?? ''}`);
      const post = await req(p, { method: 'POST', headers: { ...ORIGIN, 'content-type': 'application/x-www-form-urlencoded' }, body: 'x=1' });
      if (post.status !== 401) failures.push(`POST ${p} -> ${post.status}`);
      const body = await get.text();
      if (/\$\d{1,3}(,\d{3})+/.test(body)) failures.push(`GET ${p} leaked a dollar figure`);
    }
    expect(failures).toEqual([]);
  });

  it('public routes are only the login, invite and reset pages and the auth API', async () => {
    expect((await req('/login')).status).toBe(200);
    expect((await req(`/invite/${TOKEN}`)).status).toBe(200); // renders "link not valid", no data
    expect((await req(`/reset/${TOKEN}`)).status).toBe(200);
    const pub = routes().filter((p) => isPublic(p) || isWebhook(p));
    expect(pub.every((p) => p === '/' || p === '/dashboard' || p === '/icon.svg' || p === '/login' || /^\/(invite|reset)\//.test(p) || p.startsWith('/api/auth/') || isWebhook(p))).toBe(true);
  });

  it('the home page is public: live numbers and one cooler, anonymised, no people, no money', async () => {
    const r = await req('/');
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('Get a free machine');
    expect(html).not.toMatch(/\$\d[\d,]*\.\d\d/);
    expect(html).not.toContain('Test Cooler');
    expect(html).not.toMatch(/\\?"(revenue|todayRevenue|price|total|avgOrder|subTotal|cost)\\?":/);
    expect(html).toContain('/images/vending/og-card.png');
    expect((await req('/images/vending/og-card.png')).status).toBe(200);
    // Old dashboard links (the dashboard used to live at /) still land on the right tab.
    const old = await req('/?tab=stock&machine=M1');
    expect([307, 308]).toContain(old.status);
    expect(old.headers.get('location')).toMatch(/\/dashboard\?tab=stock&machine=M1$/);
  });

  it('signed out, the Vending page is public: machines anonymised, no people, no money', async () => {
    for (const p of ['/dashboard', '/dashboard?tab=machines', '/dashboard?tab=stock', '/dashboard?tab=alerts', '/dashboard?tab=sales', '/dashboard?tab=sales&salesView=orders', '/dashboard?machine=M1']) {
      const r = await req(p);
      expect(r.status, p).toBe(200);
      const html = await r.text();
      expect(html, p).not.toMatch(/\$\d[\d,]*\.\d\d/);
      expect(html, p).not.toContain('Test Cooler');
      expect(html, p).not.toMatch(/\\?"(revenue|todayRevenue|price|total|avgOrder|subTotal|cost)\\?":/);
      expect(html, p).toContain('Public view.');
    }
    expect(await (await req('/dashboard?machine=M1')).text()).toContain('Machine 1');
    // Real machine ids don't work signed out, and recounts need a session.
    expect(await (await req('/dashboard?machine=B1')).text()).toContain('That machine was not found.');
    expect(await (await req('/images/vending/lux-life-cooler.webp')).status).toBe(200);
    for (const p of ['/products', '/settings', '/users', '/account', '/businesses', '/leads']) expect((await req(p)).status, p).toBe(302);
  });

  it('the Haha webhook refuses GETs, unsigned and wrongly signed calls, and is off without a secret', async () => {
    expect((await req('/api/webhooks/haha')).status).toBe(403);
    const body = JSON.stringify({ eventType: 'order.sync' });
    // No HAHA_WEBHOOK_SECRET in the test server: the endpoint doesn't exist as far as callers can tell.
    expect((await req('/api/webhooks/haha', { method: 'POST', headers: { 'content-type': 'application/json' }, body })).status).toBe(404);
    expect((await req('/api/webhooks/haha', { method: 'POST', headers: { 'content-type': 'application/json', 'x-webhook-signature': 'f'.repeat(64) }, body })).status).toBe(404);
    expect(await prisma.webhookEvent.count()).toBe(0);
  });

  it('the HTD API needs its bearer token (a signed-in session is not enough), is read-only but for recounts, and needs a machine list', async () => {
    const paths = routes().filter((p) => p.startsWith('/api/htd/'));
    expect(paths.length).toBeGreaterThanOrEqual(8);
    const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
    const cookie = await signIn(admin.email, admin.secret);
    for (const p of paths) {
      expect((await req(p)).status, p).toBe(401);
      expect((await req(p, { headers: bearer('wrong-token-0123456789abcdef0123456789') })).status, p).toBe(401);
      expect((await req(p, { cookie })).status, p).toBe(401);
      // The one write is the shelf recount; it still needs a machine list (400 without one).
      expect((await req(p, { method: 'POST', headers: { ...bearer(HTD_TOKEN), ...ORIGIN } })).status, p).toBe(p === '/api/htd/restocks' ? 400 : 401);
    }
    expect((await req('/api/htd/restocks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(401);
    expect((await req('/api/htd/catalog', { headers: bearer(HTD_TOKEN) })).status).toBe(200);
    expect((await req('/api/htd/overview', { headers: bearer(HTD_TOKEN) })).status).toBe(400);
    expect((await req('/api/htd/overview?machines=bad%20id', { headers: bearer(HTD_TOKEN) })).status).toBe(400);
    const overview = await req('/api/htd/overview?machines=', { headers: bearer(HTD_TOKEN) });
    expect(overview.status).toBe(200);
    expect(((await overview.json()) as { machines: unknown[] }).machines).toEqual([]);
    expect((await req('/api/htd/machines/B1?machines=B2', { headers: bearer(HTD_TOKEN) })).status).toBe(404);
  });

  it('sets security headers on every response, including redirects and 401s', async () => {
    for (const p of ['/login', '/', '/dashboard', '/api/export/orders', '/icon.svg']) {
      const r = await req(p);
      expect(r.headers.get('x-frame-options'), p).toBe('DENY');
      expect(r.headers.get('referrer-policy'), p).toBe('no-referrer');
      expect(r.headers.get('x-robots-tag'), p).toContain('noindex');
      expect(r.headers.get('x-content-type-options'), p).toBe('nosniff');
    }
    const csp = (await req('/login')).headers.get('content-security-policy') ?? '';
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-eval');
  });

  it('blocks cross-site state changes (CSRF)', async () => {
    const noOrigin = await req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(noOrigin.status).toBe(403);
    const evil = await req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' });
    expect(evil.status).toBe(403);
  });

  it('uses one generic error and locks an account after 5 failures (from any IP)', async () => {
    let ip = 20;
    const attempt = (email: string, password: string, fromIp = `10.0.1.${ip++}`) =>
      req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN, 'x-real-ip': fromIp }, body: JSON.stringify({ email, password }) });
    const unknown = await attempt('nobody@example.test', 'wrong-password-123');
    const wrong = await attempt('viewer@example.test', 'wrong-password-123');
    expect(unknown.status).toBe(401);
    expect((await unknown.json()).error).toBe((await wrong.json()).error);
    for (let i = 0; i < 4; i++) expect((await attempt('viewer@example.test', 'wrong-password-123')).status).toBe(401);
    // 5 failures on the account (each from a different IP): even the right password is refused for 15 minutes.
    const locked = await attempt('viewer@example.test', PASSWORD);
    expect(locked.status).toBe(429);
    await prisma.rateLimit.deleteMany();
  });

  it('locks an IP after 5 failures across accounts', async () => {
    const fromOneIp = (email: string, password: string) =>
      req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN, 'x-real-ip': '10.0.2.1' }, body: JSON.stringify({ email, password }) });
    for (let i = 0; i < 5; i++) await fromOneIp(`guess${i}@example.test`, 'wrong-password-123');
    expect((await fromOneIp(editor.email, PASSWORD)).status).toBe(429);
    await prisma.rateLimit.deleteMany();
  });

  it('a 2FA code cannot be used twice', async () => {
    await prisma.user.update({ where: { id: admin.id }, data: { totpLastStep: null } });
    const code = totpAt(admin.secret, Date.now());
    const once = async () => {
      const r1 = await req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ email: admin.email, password: PASSWORD }) });
      return req('/api/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ code }), cookie: cookieFrom(r1) });
    };
    expect((await once()).status).toBe(200);
    expect((await once()).status).toBe(401);
    await prisma.rateLimit.deleteMany();
  });

  it('a password alone (no 2FA code yet) opens nothing for someone who uses 2FA', async () => {
    const r1 = await req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ email: viewer.email, password: PASSWORD }) });
    const pending = cookieFrom(r1);
    const r = await req('/account', { cookie: pending });
    expect(r.status).toBe(302);
    expect((await req('/api/export/orders', { cookie: pending })).status).toBe(401);
  });

  it('an invite is one step: choose a password and you are signed in (no forced 2FA)', async () => {
    const { createLink } = await import('@/lib/server/accounts');
    const token = await createLink({ kind: 'INVITE', email: 'newcomer@example.test', role: 'VIEWER' });
    expect((await req(`/invite/${token}`)).status).toBe(200);
    const mismatch = await req(`/api/auth/invite/${token}/password`, { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ password: PASSWORD, confirm: PASSWORD + 'x' }) });
    expect(mismatch.status).toBe(400);
    const weak = await req(`/api/auth/invite/${token}/password`, { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ password: 'password1234', confirm: 'password1234' }) });
    expect(weak.status).toBe(400);
    const r = await req(`/api/auth/invite/${token}/password`, { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ password: PASSWORD, confirm: PASSWORD }) });
    expect(r.status).toBe(200);
    expect((await r.json()).next).toBe('done');
    const c = cookieFrom(r);
    expect((await req('/dashboard', { cookie: c })).status).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'newcomer@example.test' } });
    expect(user.totpEnabled).toBe(false);
    // The link works once.
    const again = await req(`/api/auth/invite/${token}/password`, { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ password: PASSWORD, confirm: PASSWORD }) });
    expect(again.status).toBe(410);
  });

  it('someone without 2FA signs in with their password only', async () => {
    const u = await makeUser('no2fa@example.test', 'VIEWER', { totp: false });
    const r = await req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ email: u.email, password: PASSWORD }) });
    expect(r.status).toBe(200);
    expect((await r.json()).next).toBe('done');
    expect((await req('/dashboard', { cookie: cookieFrom(r) })).status).toBe(200);
  });

  it('when Settings requires 2FA, a password-only account must set it up before seeing anything', async () => {
    const u = await makeUser('mustenroll@example.test', 'EDITOR', { totp: false });
    await prisma.setting.upsert({ where: { key: 'twoFactorPolicy' }, create: { key: 'twoFactorPolicy', value: 'everyone' }, update: { value: 'everyone' } });
    try {
      const r = await req('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ email: u.email, password: PASSWORD }) });
      expect((await r.json()).next).toBe('enroll');
      const pending = cookieFrom(r);
      expect((await req('/account', { cookie: pending })).status).toBe(302);
      expect((await req('/api/export/orders', { cookie: pending })).status).toBe(401);
      const page = await req('/login', { cookie: pending });
      expect(await page.text()).toContain('Set up two-step verification');
      const { decrypt } = await import('@/lib/security/crypto');
      const pendingSecret = decrypt((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).totpPendingEnc!);
      const bad = await req('/api/auth/enroll', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ code: '000000' }), cookie: pending });
      expect(bad.status).toBe(400);
      const ok = await req('/api/auth/enroll', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGIN }, body: JSON.stringify({ code: totpAt(pendingSecret, Date.now()) }), cookie: pending });
      expect(ok.status).toBe(200);
      expect((await ok.json()).recoveryCodes).toHaveLength(8);
      expect((await req('/dashboard?tab=stock', { cookie: cookieFrom(ok) })).status).toBe(200);
    } finally {
      await prisma.setting.update({ where: { key: 'twoFactorPolicy' }, data: { value: 'optional' } });
    }
  });

  it('viewers see every tab but Sales, never a dollar amount, and no Admin pages or money APIs', async () => {
    const c = await signIn(viewer.email, viewer.secret);
    for (const p of ['/', '/dashboard', '/dashboard?tab=machines', '/dashboard?tab=stock', '/dashboard?tab=alerts', '/dashboard?machine=missing', '/dashboard?tab=sales', '/dashboard?tab=sales&salesView=orders', '/account']) {
      const r = await req(p, { cookie: c });
      expect(r.status, p).toBe(200);
      const html = await r.text();
      expect(html, p).not.toMatch(/\$\d[\d,]*\.\d\d/);
      expect(html, p).not.toMatch(/\\?"(revenue|todayRevenue|price|avgOrder|subTotal)\\?":/);
    }
    for (const p of ['/settings', '/users', '/products', '/businesses', '/leads']) {
      const r = await req(p, { cookie: c });
      expect([302, 303, 307], p).toContain(r.status);
      expect(r.headers.get('location') ?? '', p).toContain('denied=1');
    }
    // Old page addresses land on the matching tab.
    expect((await req('/machines/B1', { cookie: c })).headers.get('location')).toContain('/dashboard?machine=B1');
    expect((await req('/api/sync', { method: 'POST', headers: ORIGIN, cookie: c })).status).toBe(403);
    expect((await req('/api/export/orders', { cookie: c })).status).toBe(403);
  });

  it('editors see stock (no money) but not Admin pages', async () => {
    const c = await signIn(editor.email, editor.secret);
    const stock = await req('/dashboard?tab=stock', { cookie: c });
    expect(stock.status).toBe(200);
    expect(await stock.text()).not.toMatch(/\$\d[\d,]*\.\d\d/);
    for (const p of ['/settings', '/users', '/products', '/businesses', '/leads']) expect((await req(p, { cookie: c })).headers.get('location') ?? '', p).toContain('denied=1');
    expect((await req('/api/export/orders', { cookie: c })).status).toBe(403);
    // Role passes, CSRF token missing: still refused.
    expect((await req('/api/sync', { method: 'POST', headers: ORIGIN, cookie: c })).status).toBe(403);
  });

  it("a host business's people see only their own machines, no money, and no staff pages", async () => {
    await prisma.machine.create({ data: { id: 'B2', name: 'Other Cooler', isOnline: true } });
    const biz = await prisma.business.create({ data: { name: 'Host Co', machines: { connect: { id: 'B1' } } } });
    const host = await makeUser('host@example.test', 'VIEWER');
    await prisma.user.update({ where: { id: host.id }, data: { businessId: biz.id } });
    try {
      const c = await signIn(host.email, host.secret);
      for (const p of ['/dashboard', '/dashboard?tab=machines', '/dashboard?tab=stock', '/dashboard?tab=sales&salesView=orders']) {
        const r = await req(p, { cookie: c });
        expect(r.status, p).toBe(200);
        const html = await r.text();
        expect(html, p).not.toContain('Other Cooler');
        expect(html, p).not.toMatch(/\$\d[\d,]*\.\d\d/);
      }
      expect(await (await req('/dashboard', { cookie: c })).text()).toContain('Host Co');
      expect(await (await req('/dashboard?machine=B2', { cookie: c })).text()).toContain('That machine was not found.');
      expect(await (await req('/dashboard?machine=B1', { cookie: c })).text()).toContain('Test Cooler');
      for (const p of ['/settings', '/users', '/products', '/businesses', '/leads']) expect((await req(p, { cookie: c })).headers.get('location') ?? '', p).toContain('denied=1');
      expect((await req('/api/export/orders', { cookie: c })).status).toBe(403);
    } finally {
      await prisma.user.update({ where: { id: host.id }, data: { active: false } });
      await prisma.machine.update({ where: { id: 'B1' }, data: { businessId: null } });
      await prisma.machine.delete({ where: { id: 'B2' } });
    }
  });

  it('admins reach everything; sessions end on idle timeout, absolute timeout, deactivation and sign-out', async () => {
    const c = await signIn(admin.email, admin.secret);
    for (const p of ['/settings', '/users', '/products', '/businesses', '/leads', '/dashboard?tab=sales', '/dashboard?tab=sales&salesView=orders']) expect((await req(p, { cookie: c })).status, p).toBe(200);
    expect(await (await req('/dashboard', { cookie: c })).text()).toContain('$12.50');
    expect((await req('/api/export/orders', { cookie: c })).status).toBe(200);
    const cookieValue = (c: string) => c.split('=').slice(1).join('=');

    const s1 = await signIn(viewer.email, viewer.secret);
    const { sha256 } = await import('@/lib/security/crypto');
    await prisma.session.update({ where: { tokenHash: sha256(cookieValue(s1)) }, data: { lastSeenAt: new Date(Date.now() - 13 * 3600_000) } });
    expect((await req('/account', { cookie: s1 })).status).toBe(302);

    const s2 = await signIn(viewer.email, viewer.secret);
    await prisma.session.update({ where: { tokenHash: sha256(cookieValue(s2)) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await req('/account', { cookie: s2 })).status).toBe(302);

    const s3 = await signIn(editor.email, editor.secret);
    expect((await req('/dashboard', { cookie: s3 })).status).toBe(200);
    const { revokeAllSessions } = await import('@/lib/security/session');
    await prisma.user.update({ where: { id: editor.id }, data: { active: false } });
    await revokeAllSessions(editor.id, 'account deactivated');
    expect((await req('/account', { cookie: s3 })).status).toBe(302);

    const out = await req('/api/auth/logout', { method: 'POST', headers: ORIGIN, cookie: c });
    expect(out.status).toBe(200);
    expect((await req('/settings', { cookie: c })).status).toBe(302);
  });

  it('audit log records successful and failed logins with IP', async () => {
    const rows = await prisma.auditLog.findMany({ where: { action: { in: ['login.success', 'login.failed', 'login.locked'] } } });
    expect(rows.some((r) => r.action === 'login.success' && r.ip)).toBe(true);
    expect(rows.some((r) => r.action === 'login.failed')).toBe(true);
    expect(rows.some((r) => r.action === 'login.locked')).toBe(true);
  });
});
