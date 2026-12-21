// Machines in scope with today / 7-day / 30-day sales, stock health, and the last sale and restock (see machinesView).
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { machinesView } from '@/lib/server/views';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const scope = machineScope(new URL(req.url));
  if (!scope) return badScope();
  return json(await machinesView(scope));
}
