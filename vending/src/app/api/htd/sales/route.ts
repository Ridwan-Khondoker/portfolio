// Sales analytics for a set of machines over a range (?range=today|7d|30d|90d|ytd|all or ?from=&to=, local dates).
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { salesView } from '@/lib/server/views';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const scope = machineScope(url);
  if (!scope) return badScope();
  return json(await salesView(scope, Object.fromEntries(url.searchParams)));
}
