// Sample data for the public demo dashboard. Everything here is generated: a fictional company with three
// made-up businesses, plain descriptive payees and numbers from a seeded random generator. Nothing is read
// from the database or derived from the real data, so the demo can never show the real figures.
//
// The rows go through the same derivation as imported data (deriveExpenses), so every widget behaves as it
// does for signed-in users. Figures are stable for a given day: the seed depends only on the line and month.
import { Decimal, ZERO } from '@/lib/money';
import { addDays, addMonths, daysBetween, todayYmd } from '@/lib/months';
import { fmtUsd } from '@/lib/format';
import { deriveExpenses, totalsRows } from '@/lib/finance/derive';
import { SHARED_DEPARTMENT, type ExpenseFact, type RefData, type RevenueFact, type Settings, type StoredStatus } from '@/lib/finance/types';
import type { DomainData } from '@/lib/finance/recurring';
import type { AttentionItem } from '@/lib/server/attention';
import type { ActivityItem } from '@/components/dashboard/Lists';
import type { DashboardData } from '@/components/dashboard/DashboardView';

export const DEMO_COMPANY = 'Demo Company';

const ATLAS = 'Atlas Studio';
const BIRCH = 'Birch Retail';
const CEDAR = 'Cedar Services';
const DEPARTMENTS = [ATLAS, BIRCH, CEDAR, SHARED_DEPARTMENT];

const CATEGORIES: RefData['categories'] = [
  { name: 'Payroll', expenseType: 'Fixed' },
  { name: 'Rent & utilities', expenseType: 'Fixed' },
  { name: 'Software & subscriptions', expenseType: 'Fixed' },
  { name: 'Insurance', expenseType: 'Fixed' },
  { name: 'Contractors', expenseType: 'Variable' },
  { name: 'Advertising', expenseType: 'Variable' },
  { name: 'Travel', expenseType: 'Variable' },
  { name: 'Professional fees', expenseType: 'Variable' },
  { name: 'Supplies', expenseType: 'Variable' },
  { name: 'Payment fees', expenseType: 'Variable' },
  { name: 'Partner distributions', expenseType: 'Non-operating' },
];

/** How many months of history and of forward estimates the sample covers. */
const HISTORY = 18;
const AHEAD = 6;

interface Line {
  dept: string;
  item: string;
  vendor: string;
  category: string;
  /** Typical monthly amount in USD. */
  base: number;
  /** Relative spread: 0.3 means the amount varies by up to ±30%. */
  vary?: number;
  /** Day of the month it is dated. */
  day: number;
  /** Chance it appears in a given month (1 = every month). */
  chance?: number;
  /** Appears only in months where (month number % every === 0), e.g. quarterly. */
  every?: number;
  /** Extra amount from a given month offset on (a hire, a price rise). */
  step?: { from: number; add: number };
  method: 'ACH' | 'Card' | 'Wire';
}

