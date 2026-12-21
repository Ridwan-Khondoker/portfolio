// Host businesses (people who see only their own machines) and the home page's contact form (leads).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { createSession } from '@/lib/security/session';
import { isStaff, visibleMachines } from '@/lib/server/access';
import { findValidLink, completeLinkWithPassword } from '@/lib/server/accounts';
import { LEADS_PER_HOUR, submitLead } from '@/lib/server/leads';
import { resetDb } from './db';
import { makeUser, PASSWORD } from './security/helpers';

let token = '';
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (token ? { value: token } : undefined), set: () => undefined, delete: () => undefined }),
  headers: async () => new Headers({ 'x-real-ip': '127.0.0.1', 'user-agent': 'vitest' }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
const sent: { to: string[]; subject: string; replyTo?: string }[] = [];
vi.mock('@/lib/server/notify', async (orig) => ({
  ...(await orig<object>()),
  sendEmail: vi.fn(async (to: string[], subject: string, _text: string, replyTo?: string) => void sent.push({ to, subject, replyTo })),
}));

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const signInAs = async (id: string) => {
  token = (await createSession({ userId: id, mfaVerified: true, ip: '127.0.0.1', userAgent: 'vitest' })).token;
};

async function seed() {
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
}

beforeEach(async () => {
  await resetDb();
  await seed();
  token = '';
  sent.length = 0;
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
});

describe('host businesses see only their own machines', () => {
  it('scopes machines by business; staff see every machine', async () => {
    const biz = await prisma.business.create({ data: { name: 'Alpha Lobby Inc', machines: { connect: [{ id: 'B1' }, { id: 'B3' }] } } });
    expect(await visibleMachines({ businessId: biz.id })).toEqual(['B1', 'B3']);
    expect(await visibleMachines({ businessId: null })).toEqual(['B1', 'B2', 'B3']);
    expect(await visibleMachines(null)).toEqual(['B1', 'B2', 'B3']);
    const other = await prisma.business.create({ data: { name: 'Nobody Yet' } });
    expect(await visibleMachines({ businessId: other.id })).toEqual([]);
    expect(isStaff({ businessId: null })).toBe(true);
    expect(isStaff({ businessId: biz.id })).toBe(false);
    expect(isStaff(null)).toBe(false);
  });

  it('an invite into a business makes a Viewer of that business, whatever role was picked', async () => {
    const admin = await makeUser('admin@example.test', 'ADMIN');
    const biz = await prisma.business.create({ data: { name: 'Alpha Lobby Inc' } });
    await signInAs(admin.id);
    const { inviteAction } = await import('@/app/(app)/users/actions');
    const r = await inviteAction(null, form({ email: 'host@example.test', role: 'ADMIN', businessId: biz.id }));
    expect(r).toMatchObject({ ok: true });
    const link = String(r?.data?.link);
    const row = (await findValidLink(link.split('/invite/')[1]!, 'INVITE'))!;
    expect(row).toMatchObject({ role: 'VIEWER', businessId: biz.id });
    expect(await completeLinkWithPassword(row, PASSWORD, PASSWORD, { ip: '127.0.0.1', userAgent: 'vitest' })).toMatchObject({ ok: true });
    expect(await prisma.user.findUniqueOrThrow({ where: { email: 'host@example.test' } })).toMatchObject({ role: 'VIEWER', businessId: biz.id });
    // An invite into a business that has since been deleted doesn't work, and no new ones can be made for it.
    const gone = await prisma.business.create({ data: { name: 'Gone Soon' } });
    const r2 = await inviteAction(null, form({ email: 'late@example.test', role: 'VIEWER', businessId: gone.id }));
    const row2 = (await findValidLink(String(r2?.data?.link).split('/invite/')[1]!, 'INVITE'))!;
    await prisma.business.delete({ where: { id: gone.id } });
    expect(await completeLinkWithPassword(row2, PASSWORD, PASSWORD, { ip: '127.0.0.1', userAgent: 'vitest' })).toMatchObject({ ok: false });
    expect(await prisma.user.findUnique({ where: { email: 'late@example.test' } })).toBeNull();
    expect(await inviteAction(null, form({ email: 'late2@example.test', role: 'VIEWER', businessId: gone.id }))).toMatchObject({ ok: false });
    token = '';
  });

  it('business people stay Viewers; admins move people in and out but never themselves or the last admin', async () => {
    const admin = await makeUser('admin@example.test', 'ADMIN');
    const editor = await makeUser('editor@example.test', 'EDITOR');
    const biz = await prisma.business.create({ data: { name: 'Alpha Lobby Inc' } });
    await signInAs(admin.id);
    const { setBusinessAction, changeRoleAction } = await import('@/app/(app)/users/actions');
    expect(await setBusinessAction(null, form({ userId: editor.id, businessId: biz.id }))).toMatchObject({ ok: true });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: editor.id } })).toMatchObject({ role: 'VIEWER', businessId: biz.id });
    expect(await changeRoleAction(null, form({ userId: editor.id, role: 'EDITOR' }))).toMatchObject({ ok: false });
    expect(await setBusinessAction(null, form({ userId: admin.id, businessId: biz.id }))).toMatchObject({ ok: false });
    expect(await setBusinessAction(null, form({ userId: editor.id, businessId: '' }))).toMatchObject({ ok: true });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: editor.id } })).toMatchObject({ businessId: null });
    expect(await changeRoleAction(null, form({ userId: editor.id, role: 'EDITOR' }))).toMatchObject({ ok: true });
    token = '';
  });

  it('a business with people cannot be deleted; deleting one unassigns its machines and cancels its invites', async () => {
    const admin = await makeUser('admin@example.test', 'ADMIN');
    const biz = await prisma.business.create({ data: { name: 'Alpha Lobby Inc', machines: { connect: { id: 'B1' } } } });
    const host = await makeUser('host@example.test', 'VIEWER');
    await prisma.user.update({ where: { id: host.id }, data: { businessId: biz.id } });
    await signInAs(admin.id);
    const { deleteBusinessAction, assignMachineAction } = await import('@/app/(app)/businesses/actions');
    const { inviteAction } = await import('@/app/(app)/users/actions');
    await inviteAction(null, form({ email: 'pending@example.test', role: 'VIEWER', businessId: biz.id }));
    expect(await deleteBusinessAction(null, form({ businessId: biz.id }))).toMatchObject({ ok: false });
    await prisma.user.update({ where: { id: host.id }, data: { businessId: null } });
    expect(await deleteBusinessAction(null, form({ businessId: biz.id }))).toMatchObject({ ok: true });
    expect((await prisma.machine.findUniqueOrThrow({ where: { id: 'B1' } })).businessId).toBeNull();
    expect(await prisma.authToken.count({ where: { email: 'pending@example.test', revokedAt: null } })).toBe(0);
    expect(await assignMachineAction(null, form({ machineId: 'B2', businessId: 'missing' }))).toMatchObject({ ok: false });
    token = '';
  });

  it('host business people cannot record recounts, even as editors', async () => {
    const biz = await prisma.business.create({ data: { name: 'Alpha Lobby Inc', machines: { connect: { id: 'B1' } } } });
    const host = await makeUser('host@example.test', 'EDITOR');
    await prisma.user.update({ where: { id: host.id }, data: { businessId: biz.id } });
    await signInAs(host.id);
    const { saveRecountAction } = await import('@/app/(app)/actions/recount');
    expect((await saveRecountAction('B1', { pP1: '3' }))?.message).toMatch(/permission/i);
    expect(await prisma.stockCount.count()).toBe(0);
    token = '';
  });
});

