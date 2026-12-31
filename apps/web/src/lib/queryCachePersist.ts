import type { QueryClient } from '@tanstack/react-query';

const STORAGE_KEY = 'ipovista:swr-cache:v1';
const MAX_AGE_MS = 24 * 3600_000; // 24h stale-while-revalidate window
const MAX_ENTRIES = 45;
const MAX_BYTES = 1_200_000; // ~1.2 MB safe localStorage budget

// Only persist strictly public, non-sensitive, non-GMP-gated read-only queries.
const PERSISTABLE_PREFIXES = new Set([
  'market-overview',
  'market-indices',
  'market-top-gainers',
  'market-pulse-ipos',
  'ipo-list',
  'ipo-explorer',
  'ipo-detail',
  'ipo-calendar',
  'subscription-list',
  'live-quote',
  'multi-quote',
  'news-list',
  'news-summary',
  'institutional-summary',
]);

interface CachedEntry {
  k: string; // serialized queryKey
  key: unknown[];
  d: unknown; // real API response payload
  t: number; // savedAt epoch ms
}

function isPersistableKey(key: readonly unknown[]): boolean {
  const head = key[0];
  if (typeof head !== 'string') return false;
  return PERSISTABLE_PREFIXES.has(head);
}

/**
 * Synchronously hydrates the last real verified API responses from localStorage
 * into TanStack Query BEFORE the first React paint (< 3ms perceived startup!).
 * Every hydrated entry is marked stale so fresh data silently updates in the background.
 */
export function hydrateQueryCache(queryClient: QueryClient): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const entries = JSON.parse(raw) as unknown;
    if (!Array.isArray(entries)) return;

    const now = Date.now();
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as CachedEntry;
      if (!Array.isArray(e.key) || !isPersistableKey(e.key)) continue;
      if (typeof e.t !== 'number' || now - e.t > MAX_AGE_MS) continue;
      if (e.d === undefined || e.d === null) continue;

      queryClient.setQueryData(e.key, e.d, {
        // Backdate slightly so React Query immediately revalidates silently in the background
        updatedAt: Math.max(0, e.t - 10 * 60_000),
      });
    }
  } catch {
    // Ignore storage/parse errors — app still works cleanly
  }
}

/**
 * Subscribes to successful query updates and writes a compact, debounced
 * snapshot to localStorage so the next visit renders real data in < 3ms.
 */
export function attachQueryCachePersister(queryClient: QueryClient): () => void {
  let timer: number | null = null;

  const flush = () => {
    timer = null;
    try {
      const now = Date.now();
      const cache = queryClient.getQueryCache().getAll();
      const candidates: CachedEntry[] = [];

      for (const q of cache) {
        if (q.state.status !== 'success' || !q.state.data) continue;
        if (!isPersistableKey(q.queryKey)) continue;
        candidates.push({
          k: JSON.stringify(q.queryKey),
          key: [...q.queryKey],
          d: q.state.data,
          t: q.state.dataUpdatedAt || now,
        });
      }

      candidates.sort((a, b) => b.t - a.t);
      const trimmed = candidates.slice(0, MAX_ENTRIES);
      let json = JSON.stringify(trimmed);
      while (json.length > MAX_BYTES && trimmed.length > 5) {
        trimmed.pop();
        json = JSON.stringify(trimmed);
      }
      window.localStorage.setItem(STORAGE_KEY, json);
    } catch {
      // Ignore quota / private-browsing errors
    }
  };

  const scheduleFlush = () => {
    if (timer !== null) return;
    timer = window.setTimeout(flush, 600);
  };

  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success') {
      if (isPersistableKey(event.query.queryKey)) {
        scheduleFlush();
      }
    }
  });

  const onVisibilityHide = () => {
    if (document.visibilityState === 'hidden') {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      flush();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityHide);

  return () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', onVisibilityHide);
    if (timer !== null) window.clearTimeout(timer);
  };
}
