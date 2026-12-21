// The public sample dashboard must never touch company data: its server code cannot reach the database client,
// and its figures come from the generator alone (deterministic for a given day).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { demoDashboardData } from '@/lib/demo/data';
import { computeDashboard } from '@/lib/finance/dashboard';
import { computeDashboardExtras } from '@/lib/finance/dashboard-extras';
import { totalsRows } from '@/lib/finance/derive';
import { addMonths } from '@/lib/months';

const SRC = path.join(process.cwd(), 'src');

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? path.join(SRC, spec.slice(2)) : spec.startsWith('.') ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  throw new Error(`cannot resolve ${spec} from ${from}`);
}

/** Every module the server evaluates for a file: runtime imports only, stopping at client components (they render in the browser). */
function serverGraph(entries: string[]) {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const stack = [...entries];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const code = fs.readFileSync(file, 'utf8');
    if (file !== entries[0] && /^\s*['"]use client['"]/.test(code)) continue;
    for (const m of code.matchAll(/^\s*(?:import|export)\s+(type\s+)?(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)) {
      if (m[1]) continue; // type-only
      const spec = m[2]!;
      const next = resolve(file, spec);
      if (next) stack.push(next);
      else packages.add(spec);
    }
  }
  return { files: [...seen].map((f) => path.relative(SRC, f)), packages: [...packages] };
}

describe('sample dashboard', () => {
  it('its server code cannot reach the database or the session', () => {
    const g = serverGraph([path.join(SRC, 'app/(demo)/demo/page.tsx'), path.join(SRC, 'app/(demo)/layout.tsx')]);
    expect(g.files).toContain('lib/demo/data.ts');
    expect(g.files).toContain('components/dashboard/DashboardView.tsx');
    expect(g.files.filter((f) => f === 'lib/db.ts' || f.startsWith('lib/security/') || (f.startsWith('lib/server/') && f !== 'lib/server/filters.ts'))).toEqual([]);
    expect(g.packages.filter((p) => p.startsWith('@prisma/') || p === 'next/headers')).toEqual([]);
  });

  it('is the same for the same day and moves with the date', () => {
    const a = demoDashboardData('2026-12-21');
    const b = demoDashboardData('2026-12-21');
    const sum = (d: ReturnType<typeof demoDashboardData>) => totalsRows(d.rows).reduce((t, r) => t + r.amountUsd!.toNumber(), 0);
    expect(sum(a)).toBeCloseTo(sum(b), 6);
    const later = demoDashboardData('2027-03-04');
    expect(later.settings.asOf).toBe('2027-03-04');
    expect(totalsRows(later.rows).some((r) => r.month === '2027-03')).toBe(true);
  });

  it('has clean rows, open payments and consistent figures', () => {
    const data = demoDashboardData('2026-12-21');
    expect(data.rows.filter((r) => r.flags.length).map((r) => `${r.key}: ${r.flags.join(', ')}`)).toEqual([]);
    expect(Array.isArray(data.attention) && data.attention.length).toBeGreaterThan(0);
    const current = '2026-12';
    const filters = { start: addMonths(current, -11), end: current, department: 'All', category: 'All', status: 'All' };
    const d = computeDashboard({ ...data, departments: data.ref.departments, filters });
    expect(d.total).toBeGreaterThan(0);
    expect(d.revenue).toBeGreaterThan(0);
    expect(d.overdueCount).toBe(Array.isArray(data.attention) ? data.attention.length : -1);
    const x = computeDashboardExtras({ rows: data.rows, revenue: data.revenue, filters, d });
    const profit = x.profitSeries.reduce((t, p) => t + p.profit, 0);
    expect(profit).toBeCloseTo(d.netProfit, 0);
  });
});
