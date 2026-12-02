'use client';

import { ActionForm, Submit } from '@/components/ui/ActionForm';
import { setParAction } from './actions';

export function ParForm({ productId, par, fallback }: { productId: string; par: number | null; fallback: number }) {
  return (
    <ActionForm action={setParAction} className="flex items-center gap-1.5">
      <input type="hidden" name="productId" value={productId} />
      <label className="sr-only" htmlFor={`par-${productId}`}>
        Par level
      </label>
      <input
        id={`par-${productId}`}
        name="par"
        inputMode="numeric"
        defaultValue={par ?? ''}
        placeholder={String(fallback)}
        className="tabular w-14 rounded-md border border-line bg-paper px-2 py-1 text-right text-[13px] focus:border-line-strong"
      />
      <Submit variant="ghost" size="sm" className="px-2! py-1!">
        Set
      </Submit>
    </ActionForm>
  );
}
