// Stock for a set of machines: products, shelves, what to bring, last restock, and the restock log (see stockView).
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { stockView } from '@/lib/server/views';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const scope = machineScope(new URL(req.url));
  if (!scope) return badScope();
  return json(await stockView(scope));
}
