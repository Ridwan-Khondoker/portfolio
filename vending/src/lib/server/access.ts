// Who sees which machines. Staff (signed-in people with no business) and the public view see every machine; a host
// business's people see only the machines placed with that business. Every page that lists or shows machines asks here.
import { prisma } from '@/lib/db';
import type { SessionUser } from '@/lib/security/session';

/** Staff: signed in and not tied to a host business. */
export function isStaff(user: Pick<SessionUser, 'businessId'> | null): boolean {
  return !!user && !user.businessId;
}

/** The ids of the machines this person may see, by Haha id. */
export async function visibleMachines(user: Pick<SessionUser, 'businessId'> | null): Promise<string[]> {
  const where = user?.businessId ? { businessId: user.businessId } : {};
  return (await prisma.machine.findMany({ where, select: { id: true }, orderBy: { id: 'asc' } })).map((m) => m.id);
}
