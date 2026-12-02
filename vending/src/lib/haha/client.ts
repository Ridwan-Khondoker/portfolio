// Haha Vending Open Platform client (https://ha-series-api.hahavending.com, API v1).
// Auth: POST /open/auth/token with appkey + appsecret returns a Bearer JWT. The docs say 15 days, but in practice the
// token comes back valid for about a day, so we trust `expires_at` and renew an hour early (or at once on -401).
// Every response is { code, message, data }; code 0 is success. Lists paginate with page/page_size (max 100) or cursor.
import { prisma } from '@/lib/db';
import { hahaCredentials } from '@/lib/env';
import { decrypt, encrypt } from '@/lib/security/crypto';

export class HahaError extends Error {
  constructor(
    message: string,
    public readonly code: number | null,
    public readonly httpStatus: number,
    public readonly path: string,
  ) {
    super(message);
    this.name = 'HahaError';
  }
}

type Envelope<T> = { code: number; message?: string; data?: T };
export type Page<T> = { list: T[]; total?: number; page?: number; page_size?: number; next_cursor?: string };

const TOKEN_KEY = 'hahaToken';
const RENEW_BEFORE_MS = 60 * 60 * 1000;
let memo: { token: string; expiresAt: number } | null = null;

export function hahaConfigured(): boolean {
  return !!hahaCredentials();
}

async function fetchToken(): Promise<{ token: string; expiresAt: number }> {
  const creds = hahaCredentials();
  if (!creds) throw new HahaError('Haha API credentials are not set (HAHA_APP_KEY, HAHA_APP_SECRET).', null, 0, '/open/auth/token');
  const res = await fetch(`${creds.baseUrl}/open/auth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ appkey: creds.appKey, appsecret: creds.appSecret }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => null)) as Envelope<{ token?: string; expires_at?: number; expire_time?: number }> | null;
  const token = body?.data?.token;
  if (!res.ok || body?.code !== 0 || !token) {
    throw new HahaError(`Could not get a Haha API token: ${body?.message || res.statusText || 'no response'}`, body?.code ?? null, res.status, '/open/auth/token');
  }
  const exp = Number(body.data?.expires_at ?? body.data?.expire_time ?? 0);
  const expiresAt = exp > 0 ? exp * 1000 : Date.now() + 12 * 60 * 60 * 1000;
  const fresh = { token, expiresAt };
  // Cached encrypted in the database so restarts and the CLI share one token instead of minting a new one each time.
  await prisma.setting.upsert({
    where: { key: TOKEN_KEY },
    create: { key: TOKEN_KEY, value: { enc: encrypt(token), expiresAt } },
    update: { value: { enc: encrypt(token), expiresAt } },
  });
  return fresh;
}

async function getToken(force = false): Promise<string> {
  const usable = (t: { expiresAt: number } | null) => !!t && t.expiresAt - Date.now() > RENEW_BEFORE_MS;
  if (!force && usable(memo)) return memo!.token;
  if (!force) {
    const row = await prisma.setting.findUnique({ where: { key: TOKEN_KEY } });
    const v = row?.value as { enc?: string; expiresAt?: number } | undefined;
    if (v?.enc && v.expiresAt && usable({ expiresAt: v.expiresAt })) {
      try {
        memo = { token: decrypt(v.enc), expiresAt: v.expiresAt };
        return memo.token;
      } catch {
        /* secret rotated: fetch a new token */
      }
    }
  }
  memo = await fetchToken();
  return memo.token;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One API call. Retries once on an expired token and backs off on rate limits (-429 / HTTP 429). */
export async function hahaGet<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
  const creds = hahaCredentials();
  if (!creds) throw new HahaError('Haha API credentials are not set (HAHA_APP_KEY, HAHA_APP_SECRET).', null, 0, path);
  const url = new URL(`${creds.baseUrl}/open/api/v1${path}`);
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));

  let renewed = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    const token = await getToken();
    let res: Response;
    try {
      res = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      if (attempt < 2) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      throw new HahaError(`Haha API unreachable: ${(e as Error).message}`, null, 0, path);
    }
    const body = (await res.json().catch(() => null)) as Envelope<T> | null;
    if (body?.code === 0 && res.ok) return body.data as T;
    const code = body?.code ?? null;
    if ((code === -401 || res.status === 401) && !renewed) {
      renewed = true;
      memo = await fetchToken();
      continue;
    }
    if (code === -429 || res.status === 429 || res.status >= 500) {
      await sleep(Math.min(30_000, 4000 * 2 ** attempt));
      continue;
    }
    throw new HahaError(body?.message || `HTTP ${res.status}`, code, res.status, path);
  }
  throw new HahaError('Haha API kept refusing the request (rate limit or server error).', -429, 429, path);
}

/** Every row of a paginated list (page_size 100, follows next_cursor when given, else page numbers). */
export async function hahaAll<T>(path: string, query: Record<string, string | number | undefined> = {}, opts: { maxPages?: number; pauseMs?: number; stop?: (rows: T[]) => boolean } = {}): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (let page = 1; page <= (opts.maxPages ?? 200); page++) {
    const data = await hahaGet<Page<T>>(path, { ...query, page_size: 100, ...(cursor ? { cursor } : { page }) });
    const rows = data?.list ?? [];
    out.push(...rows);
    if (opts.stop?.(rows)) break;
    const total = data?.total;
    if (!rows.length || rows.length < 100 || (typeof total === 'number' && out.length >= total)) break;
    cursor = data?.next_cursor || undefined;
    if (opts.pauseMs) await sleep(opts.pauseMs);
  }
  return out;
}
