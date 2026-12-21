'use server';

// Host businesses (admins only): create, rename and delete them, and place machines with them. A business's people
// (invited on the Users page) see only its machines.
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requestMeta, requireActionUser } from '@/lib/server/auth';
import { run, str } from '@/lib/server/actions';
import { audit } from '@/lib/security/audit';
import type { ActionResult } from '@/components/ui/ActionForm';

function businessName(fd: FormData): string {
  const name = str(fd, 'name').replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) throw new Error('Give the business a name of 2 to 80 characters.');
  return name;
}

function refresh() {
  revalidatePath('/businesses');
  revalidatePath('/users');
  revalidatePath('/dashboard');
}

export async function createBusinessAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireActionUser('ADMIN');
    const name = businessName(fd);
    const b = await prisma.business.create({ data: { name } });
    await audit({ action: 'business.created', userId: admin.userId, target: b.id, details: { name }, ...(await requestMeta()) });
    refresh();
    return { ok: true, message: `${name} added. Place its machines below, then invite its people from Users.` };
  });
}

export async function renameBusinessAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireActionUser('ADMIN');
    const id = str(fd, 'businessId');
    const name = businessName(fd);
    const b = await prisma.business.update({ where: { id }, data: { name } });
    await audit({ action: 'business.renamed', userId: admin.userId, target: b.id, details: { name }, ...(await requestMeta()) });
    refresh();
    return { ok: true, message: 'Renamed.' };
  });
}

export async function deleteBusinessAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireActionUser('ADMIN');
    const id = str(fd, 'businessId');
    const b = await prisma.business.findUniqueOrThrow({ where: { id }, include: { _count: { select: { users: true } } } });
    if (b._count.users) throw new Error('Move or deactivate its people first (Users page): their accounts belong to this business.');
    await prisma.authToken.updateMany({ where: { businessId: id, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    await prisma.business.delete({ where: { id } });
    await audit({ action: 'business.deleted', userId: admin.userId, target: id, details: { name: b.name }, ...(await requestMeta()) });
    refresh();
    return { ok: true, message: `${b.name} deleted. Its machines are unassigned.` };
  });
}

/** Place a machine with a business, or take it back (blank). A machine belongs to at most one business. */
export async function assignMachineAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const admin = await requireActionUser('ADMIN');
    const machineId = str(fd, 'machineId');
    const businessId = str(fd, 'businessId') || null;
    const business = businessId ? await prisma.business.findUnique({ where: { id: businessId } }) : null;
    if (businessId && !business) throw new Error('That business no longer exists.');
    const m = await prisma.machine.update({ where: { id: machineId }, data: { businessId } });
    await audit({ action: 'machine.business_changed', userId: admin.userId, target: m.id, details: { to: businessId }, ...(await requestMeta()) });
    refresh();
    return { ok: true, message: business ? `${m.displayName ?? m.name} is now placed with ${business.name}.` : `${m.displayName ?? m.name} is no longer with a business.` };
  });
}
