import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiSuccessResponse, WatchlistItemRecord } from '@ipovista/shared-types';
import { useAuth } from '../app/providers/AuthProvider';
import { addWatchlist, getWatchlist, removeWatchlist } from '../services/investorService';

const STORAGE_KEY = 'ipovista_local_watchlist_v1';
const WATCHLIST_KEY = ['watchlist'] as const;

type WatchlistCache = ApiSuccessResponse<WatchlistItemRecord[]> | undefined;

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
 * Optimistic, instant-feedback watchlist hook:
 * - Signed-in users: 0ms optimistic TanStack Query cache updates backed by MongoDB Atlas.
 * - Direct cache write-back eliminates redundant GET round-trips after POST/DELETE.
 * - Automatic rollback on failure + per-slug duplicate-click protection.
 * - Guests: instant localStorage fallback until sign-in.
 */
export function useLocalWatchlist() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const inFlightRef = useRef<Set<string>>(new Set());
  const [localSlugs, setLocalSlugs] = useState<string[]>(() => readStoredSlugs());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localSlugs));
    } catch {
      // Ignore storage quota errors
    }
  }, [localSlugs]);

  const remoteQuery = useQuery({
    queryKey: WATCHLIST_KEY,
    queryFn: getWatchlist,
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const addMut = useMutation({
    mutationFn: ({ slug, companyName }: { slug: string; companyName?: string }) =>
      addWatchlist({ ipoSlug: slug, companyName }),
    onMutate: async ({ slug, companyName }) => {
      inFlightRef.current.add(slug);
      await qc.cancelQueries({ queryKey: WATCHLIST_KEY });
      const previous = qc.getQueryData<WatchlistCache>(WATCHLIST_KEY);
      const tempId = `temp-${slug}`;
      const optimisticItem: WatchlistItemRecord = {
        id: tempId,
        userId: user?.id ?? '',
        ipoSlug: slug,
        companyName: companyName ?? slug,
        notes: null,
        targetPriceNote: null,
        tag: null,
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      qc.setQueryData<WatchlistCache>(WATCHLIST_KEY, (old) => {
        const list = old?.data ?? [];
        if (list.some((item) => item.ipoSlug === slug)) return old;
        return old
          ? { ...old, data: [optimisticItem, ...list] }
          : { success: true, data: [optimisticItem], meta: { timestamp: new Date().toISOString() } };
      });
      return { previous, tempId };
    },
    onSuccess: (res, { slug }, ctx) => {
      // Replace temporary optimistic item with the real persisted MongoDB record (zero extra GET)
      qc.setQueryData<WatchlistCache>(WATCHLIST_KEY, (old) => {
        if (!old) return { success: true, data: [res.data], meta: res.meta };
        const filtered = old.data.filter((item) => item.id !== ctx?.tempId && item.ipoSlug !== slug);
        return { ...old, data: [res.data, ...filtered] };
      });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData<WatchlistCache>(WATCHLIST_KEY, ctx.previous);
      }
    },
    onSettled: (_data, _err, { slug }) => {
      inFlightRef.current.delete(slug);
    },
  });

  const removeMut = useMutation({
    mutationFn: ({ id }: { id: string; slug: string }) => removeWatchlist(id),
    onMutate: async ({ id, slug }) => {
      inFlightRef.current.add(slug);
      await qc.cancelQueries({ queryKey: WATCHLIST_KEY });
      const previous = qc.getQueryData<WatchlistCache>(WATCHLIST_KEY);
      qc.setQueryData<WatchlistCache>(WATCHLIST_KEY, (old) => {
        if (!old) return old;
        return { ...old, data: old.data.filter((item) => item.id !== id && item.ipoSlug !== slug) };
      });
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData<WatchlistCache>(WATCHLIST_KEY, ctx.previous);
      }
    },
    onSettled: (_data, _err, { slug }) => {
      inFlightRef.current.delete(slug);
    },
  });

  const remoteItems = remoteQuery.data?.data ?? [];

  const slugs = useMemo(() => {
    if (user) return remoteItems.map((i) => i.ipoSlug);
    return localSlugs;
  }, [user, remoteItems, localSlugs]);

  const savedSet = useMemo(() => new Set(slugs), [slugs]);
  const isSaved = useCallback((slug: string) => savedSet.has(slug), [savedSet]);

  const toggle = useCallback(
    (slug: string, companyName?: string) => {
      if (user) {
        if (inFlightRef.current.has(slug)) return;
        const current = qc.getQueryData<WatchlistCache>(WATCHLIST_KEY)?.data ?? remoteItems;
        const existing = current.find((i) => i.ipoSlug === slug);
        if (existing) {
          if (existing.id.startsWith('temp-')) return;
          removeMut.mutate({ id: existing.id, slug });
        } else {
          addMut.mutate({ slug, companyName });
        }
        return;
      }
      setLocalSlugs((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
    },
    [user, qc, remoteItems, addMut, removeMut]
  );

  return { slugs, isSaved, toggle };
}
