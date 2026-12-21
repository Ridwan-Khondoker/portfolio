// Decimal-safe money. Amounts are kept at full source precision and rounded only for display,
// which is how the source workbook computes its totals (e.g. 69,219.853 shows as 69,219.85).
import Decimal from 'decimal.js';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export const ZERO = new Decimal(0);

export function dec(v: Decimal.Value | null | undefined): Decimal {
  if (v === null || v === undefined || v === '') return ZERO;
  return new Decimal(v);
}

export function sumDec(values: Iterable<Decimal | null | undefined>): Decimal {
  let s = ZERO;
  for (const v of values) if (v) s = s.plus(v);
  return s;
}

/** Number rounded to cents (for JSON, charts and comparisons). */
export function cents(v: Decimal | null | undefined): number {
  if (!v) return 0;
  return v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function toNum(v: Decimal | null | undefined): number {
  return v ? v.toNumber() : 0;
}

/** A JS number from a spreadsheet, as the exact decimal string of that double (shortest round-trip form). */
export function numToDecString(n: number): string {
  return new Decimal(String(n)).toString();
}

// Display formatting lives in ./format (no decimal.js), so client components can share it.
export { fmtPct, fmtUsd } from './format';
