// Which machines a query covers: one machine (a page about it), a list (the HTD dashboard, scoped to someone's
// buildings), or all of them (undefined). An empty list matches nothing, never everything.
import { Prisma } from '@prisma/client';

export type MachineScope = string | readonly string[];

export function machineFilter(scope?: MachineScope, col: Prisma.Sql = Prisma.sql`"machineId"`): Prisma.Sql {
  if (scope === undefined || scope === '') return Prisma.empty;
  if (typeof scope === 'string') return Prisma.sql`AND ${col} = ${scope}`;
  return scope.length ? Prisma.sql`AND ${col} IN (${Prisma.join(scope)})` : Prisma.sql`AND false`;
}

export function inScope(scope: MachineScope | undefined, machineId: string): boolean {
  if (scope === undefined || scope === '') return true;
  return typeof scope === 'string' ? scope === machineId : scope.includes(machineId);
}
