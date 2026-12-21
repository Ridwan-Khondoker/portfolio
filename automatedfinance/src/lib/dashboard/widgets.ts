// The dashboard's widgets: ids, sizes on the 12 / 6 / 1 column grid, who may see them and the default order.
// Shared by the server (layout validation) and the client grid, so it imports nothing server-only.
import type { Role } from '@prisma/client';

export const DASHBOARD = 'home';

export interface WidgetDef {
  id: string;
  title: string;
  /** Columns spanned on desktop (of 12) and tablet (of 6). Phones are always one column. */
  lg: 3 | 4 | 6 | 8 | 12;
  md: 3 | 6;
  minRole?: Role;
}

export const WIDGETS: WidgetDef[] = [
  { id: 'kpi-total', title: 'Total expenses', lg: 3, md: 3 },
  { id: 'kpi-month', title: 'Current month', lg: 3, md: 3 },
  { id: 'kpi-revenue', title: 'Revenue', lg: 3, md: 3 },
  { id: 'kpi-profit', title: 'Net profit / (loss)', lg: 3, md: 3 },
  { id: 'trend', title: 'Monthly expenses vs revenue', lg: 8, md: 6 },
  { id: 'needs', title: 'Needs you', lg: 4, md: 6 },
  { id: 'profit-bars', title: 'Net profit by month', lg: 6, md: 6 },
  { id: 'margin', title: 'Profit margin', lg: 3, md: 3 },
  { id: 'due', title: 'Due soon', lg: 3, md: 3 },
  { id: 'figures-expenses', title: 'Expense figures', lg: 8, md: 6 },
  { id: 'figures-profit', title: 'Profitability figures', lg: 4, md: 6 },
  { id: 'categories', title: 'Expense breakdown by category', lg: 6, md: 6 },
  { id: 'business', title: 'Monthly expenses by business', lg: 6, md: 6 },
  { id: 'vendors', title: 'Top 10 vendors / payees', lg: 4, md: 6 },
  { id: 'budget', title: 'Actual vs budget', lg: 4, md: 3 },
  { id: 'types', title: 'Fixed vs variable', lg: 4, md: 3 },
  { id: 'heatmap', title: 'Spend by category and month', lg: 8, md: 6 },
  { id: 'activity', title: 'Recent activity', lg: 4, md: 6, minRole: 'EDITOR' },
  { id: 'table', title: 'Monthly figures', lg: 12, md: 6 },
];

export const WIDGET_IDS = new Set(WIDGETS.map((w) => w.id));
export const DEFAULT_ORDER = WIDGETS.map((w) => w.id);

const RANK: Record<Role, number> = { VIEWER: 1, EDITOR: 2, ADMIN: 3 };

export function widgetsFor(role: Role): WidgetDef[] {
  return WIDGETS.filter((w) => !w.minRole || RANK[role] >= RANK[w.minRole]);
}

/**
 * A saved order made usable: unknown or duplicate ids are dropped, widgets this person may not see are left out,
 * and widgets added since the layout was saved slot in at their default position.
 */
export function resolveOrder(saved: readonly string[] | null | undefined, role: Role): string[] {
  const allowed = widgetsFor(role).map((w) => w.id);
  if (!saved?.length) return allowed;
  const allowedSet = new Set(allowed);
  const out: string[] = [];
  for (const id of saved) if (allowedSet.has(id) && !out.includes(id)) out.push(id);
  allowed.forEach((id, i) => {
    if (out.includes(id)) return;
    // Insert after the nearest earlier default neighbour that is already placed.
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.indexOf(allowed[j]!);
      if (k >= 0) {
        at = k + 1;
        break;
      }
    }
    out.splice(at, 0, id);
  });
  return out;
}

/** Grid classes for a widget: one column on phones, its tablet and desktop spans above that. */
export function spanClass(w: Pick<WidgetDef, 'lg' | 'md'>): string {
  const md = w.md === 6 ? 'md:col-span-6' : 'md:col-span-3';
  const lg = { 3: 'lg:col-span-3', 4: 'lg:col-span-4', 6: 'lg:col-span-6', 8: 'lg:col-span-8', 12: 'lg:col-span-12' }[w.lg];
  return `col-span-1 ${md} ${lg}`;
}

/**
 * Lays an order out in rows of `cols` columns and widens the last card of each row to fill it, so a custom order
 * (or a role that sees fewer widgets) never leaves a hole at the end of a row. Returns the span per id.
 */
export function packRow(order: readonly string[], cols: number, span: (id: string) => number): Map<string, number> {
  const out = new Map<string, number>();
  let used = 0;
  let last: string | null = null;
  for (const id of order) {
    const s = Math.min(span(id), cols);
    if (used + s > cols && last) {
      out.set(last, out.get(last)! + cols - used);
      used = 0;
    }
    out.set(id, s);
    used += s;
    last = id;
    if (used === cols) used = 0;
  }
  if (last && used > 0) out.set(last, out.get(last)! + cols - used);
  return out;
}

/** The grid classes that read the packed spans from `--lg` / `--md` (set with spanVars). */
export const PACKED_SPAN = 'col-span-1 md:col-span-(--md) lg:col-span-(--lg)';
export const spanVars = (s: { lg: number; md: number }) => ({ '--lg': s.lg, '--md': s.md }) as Record<string, number>;

/** Desktop and tablet spans for an order, after packing. */
export function packedSpans(order: readonly string[]): Map<string, { lg: number; md: number }> {
  const defs = new Map(WIDGETS.map((w) => [w.id, w]));
  const lg = packRow(order, 12, (id) => defs.get(id)?.lg ?? 12);
  const md = packRow(order, 6, (id) => defs.get(id)?.md ?? 6);
  return new Map(order.map((id) => [id, { lg: lg.get(id) ?? 12, md: md.get(id) ?? 6 }]));
}
