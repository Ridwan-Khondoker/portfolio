// Orders for a set of machines, newest first, 50 a page (range, status, q, page, and ?machine= within the set).
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { ordersView } from '@/lib/server/views';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const scope = machineScope(url);
  if (!scope) return badScope();
  return json(await ordersView(scope, Object.fromEntries(url.searchParams)));
}
