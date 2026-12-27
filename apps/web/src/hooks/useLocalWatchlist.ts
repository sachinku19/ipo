import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'ipovista_local_watchlist_v1';

function readStoredSlugs(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Local-only watchlist state for Stage 2.
 * Account-synced persistence connects when JWT auth activates in Stage 3.
 */
export function useLocalWatchlist() {
  const [slugs, setSlugs] = useState<string[]>(() => readStoredSlugs());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slugs));
    } catch {
      // Ignore storage quota errors
    }
  }, [slugs]);

  const isSaved = useCallback((slug: string) => slugs.includes(slug), [slugs]);

  const toggle = useCallback((slug: string) => {
    setSlugs((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
  }, []);

  return { slugs, isSaved, toggle };
}
