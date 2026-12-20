// Private UI snapshots live only in this tab's memory, never in browser storage.
// They improve return navigation while every view revalidates with the API.
export function createInboxCache(maxEntries = 20, ttlMs = 30_000) {
  const entries = new Map<string, { data: unknown; at: number }>();
  let generation = 0;
  return {
    get generation() {
      return generation;
    },
    get<T>(key: string, now = Date.now()): T | undefined {
      const entry = entries.get(key);
      if (!entry || now - entry.at >= ttlMs) {
        entries.delete(key);
        return undefined;
      }
      return entry.data as T;
    },
    set<T>(key: string, data: T, ticket = generation, now = Date.now()) {
      if (!key || ticket !== generation) return;
      entries.delete(key);
      entries.set(key, { data, at: now });
      while (entries.size > maxEntries)
        entries.delete(entries.keys().next().value!);
    },
    delete(key: string) {
      entries.delete(key);
    },
    clear() {
      entries.clear();
      generation++;
    },
  };
}
export const inboxCache = createInboxCache();
if (typeof window !== "undefined") {
  // Keep this listener for the tab lifetime, even when Inbox is not mounted.
  window.addEventListener("enab:session-changed", () => inboxCache.clear());
}
