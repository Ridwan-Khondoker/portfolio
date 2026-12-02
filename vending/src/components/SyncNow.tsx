'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { postJson } from '@/lib/client/fetch';
import { buttonClass } from '@/components/ui/Button';

/** Pull fresh data from Haha now (Editors and up). */
export function SyncNow() {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; msg?: string; ok?: boolean }>({ busy: false });
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={state.busy}
        className={buttonClass('ghost', 'sm')}
        onClick={async () => {
          setState({ busy: true });
          const r = await postJson('/api/sync', {});
          setState({ busy: false, ok: r.ok, msg: r.ok ? 'Synced.' : r.data.error || 'Sync failed.' });
          router.refresh();
        }}
      >
        {state.busy ? 'Syncing…' : 'Sync now'}
      </button>
      {state.msg && (
        <span role="status" className={`text-[12.5px] ${state.ok ? 'text-signal' : 'text-danger'}`}>
          {state.msg}
        </span>
      )}
    </span>
  );
}
