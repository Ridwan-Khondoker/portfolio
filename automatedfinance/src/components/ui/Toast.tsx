'use client';

import { AnimatePresence, motion } from 'motion/react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type ToastInput = { message: string; tone?: 'default' | 'error'; undo?: () => void | Promise<void> };
type ToastItem = ToastInput & { id: number };

const Ctx = createContext<(t: ToastInput) => void>(() => undefined);

/** Confirms an action in a small ink pill at the bottom centre, with Undo when the action can be reversed. */
export function useToast() {
  return useContext(Ctx);
}

const LIFETIME = 4000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback(
    (t: ToastInput) => {
      if (timer.current) clearTimeout(timer.current);
      seq.current += 1;
      setToast({ ...t, id: seq.current });
      timer.current = setTimeout(() => setToast(null), LIFETIME);
    },
    [],
  );

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              onPointerEnter={() => timer.current && clearTimeout(timer.current)}
              onPointerLeave={() => (timer.current = setTimeout(() => setToast(null), 1800))}
              className={`pointer-events-auto flex max-w-[92vw] items-center gap-3 rounded-full py-2 pr-2 pl-4 text-[13px] shadow-[var(--shadow-pop)] ${
                toast.tone === 'error' ? 'bg-danger text-white dark:text-[#111]' : 'bg-ink text-on-ink'
              }`}
            >
              <span className="min-w-0 truncate">{toast.message}</span>
              {toast.undo && (
                <button
                  type="button"
                  onClick={async () => {
                    const undo = toast.undo!;
                    dismiss();
                    await undo();
                  }}
                  className="press cursor-pointer rounded-full bg-on-ink/15 px-3 py-1 font-semibold hover:bg-on-ink/25"
                >
                  Undo
                </button>
              )}
              <button type="button" onClick={dismiss} aria-label="Dismiss" className="press grid h-7 w-7 cursor-pointer place-items-center rounded-full hover:bg-on-ink/15">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
