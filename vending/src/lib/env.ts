// Central access to environment variables. Nothing secret is ever logged or sent to the client.

export function appUrl(): URL {
  return new URL(process.env.APP_URL || 'http://localhost:3000');
}

export function appOrigin(): string {
  return appUrl().origin;
}

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET || '';
  if (s.length < 32) throw new Error('SESSION_SECRET must be set to at least 32 characters.');
  return s;
}

/** Cookies get the Secure flag (and the __Host- prefix) whenever the app is served over HTTPS. */
export function secureCookies(): boolean {
  return appUrl().protocol === 'https:';
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/** Optional comma-separated list of IPs or IPv4 CIDR ranges. Empty = no IP restriction. */
export function ipAllowlist(): string[] {
  return (process.env.IP_ALLOWLIST || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Haha Vending Open Platform credentials (issued by Haha support for the merchant account). */
export function hahaCredentials(): { appKey: string; appSecret: string; baseUrl: string } | null {
  const appKey = process.env.HAHA_APP_KEY?.trim();
  const appSecret = process.env.HAHA_APP_SECRET?.trim();
  if (!appKey || !appSecret) return null;
  const baseUrl = (process.env.HAHA_API_BASE || 'https://thor-openapi.hahavending.com').replace(/\/+$/, '');
  return { appKey, appSecret, baseUrl };
}

/** Shared secret Haha signs webhook bodies with (agreed with Haha support when the callback URL is registered). */
export function hahaWebhookSecret(): string | null {
  return process.env.HAHA_WEBHOOK_SECRET?.trim() || null;
}

/** Product images come back from the API as relative paths; this is the host they are served from. */
export function imageBase(): string {
  return process.env.HAHA_IMAGE_BASE?.trim().replace(/\/+$/, '') || 'https://overseas-resource-cdn.hahabianli.com';
}

/** Origin of the image host, for the CSP img-src. */
export function imageHost(): string {
  try {
    return new URL(imageBase()).origin;
  } catch {
    return 'https://overseas-resource-cdn.hahabianli.com';
  }
}

/**
 * Bearer token the Happy To Deliver backend reads the dashboard API (/api/htd/*) with. At least 32 characters;
 * unset or shorter turns that API off. Generate with: openssl rand -base64 48
 */
export function htdApiToken(): string | null {
  const t = process.env.HTD_API_TOKEN?.trim() || '';
  return t.length >= 32 ? t : null;
}