describe('leads from the contact form', () => {
  const good = { name: 'Pat Host', email: 'Pat@Example.test', phone: '+1 (555) 010-0199', company: 'Riverside Towers', message: 'We have a lobby with about 200 people a day.' };

  it('saves a valid inquiry and skips email until mail is set up', async () => {
    expect(await submitLead(good, '10.0.0.1')).toMatchObject({ ok: true });
    expect(await prisma.lead.findFirstOrThrow()).toMatchObject({ name: 'Pat Host', email: 'pat@example.test', company: 'Riverside Towers', emailedAt: null, emailError: null });
    expect(sent).toEqual([]);
  });

  it('emails the admins (or the chosen list) with the lead as reply-to, on one subject line', async () => {
    process.env.RESEND_API_KEY = 'test';
    process.env.MAIL_FROM = 'Vending <vending@example.test>';
    await makeUser('admin@example.test', 'ADMIN');
    expect(await submitLead({ ...good, name: 'Pat\nBcc: someone', company: '' }, '10.0.0.2')).toMatchObject({ ok: true });
    expect(sent).toEqual([{ to: ['admin@example.test'], subject: 'New inquiry: Pat Bcc: someone', replyTo: 'pat@example.test' }]);
    expect((await prisma.lead.findFirstOrThrow()).emailedAt).not.toBeNull();
  });

  it('refuses bad input and saves nothing', async () => {
    for (const bad of [{ ...good, name: 'P' }, { ...good, email: 'not-an-email' }, { ...good, phone: 'call me' }, { ...good, message: 'hi' }, { ...good, message: 'x'.repeat(2001) }]) {
      expect(await submitLead(bad, '10.0.0.3'), JSON.stringify(bad).slice(0, 60)).toMatchObject({ ok: false });
    }
    expect(await prisma.lead.count()).toBe(0);
  });

  it('thanks bots that fill the hidden field, and saves nothing', async () => {
    expect(await submitLead({ ...good, website: 'http://spam.example' }, '10.0.0.4')).toMatchObject({ ok: true });
    expect(await prisma.lead.count()).toBe(0);
  });

  it('takes 5 inquiries per address per 15 minutes and caps everyone together per hour', async () => {
    for (let i = 0; i < 5; i++) expect(await submitLead(good, '10.0.0.5')).toMatchObject({ ok: true });
    expect(await submitLead(good, '10.0.0.5')).toMatchObject({ ok: false });
    expect(await submitLead(good, '10.0.0.6')).toMatchObject({ ok: true });
    await prisma.lead.createMany({ data: Array.from({ length: LEADS_PER_HOUR }, (_, i) => ({ name: `Lead ${i}`, email: `l${i}@example.test`, message: 'Hello there, a machine please.' })) });
    expect(await submitLead(good, '10.0.0.7')).toMatchObject({ ok: false });
  });
});
