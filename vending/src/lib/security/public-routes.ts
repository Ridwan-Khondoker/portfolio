// The ONLY routes reachable without a full (password + 2FA) session. Everything else is denied by default.
const TOKEN = '[A-Za-z0-9_-]{20,128}';

// The landing page is public, and so is the dashboard: signed out, it shows a view with machines anonymised and no money
// (see src/lib/server/anonymize.ts); signing in shows names (a host business only its own machines), and admins see money.
const PUBLIC_PAGES: RegExp[] = [/^\/$/, /^\/dashboard$/, /^\/login$/, new RegExp(`^/invite/${TOKEN}$`), new RegExp(`^/reset/${TOKEN}$`)];

const PUBLIC_API: RegExp[] = [
  /^\/api\/auth\/login$/,
  /^\/api\/auth\/verify$/,
  /^\/api\/auth\/logout$/,
  /^\/api\/auth\/enroll$/,
  new RegExp(`^/api/auth/invite/${TOKEN}/password$`),
  new RegExp(`^/api/auth/reset/${TOKEN}/password$`),
];

// Machine-to-machine: Haha's webhook calls. No session and no browser Origin; the handler requires a valid HMAC
// signature over the body (HAHA_WEBHOOK_SECRET) and refuses everything when no secret is configured.
const WEBHOOKS: RegExp[] = [/^\/api\/webhooks\/haha$/];

// Machine-to-machine: the Happy To Deliver backend reading the dashboard. No session and no browser; GET only, and the
// handler requires the HTD_API_TOKEN bearer token and refuses everything when none is configured.
const SERVICE_API_PREFIX = '/api/htd/';

// Hashed, immutable build output (JS/CSS/fonts), the cooler photos and the favicon. Code and artwork only, never data.
const STATIC_PREFIX = '/_next/static/';
const PUBLIC_ASSETS: RegExp[] = [/^\/images\/vending\/[a-z0-9-]+\.(webp|png)$/, /^\/icon\.svg$/];

export type RouteClass = 'public-page' | 'public-api' | 'webhook' | 'service' | 'static' | 'protected-page' | 'protected-api';

export function classifyRoute(pathname: string): RouteClass {
  if (pathname.startsWith(STATIC_PREFIX) && !pathname.includes('..')) return 'static';
  if (PUBLIC_ASSETS.some((r) => r.test(pathname))) return 'static';
  if (PUBLIC_PAGES.some((r) => r.test(pathname))) return 'public-page';
  if (PUBLIC_API.some((r) => r.test(pathname))) return 'public-api';
  if (WEBHOOKS.some((r) => r.test(pathname))) return 'webhook';
  if (pathname.startsWith(SERVICE_API_PREFIX) && !pathname.includes('..')) return 'service';
  if (pathname === '/api' || pathname.startsWith('/api/')) return 'protected-api';
  return 'protected-page';
}

/** Where to go after signing in: a page of this app (the dashboard by default), never another site or an API. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\') || next.length > 500) return '/dashboard';
  const path = next.split('?')[0]!;
  if (path !== '/dashboard' && classifyRoute(path) !== 'protected-page') return '/dashboard';
  return next;
}
