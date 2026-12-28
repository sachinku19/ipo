import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../app/providers/AuthProvider';
import { addWatchlist, getWatchlist, removeWatchlist } from '../services/investorService';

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
 * Unified watchlist hook:
 * - Signed-in users: backed directly by MongoDB Atlas via /api/v1/watchlist (shared across all pages).
 * - Guests: localStorage fallback until sign-in.
 */
export function useLocalWatchlist() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [localSlugs, setLocalSlugs] = useState<string[]>(() => readStoredSlugs());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localSlugs));
    } catch {
      // Ignore storage quota errors
    }
  }, [localSlugs]);

  const remoteQuery = useQuery({
    queryKey: ['watchlist'],
    queryFn: getWatchlist,
    enabled: Boolean(user),
  });

  const addMut = useMutation({
    mutationFn: ({ slug, companyName }: { slug: string; companyName?: string }) =>
      addWatchlist({ ipoSlug: slug, companyName }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['watchlist'] });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => removeWatchlist(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['watchlist'] });
    },
  });

  const remoteItems = remoteQuery.data?.data ?? [];

  const slugs = useMemo(() => {
    if (user) return remoteItems.map((i) => i.ipoSlug);
    return localSlugs;
  }, [user, remoteItems, localSlugs]);

  const isSaved = useCallback((slug: string) => slugs.includes(slug), [slugs]);

  const toggle = useCallback(
    (slug: string, companyName?: string) => {
      if (user) {
        const existing = remoteItems.find((i) => i.ipoSlug === slug);
        if (existing) {
          removeMut.mutate(existing.id);
        } else {
          addMut.mutate({ slug, companyName });
        }
        return;
      }
      setLocalSlugs((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
    },
    [user, remoteItems, addMut, removeMut]
  );

  return { slugs, isSaved, toggle };
}
