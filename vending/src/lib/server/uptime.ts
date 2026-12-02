// Uptime from the online/offline transitions our sync observed (Haha doesn't report history). Coverage starts at the
// first event we have, so early windows can be partial; `coveredMs` says how much of the window is known.
import { prisma } from '@/lib/db';

export type Uptime = { ratio: number | null; coveredMs: number; offlineMs: number; outages: number };

export async function uptime(machineId: string, from: Date, to: Date): Promise<Uptime> {
  const [before, events] = await Promise.all([
    prisma.machineEvent.findFirst({ where: { machineId, at: { lt: from } }, orderBy: { at: 'desc' } }),
    prisma.machineEvent.findMany({ where: { machineId, at: { gte: from, lt: to } }, orderBy: { at: 'asc' } }),
  ]);
  let state: boolean | null = before ? before.online : null;
  let t = before ? from.getTime() : (events[0]?.at.getTime() ?? to.getTime());
  let online = 0;
  let offline = 0;
  let outages = 0;
  for (const e of events) {
    const at = e.at.getTime();
    if (state !== null) (state ? (online += at - t) : (offline += at - t));
    if (state !== false && !e.online) outages++;
    state = e.online;
    t = Math.max(t, at);
  }
  if (state !== null) (state ? (online += to.getTime() - t) : (offline += to.getTime() - t));
  const covered = online + offline;
  return { ratio: covered > 0 ? online / covered : null, coveredMs: covered, offlineMs: offline, outages };
}
