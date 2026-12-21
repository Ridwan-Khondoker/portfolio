// The HTD backend's read-only API: token check, machine list parsing, route classification and the machine filter.
// No database needed.
import { describe, expect, it } from 'vitest';
import { machineScope, serviceAuth } from '@/lib/server/htd';
import { classifyRoute, safeNextPath } from '@/lib/security/public-routes';
import { inScope, machineFilter } from '@/lib/server/scope';

const TOKEN = 'htd-test-token-0123456789abcdef0123456789';
const call = (auth?: string) => new Request('http://x/api/htd/catalog', { headers: auth ? { authorization: auth } : {} });

describe('serviceAuth', () => {
  it('accepts only the exact bearer token', () => {
    expect(serviceAuth(call(`Bearer ${TOKEN}`), TOKEN)).toBeNull();
    expect(serviceAuth(call(), TOKEN)?.status).toBe(401);
    expect(serviceAuth(call(TOKEN), TOKEN)?.status).toBe(401);
    expect(serviceAuth(call(`Bearer ${TOKEN}x`), TOKEN)?.status).toBe(401);
    expect(serviceAuth(call('Bearer '), TOKEN)?.status).toBe(401);
  });

  it('is off when no token is configured', () => {
    expect(serviceAuth(call(`Bearer ${TOKEN}`), null)?.status).toBe(503);
  });
});

describe('machineScope', () => {
  const scope = (q: string) => machineScope(new URL(`http://x/api/htd/overview${q}`));
  it('reads a comma-separated list, trimmed and de-duplicated', () => {
    expect(scope('?machines=B1,%20B2,B1')).toEqual(['B1', 'B2']);
  });
  it('treats an empty list as no machines, and a missing one as an error', () => {
    expect(scope('?machines=')).toEqual([]);
    expect(scope('')).toBeNull();
  });
  it('refuses odd ids', () => {
    expect(scope("?machines=B1,x'%20OR%201=1")).toBeNull();
    expect(scope(`?machines=${'a'.repeat(65)}`)).toBeNull();
  });
});

describe('routes', () => {
  it('classifies /api/htd/* as the service API, never as a page you can be sent to after login', () => {
    expect(classifyRoute('/api/htd/overview')).toBe('service');
    expect(classifyRoute('/api/htd/machines/B1')).toBe('service');
    expect(classifyRoute('/api/htd/../export/orders')).toBe('protected-api');
    expect(classifyRoute('/api/htdx')).toBe('protected-api');
    expect(safeNextPath('/api/htd/overview')).toBe('/dashboard');
  });
});

describe('machineFilter', () => {
  it('matches nothing for an empty list, and everything when there is no scope', () => {
    expect(machineFilter([]).sql).toContain('false');
    expect(machineFilter(undefined).sql).toBe('');
    expect(machineFilter(['B1', 'B2']).values).toEqual(['B1', 'B2']);
    expect(machineFilter('B1').values).toEqual(['B1']);
  });
  it('inScope follows the same rules', () => {
    expect(inScope(undefined, 'B1')).toBe(true);
    expect(inScope([], 'B1')).toBe(false);
    expect(inScope(['B1'], 'B1')).toBe(true);
    expect(inScope('B2', 'B1')).toBe(false);
  });
});
