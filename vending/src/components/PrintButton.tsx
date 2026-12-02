'use client';

import { buttonClass } from '@/components/ui/Button';

export function PrintButton({ label = 'Print' }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass('ghost', 'sm')}>
      {label}
    </button>
  );
}
