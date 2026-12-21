// Brief in-process cache for the heavy, company-wide aggregates (derived rows, revenue, reconciliation).
// They hold no per-user data, so one copy serves every signed-in user. Any server action or sync bumps the data
// generation, so a change shows on the very next render; the TTL only bounds staleness from other processes.
// The generation lives on globalThis so every server bundle in this process (pages, actions, scheduler) shares it.

const TTL_MS = 20_000;

type Entry = { key: string; at: number; value: Promise<unknown> };
const g = globalThis as typeof globalThis & { __afDataGen?: number; __afCache?: Map<string, Entry> };

function store(): Map<string, Entry> {
  return (g.__afCache ??= new Map());
}

export function dataGeneration(): number {
  return g.__afDataGen ?? 0;
}

/** Call after anything that can change finance data or settings. */
export function bumpDataGeneration(): void {
  g.__afDataGen = dataGeneration() + 1;
  store().clear();
}

/** Memoise `fn` under `name` until the data changes, the day rolls over (as-of follows today) or the TTL passes. */
export function cached<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const key = `${dataGeneration()}|${new Date().toISOString().slice(0, 10)}`;
  const hit = store().get(name);
  if (hit && hit.key === key && Date.now() - hit.at < TTL_MS) return hit.value as Promise<T>;
  const value = fn();
  const entry: Entry = { key, at: Date.now(), value };
  store().set(name, entry);
  value.catch(() => {
    if (store().get(name) === entry) store().delete(name);
  });
  return value;
}
