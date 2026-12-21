// Every machine, scoped or not: HTD admins link machines to buildings from this list.
import { json, serviceAuth } from '@/lib/server/htd';
import { catalogView } from '@/lib/server/views';

export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  return json(await catalogView());
}
