// Alerts for a set of machines: everything open and the last 100 resolved. ?global=1 adds fleet-wide alerts.
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { alertsView } from '@/lib/server/views';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const scope = machineScope(url);
  if (!scope) return badScope();
  return json(await alertsView(scope, url.searchParams.get('global') === '1'));
}
