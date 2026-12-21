// The dashboard's "Today" view for a set of machines (see overviewView). ?global=1 adds fleet-wide alerts.
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { overviewView } from '@/lib/server/views';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const url = new URL(req.url);
  const scope = machineScope(url);
  if (!scope) return badScope();
  return json(await overviewView(scope, url.searchParams.get('global') === '1'));
}