const LINES: Line[] = [
  { dept: ATLAS, item: 'Payroll (1st)', vendor: 'Payroll', category: 'Payroll', base: 19_000, vary: 0.01, day: 1, step: { from: -8, add: 3_200 }, method: 'ACH' },
  { dept: ATLAS, item: 'Payroll (15th)', vendor: 'Payroll', category: 'Payroll', base: 19_000, vary: 0.01, day: 15, step: { from: -8, add: 3_200 }, method: 'ACH' },
  { dept: ATLAS, item: 'Freelance designers', vendor: 'Contract designers', category: 'Contractors', base: 6_500, vary: 0.45, day: 20, method: 'ACH' },
  { dept: ATLAS, item: 'Design software seats', vendor: 'Design software', category: 'Software & subscriptions', base: 640, day: 3, step: { from: -5, add: 80 }, method: 'Card' },
  { dept: ATLAS, item: 'Hosting', vendor: 'Cloud hosting', category: 'Software & subscriptions', base: 410, vary: 0.12, day: 5, method: 'Card' },
  { dept: ATLAS, item: 'Search campaigns', vendor: 'Search ads', category: 'Advertising', base: 2_200, vary: 0.35, day: 28, method: 'Card' },
  { dept: ATLAS, item: 'Client visits', vendor: 'Airline', category: 'Travel', base: 900, vary: 0.6, day: 18, chance: 0.6, method: 'Card' },
  { dept: ATLAS, item: 'Monthly accounting', vendor: 'Accounting firm', category: 'Professional fees', base: 1_250, day: 10, method: 'ACH' },
  { dept: ATLAS, item: 'Studio supplies', vendor: 'Office supplies store', category: 'Supplies', base: 180, vary: 0.5, day: 12, method: 'Card' },

  { dept: BIRCH, item: 'Payroll (1st)', vendor: 'Payroll', category: 'Payroll', base: 12_000, vary: 0.02, day: 1, method: 'ACH' },
  { dept: BIRCH, item: 'Payroll (15th)', vendor: 'Payroll', category: 'Payroll', base: 12_000, vary: 0.02, day: 15, method: 'ACH' },
  { dept: BIRCH, item: 'Store rent', vendor: 'Store lease', category: 'Rent & utilities', base: 6_800, day: 1, method: 'ACH' },
  { dept: BIRCH, item: 'Store power and water', vendor: 'Utilities', category: 'Rent & utilities', base: 950, vary: 0.2, day: 8, method: 'ACH' },
  { dept: BIRCH, item: 'Social campaigns', vendor: 'Social ads', category: 'Advertising', base: 3_100, vary: 0.4, day: 26, method: 'Card' },
  { dept: BIRCH, item: 'Card processing', vendor: 'Card processor', category: 'Payment fees', base: 1_450, vary: 0.25, day: 2, method: 'ACH' },
  { dept: BIRCH, item: 'Packaging', vendor: 'Packaging supplier', category: 'Supplies', base: 1_100, vary: 0.3, day: 14, method: 'ACH' },
  { dept: BIRCH, item: 'Store insurance', vendor: 'Insurance broker', category: 'Insurance', base: 720, day: 6, method: 'ACH' },
  { dept: BIRCH, item: 'Point of sale', vendor: 'Point-of-sale software', category: 'Software & subscriptions', base: 290, day: 4, method: 'Card' },

  { dept: CEDAR, item: 'Payroll (1st)', vendor: 'Payroll', category: 'Payroll', base: 15_500, vary: 0.01, day: 1, step: { from: -3, add: 2_400 }, method: 'ACH' },
  { dept: CEDAR, item: 'Payroll (15th)', vendor: 'Payroll', category: 'Payroll', base: 15_500, vary: 0.01, day: 15, step: { from: -3, add: 2_400 }, method: 'ACH' },
  { dept: CEDAR, item: 'Specialists', vendor: 'Specialist contractors', category: 'Contractors', base: 4_200, vary: 0.5, day: 22, method: 'ACH' },
  { dept: CEDAR, item: 'Project travel', vendor: 'Airline', category: 'Travel', base: 1_900, vary: 0.5, day: 9, chance: 0.8, method: 'Card' },
  { dept: CEDAR, item: 'Project stays', vendor: 'Hotel', category: 'Travel', base: 1_600, vary: 0.5, day: 11, chance: 0.8, method: 'Card' },
  { dept: CEDAR, item: 'CRM seats', vendor: 'CRM software', category: 'Software & subscriptions', base: 520, day: 3, method: 'Card' },
  { dept: CEDAR, item: 'Contract reviews', vendor: 'Law firm', category: 'Professional fees', base: 1_800, vary: 0.3, day: 24, chance: 0.4, method: 'ACH' },
  { dept: CEDAR, item: 'Professional liability', vendor: 'Insurance broker', category: 'Insurance', base: 610, day: 6, method: 'ACH' },

  { dept: SHARED_DEPARTMENT, item: 'Head office rent', vendor: 'Office lease', category: 'Rent & utilities', base: 7_500, day: 1, method: 'ACH' },
  { dept: SHARED_DEPARTMENT, item: 'Internet and phones', vendor: 'Internet & phone', category: 'Rent & utilities', base: 380, vary: 0.05, day: 7, method: 'Card' },
  { dept: SHARED_DEPARTMENT, item: 'Email and documents', vendor: 'Email & docs suite', category: 'Software & subscriptions', base: 460, day: 2, method: 'Card' },
  { dept: SHARED_DEPARTMENT, item: 'Business insurance', vendor: 'Business insurance', category: 'Insurance', base: 1_150, day: 6, method: 'ACH' },
  { dept: SHARED_DEPARTMENT, item: 'Bookkeeping', vendor: 'Bookkeeping', category: 'Professional fees', base: 950, day: 25, method: 'ACH' },
  { dept: SHARED_DEPARTMENT, item: 'Quarterly distribution', vendor: 'Partner distribution', category: 'Partner distributions', base: 12_000, day: 28, every: 3, method: 'Wire' },
];

