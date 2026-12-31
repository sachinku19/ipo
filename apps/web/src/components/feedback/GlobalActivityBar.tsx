import { useIsMutating } from '@tanstack/react-query';

/**
 * Silent background reads never flash a loading bar.
 * Only shows a hairline progress indicator when saving/updating data (mutations).
 */
export function GlobalActivityBar() {
  const mutating = useIsMutating();
  if (mutating === 0) return null;

  return (
    <div
      className="ipovista-top-progress"
      role="status"
      aria-live="polite"
      aria-label="Saving changes"
    />
  );
}
