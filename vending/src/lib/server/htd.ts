// The read-only API the Happy To Deliver backend draws this dashboard with (/api/htd/*). HTD decides who may see which
// machines (by building) and passes the list as ?machines=ID,ID; this side only checks the bearer token. Nothing here
// changes data, and every figure comes from the same queries as the pages, so both dashboards always agree.
import { htdApiToken } from '@/lib/env';
import { safeEqual } from '@/lib/security/crypto';
import { productImageUrl } from './settings';

const MACHINE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_MACHINES = 500;

/** Null when the request carries the right token; otherwise the response to send. */
export function serviceAuth(req: Request, token: string | null = htdApiToken()): Response | null {
  if (!token) return json({ error: 'The HTD API is not enabled (HTD_API_TOKEN is not set).' }, 503);
  const header = req.headers.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!given || !safeEqual(given, token)) return json({ error: 'Authentication required' }, 401);
  return null;
}

/** ?machines=ID,ID (required; empty means none). Null when it is missing or malformed. */
export function machineScope(url: URL): string[] | null {
  const raw = url.searchParams.get('machines');
  if (raw === null) return null;
  const ids = [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))];
  if (ids.length > MAX_MACHINES || ids.some((id) => !MACHINE_ID.test(id))) return null;
  return ids;
}

export function badScope(): Response {
  return json({ error: 'machines must be a comma-separated list of machine ids' }, 400);
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

export const money = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));

export const image = (path: string | null | undefined): string | null => productImageUrl(path);