/** Monthly revenue per business, before seasonality and noise. */
const REVENUE: { dept: string; base: number; growth: number; vary: number; season: (month: number) => number }[] = [
  { dept: ATLAS, base: 64_000, growth: 0.011, vary: 0.12, season: (m) => (m === 8 ? 0.85 : m === 12 ? 0.9 : 1) },
  { dept: BIRCH, base: 47_000, growth: 0.004, vary: 0.08, season: (m) => (m === 11 ? 1.3 : m === 12 ? 1.45 : m <= 2 ? 0.8 : 1) },
  { dept: CEDAR, base: 57_000, growth: 0.007, vary: 0.18, season: (m) => (m === 7 || m === 8 ? 0.88 : 1) },
];

/** A small seeded generator: the same seed always gives the same sequence. */
function random(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();

/** Open payments, by line and month offset, so the Needs you, Due soon and Outstanding figures have something to show. */
function openStatus(line: Line, offset: number, date: string, asOf: string): StoredStatus | null {
  const key = `${line.dept}|${line.item}`;
  const overdue: Record<string, [number, number]> = {
    [`${BIRCH}|Packaging`]: [-1, 9],
    [`${CEDAR}|Specialists`]: [-1, 4],
    [`${ATLAS}|Freelance designers`]: [-1, 2],
  };
  const pending: Record<string, number> = {
    [`${ATLAS}|Hosting`]: 5,
    [`${BIRCH}|Store rent`]: 9,
    [`${SHARED_DEPARTMENT}|Business insurance`]: 16,
    [`${CEDAR}|Project stays`]: 21,
  };
  const o = overdue[key];
  if (o && offset === o[0]) return { status: 'Pending', dueDate: addDays(asOf, -o[1]), note: null };
  if (offset === 0 && pending[key] !== undefined && date <= asOf) return { status: 'Pending', dueDate: addDays(asOf, pending[key]!), note: null };
  return null;
}

function build(asOf: string) {
  const current = asOf.slice(0, 7);
  const today = Number(asOf.slice(8, 10));
  const facts: ExpenseFact[] = [];
  const statuses = new Map<string, StoredStatus>();
  let n = 0;

  for (let offset = -(HISTORY - 1); offset <= AHEAD; offset++) {
    const month = addMonths(current, offset);
    const monthNo = Number(month.slice(5, 7));
    const future = offset > 0;
    for (const line of LINES) {
      const rnd = random(`${line.dept}|${line.item}|${month}`);
      if (line.every && monthNo % line.every !== 0) continue;
      // Forward months are estimates at the typical amount; past months vary and some lines skip a month.
      if (!future && line.chance !== undefined && rnd() > line.chance) continue;
      const day = Math.min(line.day, lastDay(month));
      if (offset === 0 && day > today) continue; // the current month only has what has happened so far
      const date = `${month}-${pad(day)}`;
      const base = line.base + (line.step && offset >= line.step.from ? line.step.add : 0);
      const amount = future ? base : base * (1 + (line.vary ?? 0) * (rnd() * 2 - 1));
      const key = `sample:${line.dept}|${line.item}|${month}`;
      n++;
      facts.push({
        id: key,
        key,
        kind: 'GRID',
        batchId: 'sample',
        lineKey: `${line.dept}|${line.item}`,
        month,
        txnDate: date,
        department: line.dept,
        sourceCategory: line.category,
        categoryOverride: null,
        item: line.item,
        description: line.item,
        vendor: line.vendor,
        amount: money(amount),
        currency: 'USD',
        rawValue: money(amount),
        recordType: future ? 'Estimate' : 'Actual',
        countRole: 'ALWAYS',
        countGroup: null,
        isTrigger: false,
        recurringOverride: null,
        paymentMethod: line.method,
        reference: null,
        notes: null,
        sourceFile: 'Sample data',
        sheet: 'Sample',
        cell: null,
        displayId: `S-${String(n).padStart(4, '0')}`,
      });
      if (future) continue;
      const open = openStatus(line, offset, date, asOf);
      if (open) statuses.set(key, open);
      else if (offset >= -2 || rnd() < 0.85) statuses.set(key, { status: 'Paid', dueDate: null, note: null });
    }
  }

  const revenue: RevenueFact[] = [];
  for (let offset = -(HISTORY - 1); offset <= AHEAD; offset++) {
    const month = addMonths(current, offset);
    const monthNo = Number(month.slice(5, 7));
    for (const r of REVENUE) {
      const rnd = random(`revenue|${r.dept}|${month}`);
      const trend = r.base * (1 + r.growth) ** (offset + HISTORY) * r.season(monthNo);
      let amount = offset > 0 ? trend : trend * (1 + r.vary * (rnd() * 2 - 1));
      if (offset === 0 && today < 15) amount /= 2; // invoiced on the 1st and the 15th: the current month has what is billed so far
      revenue.push({ key: `sample:revenue|${r.dept}|${month}`, department: r.dept, month, amount: money(amount), recordType: offset > 0 ? 'Projected' : 'Actual', cell: '' });
    }
  }

  const ref: RefData = { departments: DEPARTMENTS, categories: CATEGORIES, mappings: [], fx: [] };
  const settings: Settings = { asOf, fyStartMonth: 1, recurringThreshold: 3, baselineMonths: 6, graceDays: 0 };
  const rows = deriveExpenses(facts, statuses, ref, settings);

  // Monthly run-rate budgets, a little under or over the typical spend.
  const budgetFactor: Record<string, number> = { [ATLAS]: 1.04, [BIRCH]: 0.97, [CEDAR]: 1.02, [SHARED_DEPARTMENT]: 1.0 };
  const budgets = DEPARTMENTS.map((dept) => {
    const typical = LINES.filter((l) => l.dept === dept && !l.every && l.category !== 'Partner distributions').reduce((a, l) => a + (l.base + (l.step?.add ?? 0)) * (l.chance ?? 1), 0);
    return { department: dept, amount: new Decimal(Math.round((typical * budgetFactor[dept]!) / 100) * 100) };
  });

  const subscriptionsMonthly = LINES.filter((l) => l.category === 'Software & subscriptions').reduce((a, l) => a.plus(l.base + (l.step?.add ?? 0)), ZERO);

  const domains: DomainData[] = [
    { domain: 'atlas-studio.example', price: '$24/yr', renewal: addDays(asOf, 12), note: '', sourceCell: '' },
    { domain: 'birch-retail.example', price: '$24/yr', renewal: addDays(asOf, 41), note: '', sourceCell: '' },
    { domain: 'cedar-services.example', price: '$18/yr', renewal: addDays(asOf, 203), note: '', sourceCell: '' },
  ];

  // Overdue payments, largest first, worded like the real list.
  const attention: AttentionItem[] = totalsRows(rows)
    .filter((r) => r.status === 'Overdue')
    .sort((a, b) => b.amountUsd!.toNumber() - a.amountUsd!.toNumber())
    .map((r) => {
      const late = r.dueDate ? daysBetween(r.dueDate, asOf) : null;
      return {
        id: `overdue:${r.key}`,
        kind: 'overdue' as const,
        tone: 'alert' as const,
        title: `${r.vendor} · ${fmtUsd(r.amountUsd!.toNumber())}`,
        detail: `${r.department}${late !== null ? ` · ${late === 1 ? '1 day' : `${late} days`} past due` : ' · overdue'}`,
        href: '/login',
        cta: 'View',
        markPaid: { key: r.key, dueDate: r.dueDate, note: null, undoStatus: r.storedStatus },
      };
    });

  return { rows, revenue, ref, settings, budgets, subscriptionsMonthly, domains, attention };
}

/** Sample imports and syncs, timed relative to now. */
function sampleActivity(now: number): ActivityItem[] {
  const items: [string, string, number][] = [
    ['Google sync', 'Committed a Google sync: Expenses workbook', 2 * 3600],
    ['Sam Lee', 'Committed an upload: Card statement', 26 * 3600],
    ['Google sync', 'Committed a Google sync: Revenue sheet', 30 * 3600],
    ['Alex Rivera', 'Committed a manual entry: Conference tickets', 3 * 86_400],
    ['Sam Lee', 'Rolled back an upload: Duplicate card statement', 5 * 86_400],
  ];
  return items.map(([who, text, secondsAgo], i) => {
    const at = new Date(now - secondsAgo * 1000);
    const s = secondsAgo;
    const when = s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86_400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86_400)} d ago`;
    const initials = who
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('');
    return { id: `sample-activity-${i}`, who, initials, text, when, whenIso: at.toISOString() };
  });
}

let memo: { asOf: string; data: ReturnType<typeof build> } | null = null;

/** The sample dashboard's data for today (built once per day). */
export function demoDashboardData(asOf: string = todayYmd()): DashboardData {
  if (memo?.asOf !== asOf) memo = { asOf, data: build(asOf) };
  const b = memo.data;
  return {
    rows: b.rows,
    revenue: b.revenue,
    ref: b.ref,
    settings: b.settings,
    domainAlertDays: 60,
    subscriptionsMonthly: b.subscriptionsMonthly,
    domains: b.domains,
    budgets: b.budgets,
    attention: b.attention,
    activity: sampleActivity(Date.now()),
  };
}
