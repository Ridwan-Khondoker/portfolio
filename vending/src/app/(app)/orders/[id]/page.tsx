import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requirePageUser } from '@/lib/server/auth';
import { loadSettings, productImageUrl } from '@/lib/server/settings';
import { fmtDateTime, fmtUsd } from '@/lib/time';
import { Card } from '@/components/ui/Card';
import { PageHead, ProductThumb, StatusTag, td, th } from '@/components/vend';

export const metadata = { title: 'Order' };

type Raw = { transactions?: { HAHAtransactionID?: string; providerTransactionID?: string; amount?: string; currency?: string; Date?: string }[]; saleTenders?: { type?: string; amount?: string }[] };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser();
  const id = decodeURIComponent((await params).id);
  const s = await prisma.sale.findUnique({ where: { id }, include: { items: { orderBy: { line: 'asc' } }, machine: true } });
  if (!s) notFound();
  const { timeZone: tz } = await loadSettings();
  const images = new Map((await prisma.product.findMany({ where: { id: { in: s.items.map((i) => i.productId).filter(Boolean) as string[] } }, select: { id: true, image: true } })).map((p) => [p.id, p.image]));
  const raw = s.raw as Raw;
  const tx = raw.transactions ?? [];

  return (
    <div>
      <p className="mb-2 text-[13px]">
        <Link href="/orders" className="text-muted hover:text-ink">
          ← Orders
        </Link>
      </p>
      <PageHead
        title={
          <span className="flex flex-wrap items-center gap-3">
            {fmtUsd(Number(s.total) - Number(s.refunded))}
            <StatusTag status={s.status} refunded={Number(s.refunded) > 0} />
          </span>
        }
        sub={
          <>
            Order {s.id} ·{' '}
            <Link href={`/machines/${encodeURIComponent(s.machineId)}`} className="hover:underline">
              {s.machine.displayName || s.machine.name}
            </Link>{' '}
            · {fmtDateTime(s.saleAt, tz)}
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Items">
          <table className="w-full text-[13px]">
            <thead>
              <tr>
                <th className={`${th} pl-0!`}>Product</th>
                <th className={`${th} text-right!`}>Qty</th>
                <th className={`${th} text-right!`}>Price</th>
                <th className={`${th} text-right!`}>Tax</th>
                <th className={`${th} pr-0! text-right!`}>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {s.items.map((i) => (
                <tr key={String(i.id)} className="border-t border-line-soft">
                  <td className={`${td} pl-0`}>
                    <span className="flex items-center gap-2.5">
                      <ProductThumb src={productImageUrl(i.productId ? images.get(i.productId) : null)} name={i.productName} size={34} />
                      <span>
                        <span className="block text-ink">{i.productName}</span>
                        {i.isRefund && <span className="text-[11.5px] font-semibold text-resident">Refunded</span>}
                      </span>
                    </span>
                  </td>
                  <td className={`${td} tabular text-right`}>{i.quantity}</td>
                  <td className={`${td} tabular text-right`}>{fmtUsd(Number(i.price))}</td>
                  <td className={`${td} tabular text-right text-muted`}>{fmtUsd(Number(i.tax))}</td>
                  <td className={`${td} tabular pr-0 text-right text-ink`}>{fmtUsd(Number(i.subTotal))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line">
                <td colSpan={3} className={`${td} pl-0 text-muted`}>
                  {s.units} item{s.units === 1 ? '' : 's'}
                </td>
                <td className={`${td} tabular text-right text-muted`}>{fmtUsd(Number(s.tax))}</td>
                <td className={`${td} tabular pr-0 text-right font-semibold text-ink`}>{fmtUsd(Number(s.total))}</td>
              </tr>
              {Number(s.refunded) > 0 && (
                <tr>
                  <td colSpan={4} className={`${td} pl-0 text-resident`}>
                    Refunded
                  </td>
                  <td className={`${td} tabular pr-0 text-right text-resident`}>−{fmtUsd(Number(s.refunded))}</td>
                </tr>
              )}
            </tfoot>
          </table>
        </Card>
        <Card title="Payment">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-muted">Status</dt>
            <dd className="text-ink">{s.status}</dd>
            <dt className="text-muted">Door opened</dt>
            <dd className="text-ink">{s.createdAt ? fmtDateTime(s.createdAt, tz) : '—'}</dd>
            <dt className="text-muted">Paid</dt>
            <dd className="text-ink">{fmtDateTime(s.saleAt, tz)}</dd>
            <dt className="text-muted">Tender</dt>
            <dd className="text-ink">{(raw.saleTenders ?? []).map((t) => `${t.type ?? '?'} ${t.amount ? fmtUsd(Number(t.amount)) : ''}`).join(', ') || s.tender || '—'}</dd>
            <dt className="text-muted">Customer ref.</dt>
            <dd className="font-mono text-[12px] text-ink">{s.consumerId ?? '—'}</dd>
            {tx.map((t, i) => (
              <div key={i} className="contents">
                <dt className="text-muted">Transaction</dt>
                <dd className="font-mono text-[12px] text-ink">
                  {t.providerTransactionID || t.HAHAtransactionID}
                  {t.amount ? ` · ${fmtUsd(Number(t.amount))} ${t.currency ?? ''}` : ''}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[12px] text-muted">Refunds and re-charges are done in the Haha app; they show here at the next sync.</p>
        </Card>
      </div>
    </div>
  );
}
