import type { Role } from '@prisma/client';
import type { SearchParams } from '@/lib/server/filters';
import { resolveOrder } from '@/lib/dashboard/widgets';
import { DEMO_COMPANY, demoDashboardData } from '@/lib/demo/data';
import { DashboardView } from '@/components/dashboard/DashboardView';

export const metadata = { title: 'Sample dashboard' };

// Every widget, as an Editor sees them.
const ROLE: Role = 'EDITOR';

function fmtDate(ymd: string) {
  return new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export default async function DemoPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const data = demoDashboardData();
  const order = resolveOrder(null, ROLE);
  const chip = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-paper px-2.5 py-1 text-[12px] text-body';
  return (
    <DashboardView
      demo
      demoCompany={DEMO_COMPANY}
      data={data}
      params={params}
      firstName={null}
      order={order}
      defaultOrder={order}
      chips={
        <>
          <span className={chip}>
            <span aria-hidden className="ping ping-slow relative h-2 w-2 rounded-full bg-accent" />
            As of <strong className="font-semibold text-ink">{fmtDate(data.settings.asOf)}</strong>
          </span>
          <span className={chip}>
            <span aria-hidden className="h-2 w-2 rounded-full bg-heat" />
            Sample data
          </span>
        </>
      }
    />
  );
}
