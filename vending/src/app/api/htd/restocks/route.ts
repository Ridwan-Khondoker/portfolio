// A shelf recount from the HTD backend's Vending page: POST { machineId, by, counts: [{ productId, count }] } with
// ?machines= the viewer's scope. Records a restock visit by `by` (the signed-in HTD user's email) and the counts,
// which replace Haha's until Haha records a newer stock operation. 201 { ok, visitId, at, counted }, or { error }.
import { z } from 'zod';
import { badScope, json, machineScope, serviceAuth } from '@/lib/server/htd';
import { RecountError, recordRecount } from '@/lib/server/recount';

const Body = z.object({
  machineId: z.string().min(1).max(64),
  by: z.string().trim().min(3).max(254),
  counts: z.array(z.object({ productId: z.string().min(1).max(64), count: z.number() })).min(1).max(500),
});

/** Recounts are written, never read here: a GET (with the token) is refused, without it it's a plain 401. */
export async function GET(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  return json({ error: 'Send a recount with POST.' }, 405);
}

export async function POST(req: Request): Promise<Response> {
  const denied = serviceAuth(req);
  if (denied) return denied;
  const scope = machineScope(new URL(req.url));
  if (!scope) return badScope();
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 100_000) return json({ error: 'Too large' }, 413);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'Send { machineId, by, counts: [{ productId, count }] }.' }, 400);
  if (!scope.includes(parsed.data.machineId)) return json({ error: 'That machine was not found.' }, 404);
  try {
    const r = await recordRecount(parsed.data);
    return json({ ok: true, visitId: r.visitId, at: r.at, counted: r.counted }, 201);
  } catch (e) {
    if (e instanceof RecountError) return json({ error: e.message }, 400);
    throw e;
  }
}
