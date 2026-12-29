import { useEffect, useState } from 'react';
import { WifiOff, Loader2 } from 'lucide-react';
import { subscribeSlowBackend } from '../../lib/apiClient';

/**
 * Calm, non-blocking status pill shown only when offline or when a cold-starting
 * backend takes longer than 3.5s. Completely invisible during normal browsing.
 */
export function ConnectionStatusBanner() {
  const [offline, setOffline] = useState(
    () => (typeof navigator !== 'undefined' ? !navigator.onLine : false)
  );
  const [slowBackend, setSlowBackend] = useState(false);

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    const unsub = subscribeSlowBackend(setSlowBackend);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      unsub();
    };
  }, []);

  if (!offline && !slowBackend) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 'max(14px, env(safe-area-inset-bottom))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9990,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 14px',
        borderRadius: '999px',
        background: 'var(--color-tooltip-bg)',
        color: 'var(--color-tooltip-text)',
        border: `1px solid ${offline ? 'var(--color-negative-border)' : 'var(--color-accent-border)'}`,
        boxShadow: 'var(--shadow-sm)',
        fontSize: 12,
        fontWeight: 500,
        maxWidth: 'calc(100vw - 24px)',
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
      }}
    >
      {offline ? (
        <>
          <WifiOff size={13} color="var(--color-negative)" />
          <span>You&apos;re offline — showing cached data</span>
        </>
      ) : (
        <>
          <Loader2 size={13} color="var(--color-accent)" className="ipovista-spin" />
          <span>Waking up server…</span>
        </>
      )}
    </div>
  );
}
