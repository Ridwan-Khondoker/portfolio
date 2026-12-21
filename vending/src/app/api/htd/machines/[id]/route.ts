// One machine: sales, uptime, the cooler (shelves and stock), what to bring, and its history (see machineView).
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { machineView } from '@/lib/server/views';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const scope = machineScope(new URL(req.url));
  if (!scope) return badScope();
  const data = await machineView(decodeURIComponent((await params).id), scope);
  return data ? json(data) : json({ error: 'Not found' }, 404);
}
