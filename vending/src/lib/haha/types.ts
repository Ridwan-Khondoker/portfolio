// Raw Haha shapes (as documented, plus what the live API actually returns) and tolerant normalisers.
// Observed differences from the docs: sales carry `total`/`grossTotal` (docs: saleTotal/saleGrossTotal), stock can be
// negative (sales are counted against stock that was never recorded at restock), and slot capacity is usually 0.

export type RawMarket = {
  marketId: string;
  marketName?: string;
  marketLocation?: string;
  timeZone?: string;
  clientNo?: string;
  deviceType?: string;
  status?: string;
  isOnline?: boolean;
  numberOfDoors?: number;
  numberOfLayers?: number;
  activationDate?: string;
  createdAt?: string;
  updatedAt?: string;
  networkCard?: string;
};

export type RawProduct = {
  productId: string;
  productCode?: string;
  productName?: string;
  productExternalId?: string;
  cost?: string | number;
  price?: string | number;
  productImage?: string;
  priceUnit?: string;
  alias?: string;
};

export type RawPlanogram = {
  marketId?: string;
  lastChangeDtm?: string;
  planogramId?: string | number;
  status?: string;
  racks?: { name: string; cells?: { rowIndex: number; columnIndex: number; productId?: string; productName?: string; productsInventory?: number; productsCapacity?: number }[] }[];
};

export type RawSaleItem = {
  productId?: string;
  productName?: string;
  quantity?: number;
  price?: string | number;
  itemFinalPrice?: string | number;
  itemSubTotal?: string | number;
  saleTaxes?: { taxesTotal?: string | number };
  isRefund?: boolean;
};

export type RawSale = {
  saleId: string;
  marketId: string;
  consumerId?: string;
  createdDtm?: string;
  saleDtm?: string;
  total?: string | number;
  saleTotal?: string | number;
  grossTotal?: string | number;
  saleGrossTotal?: string | number;
  saleTaxes?: { taxesTotal?: string | number };
  saleTenders?: { type?: string; amount?: string | number }[];
  saleItems?: RawSaleItem[];
  currencyCode?: string;
  isRefund?: boolean;
  status?: string;
  transactions?: { HAHAtransactionID?: string; providerTransactionID?: string; amount?: string | number; currency?: string; Date?: string }[];
};

export type RawRestock = {
  marketId: string;
  marketName?: string;
  operationType?: number;
  operationTypeLabel?: string;
  operatorUserName?: string;
  operatorEmail?: string;
  createdAt?: string;
  restockOpLogId: string | number;
};

/** Decimal text ("3.50") or number to a fixed 4-dp string Prisma accepts; junk becomes "0". */
export function dec(v: unknown): string {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
  return Number.isFinite(n) ? n.toFixed(4) : '0';
}

export function num(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
  return Number.isFinite(n) ? n : 0;
}

/** ISO 8601 with offset → Date. Timestamps without an offset (market createdAt etc.) are taken as UTC. */
export function date(v: unknown): Date | null {
  if (typeof v !== 'string' || !v.trim()) return null;
  const s = /[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v}Z`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Order statuses that represent money collected. */
export const PAID_STATUSES = ['PAID', 'PARTIALLY_PAID', 'PUSH_SUCCESS'] as const;
export function isPaidStatus(s: string): boolean {
  return (PAID_STATUSES as readonly string[]).includes(s);
}

export const STATUS_LABEL: Record<string, string> = {
  RECOGNIZING: 'Recognizing',
  UNPAID: 'Unpaid',
  PAID: 'Paid',
  NOT_CONSUMED: 'No purchase',
  PARTIALLY_PAID: 'Partially paid',
  PROCESSING: 'Processing',
  PUSH_SUCCESS: 'Paid',
  PUSH_FAILED: 'Payment failed',
};

export const DEVICE_TYPE_LABEL: Record<string, string> = {
  SINGLE_DOOR_CABINET: 'Single-door cabinet',
  DYNAMIC_SINGLE_DOOR: 'Smart cooler, single door',
  DYNAMIC_DOUBLE_DOOR: 'Smart cooler, double door',
};

export function normalizeSale(s: RawSale) {
  const items = (s.saleItems ?? []).map((it, i) => ({
    line: i,
    productId: it.productId || null,
    productName: (it.productName || it.productId || 'Unknown item').slice(0, 300),
    quantity: Math.trunc(num(it.quantity) || 1),
    price: dec(it.price),
    finalPrice: it.itemFinalPrice === undefined ? null : dec(it.itemFinalPrice),
    subTotal: dec(it.itemSubTotal ?? num(it.itemFinalPrice ?? it.price) * (num(it.quantity) || 1)),
    tax: dec(it.saleTaxes?.taxesTotal),
    isRefund: !!it.isRefund,
  }));
  const total = num(s.total ?? s.saleTotal ?? s.grossTotal ?? s.saleGrossTotal);
  const itemRefunds = items.filter((i) => i.isRefund).reduce((a, i) => a + Number(i.subTotal), 0);
  const refunded = s.isRefund && itemRefunds === 0 ? total : itemRefunds;
  const status = (s.status || 'UNKNOWN').toUpperCase();
  const saleAt = date(s.saleDtm) ?? date(s.createdDtm) ?? new Date();
  const tx = s.transactions?.[0];
  return {
    sale: {
      id: String(s.saleId),
      machineId: String(s.marketId),
      consumerId: s.consumerId || null,
      createdAt: date(s.createdDtm),
      saleAt,
      status,
      total: dec(total),
      grossTotal: (s.grossTotal ?? s.saleGrossTotal) === undefined ? null : dec(s.grossTotal ?? s.saleGrossTotal),
      tax: dec(s.saleTaxes?.taxesTotal),
      refunded: dec(refunded),
      isRefund: !!s.isRefund,
      tender: s.saleTenders?.[0]?.type || null,
      currency: tx?.currency || null,
      units: items.reduce((a, i) => a + i.quantity, 0),
      transactionId: tx?.providerTransactionID || tx?.HAHAtransactionID || null,
    },
    items: items.map((i) => ({ ...i, machineId: String(s.marketId), saleAt, paid: isPaidStatus(status) })),
  };
}
