import type { ReactNode } from 'react';

export type Tone = 'neutral' | 'warn' | 'green' | 'blue' | 'purple' | 'orange' | 'red';

const TONES: Record<Tone, string> = {
  neutral: 'bg-line-soft text-body border-line',
  warn: 'bg-warn-soft text-warn border-warn-ring',
  green: 'bg-signal-soft text-signal border-signal/20',
  blue: 'bg-info-soft text-info border-info/20',
  purple: 'bg-resident-soft text-resident border-resident/20',
  orange: 'bg-provider-soft text-provider border-provider/20',
  red: 'bg-danger-soft text-danger border-danger/20',
};

export function Badge({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function statusTone(status: string): Tone {
  switch (status) {
    case 'Paid':
      return 'green';
    case 'Pending':
      return 'warn';
    case 'Overdue':
      return 'red';
    default:
      return 'neutral';
  }
}

export function recordTypeTone(recordType: string): Tone {
  if (recordType.startsWith('Estimate')) return 'purple';
  if (recordType.startsWith('Actual')) return 'green';
  if (recordType.startsWith('Summary')) return 'blue';
  if (recordType.startsWith('Manual')) return 'orange';
  return 'neutral';
}

export const BATCH_TONE: Record<string, Tone> = { PREVIEW: 'warn', HELD: 'orange', COMMITTED: 'green', ROLLED_BACK: 'neutral', DISCARDED: 'neutral' };
