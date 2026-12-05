// Every machine, scoped or not: HTD admins link machines to buildings from this list.
import { prisma } from '@/lib/db';
import { json, serviceAuth } from '@/lib/server/htd';
import { loadSettings } from '@/lib/server/settings';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const [{ timeZone, companyName }, machines] = await Promise.all([loadSettings(), prisma.machine.findMany({ orderBy: { id: 'asc' } })]);
  return json({
    timeZone,
    companyName,
    machines: machines.map((m) => ({ id: m.id, name: m.displayName || m.name, hahaName: m.name, location: m.location, isOnline: m.isOnline, removed: m.removed })),
  });
}
