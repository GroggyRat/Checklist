export type SaveState = "saved" | "saving" | "error";

/**
 * Debounced, keyed autosave queue. Each key (e.g. "item:<id>") holds the latest
 * save function; failures are retried after `retryMs`. `flush()` saves everything now.
 */
export function createAutosaver(onState: (s: SaveState) => void, retryMs = 3000) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const pending = new Map<string, () => Promise<void>>();
  const inflight = new Set<Promise<boolean>>();
  let failed = false;

  const settle = () => {
    if (failed) onState("error");
    else if (pending.size === 0 && inflight.size === 0) onState("saved");
  };

  async function run(key: string): Promise<boolean> {
    const t = timers.get(key);
    if (t) clearTimeout(t);
    timers.delete(key);
    const fn = pending.get(key);
    if (!fn) return true;
    pending.delete(key);
    onState("saving");
    const p = fn().then(
      () => true,
      () => false,
    );
    inflight.add(p);
    const ok = await p;
    inflight.delete(p);
    if (ok) {
      failed = false;
    } else {
      failed = true;
      // Re-queue unless a newer change already replaced it.
      if (!pending.has(key)) pending.set(key, fn);
      timers.set(
        key,
        setTimeout(() => void run(key), retryMs),
      );
    }
    settle();
    return ok;
  }

  return {
    schedule(key: string, fn: () => Promise<void>, delayMs: number) {
      pending.set(key, fn);
      const t = timers.get(key);
      if (t) clearTimeout(t);
      timers.set(
        key,
        setTimeout(() => void run(key), delayMs),
      );
      onState("saving");
    },
    async flush(): Promise<boolean> {
      const results = await Promise.all([...[...pending.keys()].map(run), ...inflight]);
      return results.every(Boolean) && pending.size === 0;
    },
    hasPending() {
      return pending.size > 0 || inflight.size > 0;
    },
    dispose() {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    },
  };
}
