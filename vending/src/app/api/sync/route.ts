// "Sync now" for Editors and above (POST with the session's CSRF token). Runs a stock-level sync and re-checks alerts.
import { apiUser } from '@/lib/server/auth';
import { runSync } from '@/lib/server/sync';
import { evaluateAlerts } from '@/lib/server/alerts';
import { audit } from '@/lib/security/audit';

export async function POST(req: Request): Promise<Response> {
  const auth = await apiUser(req, 'EDITOR');
  if ('response' in auth) return auth.response;
  const r = await runSync('stock', 'manual');
  if (r.ok) await evaluateAlerts();
  await audit({ userId: auth.user.userId, email: auth.user.email, action: 'sync.manual', details: { ok: r.ok, skipped: r.skipped ?? null } });
  if (r.skipped) return Response.json({ ok: false, error: r.skipped }, { status: 409 });
  return Response.json({ ok: r.ok, error: r.ok ? undefined : r.message }, { status: r.ok ? 200 : 502 });
}
