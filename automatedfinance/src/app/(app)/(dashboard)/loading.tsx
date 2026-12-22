import { DEFAULT_ORDER, PACKED_SPAN, WIDGETS, packedSpans, spanVars } from '@/lib/dashboard/widgets';

/** Skeleton bento: the same grid and spans as the real dashboard, so nothing shifts when it arrives. */
export default function Loading() {
  const defs = new Map(WIDGETS.map((w) => [w.id, w]));
  const order = DEFAULT_ORDER.filter((id) => !defs.get(id)?.minRole);
  const spans = packedSpans(order);
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading the dashboard…</span>
      {/* The hero: about its height at each width (one column below lg, two beside each other from lg). */}
      <div className="mb-5 grid h-[520px] gap-8 rounded-[28px] border border-hairline bg-paper p-5 sm:h-[560px] sm:p-8 lg:h-[384px] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-12 lg:p-10">
        <div className="flex flex-col justify-between gap-8">
          <div className="skeleton h-7 w-64 max-w-full rounded-full" />
          <div>
            <div className="skeleton h-12 w-80 max-w-full rounded-[12px]" />
            <div className="skeleton mt-4 h-4 w-[460px] max-w-full rounded-[8px]" />
            <div className="skeleton mt-2 h-4 w-48 rounded-[8px]" />
          </div>
        </div>
        <div className="flex flex-col justify-end">
          <div className="skeleton h-3.5 w-52 rounded-[6px]" />
          <div className="skeleton mt-3 h-12 w-64 max-w-full rounded-[12px]" />
          <div className="skeleton mt-6 h-[112px] w-full rounded-[12px] sm:h-[140px] lg:h-[150px]" />
        </div>
      </div>
      <div className="skeleton mb-5 h-11 w-full rounded-[14px]" />
      <div className="grid grid-cols-1 gap-[14px] md:grid-cols-6 lg:grid-cols-12">
        {order.map((id) => {
          const kpi = id.startsWith('kpi-');
          return (
            <div key={id} className={`${PACKED_SPAN} surface p-5`} style={spanVars(spans.get(id)!)}>
              <div className="skeleton h-3.5 w-28 rounded-[6px]" />
              <div className={`skeleton mt-4 rounded-[10px] ${kpi ? 'h-8 w-40' : 'h-[220px] w-full'}`} />
              {kpi && <div className="skeleton mt-6 h-5 w-24 rounded-full" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
