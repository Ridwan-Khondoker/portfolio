// Haha Open Platform webhook receiver. Haha signs the raw body: X-Webhook-Signature = hex(HMAC-SHA256(secret, body)),
// with X-Webhook-Timestamp in seconds. We verify, store the event once (by requestId/eventId), answer 200 quickly and
// pull fresh data from the API instead of trusting the payload's shape (it's a snapshot format that varies by event).
import crypto from 'node:crypto';
import { prisma } from '@/lib/db';
import { hahaWebhookSecret } from '@/lib/env';
import { runSync } from '@/lib/server/sync';
import { evaluateAlerts } from '@/lib/server/alerts';

const MAX_BODY = 5 * 1024 * 1024;
let pending: ReturnType<typeof setTimeout> | null = null;

/** Coalesce bursts of events into one sync a few seconds later. */
function scheduleSync(kind: 'live' | 'stock') {
  if (pending) return;
  pending = setTimeout(async () => {
    pending = null;
    const r = await runSync(kind, 'webhook').catch((e: Error) => ({ ok: false, message: e.message }));
    if (r.ok) await evaluateAlerts().catch(() => undefined);
  }, 5000);
}

export async function POST(req: Request): Promise<Response> {
  const secret = hahaWebhookSecret();
  if (!secret) return Response.json({ error: 'Webhooks are not configured' }, { status: 404 });
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_BODY) return Response.json({ error: 'Too large' }, { status: 413 });
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > MAX_BODY) return Response.json({ error: 'Too large' }, { status: 413 });

  const sig = (req.headers.get('x-webhook-signature') || '').trim().toLowerCase();
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 });
  }
  const ts = Number(req.headers.get('x-webhook-timestamp') || 0);
  if (ts && Math.abs(Date.now() / 1000 - ts) > 300) return Response.json({ error: 'Stale request' }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const header = (body.vdiHeader ?? {}) as Record<string, unknown>;
  const eventType = String(body.eventType ?? header.vdiType ?? 'unknown').slice(0, 100);
  const requestId = String(header.requestId ?? body.eventId ?? crypto.createHash('sha256').update(raw).digest('hex')).slice(0, 200);

  try {
    await prisma.webhookEvent.create({ data: { requestId, eventType, payload: body as object } });
  } catch {
    return Response.json({ ok: true, duplicate: true }); // redelivery of an event we already have
  }
  // mmsMarkets → machine/online changes; orders, planograms, restocks and products → stock-level refresh.
  scheduleSync(/market|mmsMarkets/i.test(eventType) || /mmsSales|order/i.test(eventType) ? 'live' : 'stock');
  return Response.json({ ok: true });
}
