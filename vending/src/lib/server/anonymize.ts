// The public (signed-out) view of the Vending page: machines become "Machine 1…n" with ids M1…Mn (numbered by Haha
// id, so a machine keeps its number), and nothing identifies a building, an address, a device or a person: no
// locations, notes, SIM numbers, Haha sticker numbers, rack ids, restocker names or emails, and no alert details (they
// can name people). Applied on the server, after money is removed and before anything is rendered.
import { prisma } from '@/lib/db';

export type Aliases = { toAlias: Map<string, { id: string; name: string }>; toReal: Map<string, string>; names: [string, string][] };

export async function publicAliases(): Promise<Aliases> {
  const machines = await prisma.machine.findMany({ orderBy: { id: 'asc' }, select: { id: true, name: true, displayName: true } });
  const toAlias = new Map<string, { id: string; name: string }>();
  const toReal = new Map<string, string>();
  const names: [string, string][] = [];
  machines.forEach((m, i) => {
    const alias = { id: `M${i + 1}`, name: `Machine ${i + 1}` };
    toAlias.set(m.id, alias);
    toReal.set(alias.id, m.id);
    for (const n of [m.displayName, m.name, m.id]) if (n && n.trim().length >= 3) names.push([n, n === m.id ? alias.id : alias.name]);
  });
  // Longest first, so "Modera New Rochelle" is replaced before a shorter name it contains.
  names.sort((a, b) => b[0].length - a[0].length);
  return { toAlias, toReal, names };
}

/** Keys whose values identify a place or a person: emptied in the public view. */
const DROP = new Set(['location', 'notes', 'networkCard', 'who', 'by', 'userEmail', 'operatorEmail', 'operatorName', 'acknowledgedBy', 'note', 'detail', 'hahaName']);

function scrubText(s: string, a: Aliases): string {
  let out = s;
  for (const [real, alias] of a.names) if (out.includes(real)) out = out.split(real).join(alias);
  return out;
}

export function anonymize<T>(data: T, a: Aliases): T {
  const walk = (v: unknown, key?: string): unknown => {
    if (typeof v === 'string') return key && a.toAlias.has(v) && (key === 'id' || key === 'machineId') ? a.toAlias.get(v)!.id : scrubText(v, a);
    if (Array.isArray(v)) {
      // Shelf layouts: rack ids carry device numbers, so racks become A, B, … in order.
      if (key === 'slots') {
        const racks = [...new Set(v.map((s) => (s as { rack?: string }).rack))].sort();
        return v.map((s) => ({ ...(walk(s) as object), rack: String.fromCharCode(65 + racks.indexOf((s as { rack?: string }).rack)) }));
      }
      return v.map((x) => walk(x));
    }
    if (typeof v !== 'object' || v === null || v instanceof Date) return v;
    const o = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    const machineRow = typeof o.id === 'string' && a.toAlias.has(o.id);
    for (const [k, x] of Object.entries(o)) {
      if (DROP.has(k)) out[k] = k === 'location' ? '' : null;
      else if (machineRow && (k === 'name' || k === 'machineName')) out[k] = a.toAlias.get(o.id as string)!.name;
      else if (k === 'machineName' && typeof o.machineId === 'string' && a.toAlias.has(o.machineId)) out[k] = a.toAlias.get(o.machineId)!.name;
      else out[k] = walk(x, k);
    }
    return out;
  };
  return walk(data) as T;
}
