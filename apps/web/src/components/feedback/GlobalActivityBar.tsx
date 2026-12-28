import { useIsFetching, useIsMutating } from '@tanstack/react-query';

/**
 * Global non-blocking hairline progress bar shown at the top edge
 * whenever any TanStack Query fetch or mutation is in flight.
 */
export function GlobalActivityBar() {
  const fetching = useIsFetching();
  const mutating = useIsMutating();
  if (fetching === 0 && mutating === 0) return null;

  return (
    <div
      className="ipovista-top-progress"
      role="status"
      aria-live="polite"
      aria-label={mutating > 0 ? 'Saving changes' : 'Loading data'}
    />
  );
}
