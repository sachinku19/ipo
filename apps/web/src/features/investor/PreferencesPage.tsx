import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { getNotificationPrefs, updateNotificationPrefs } from '../../services/investorService';
import { Button, Card, ErrorState, PageHeader, SectionHeader, Skeleton } from '../../components/ui';
import { ThemeSelector } from '../settings/ThemeSelector';

const TOGGLES: Array<{ key: string; label: string }> = [
  { key: 'globalMute', label: 'Mute all notifications' },
  { key: 'ipoOpeningAlerts', label: 'IPO opening alerts' },
  { key: 'ipoClosingReminders', label: 'IPO closing reminders' },
  { key: 'allotmentReminders', label: 'Allotment reminders' },
  { key: 'listingReminders', label: 'Listing reminders' },
  { key: 'subscriptionUpdates', label: 'Subscription updates' },
  { key: 'gmpUpdates', label: 'GMP updates' },
  { key: 'watchlistNotifications', label: 'Watchlist updates' },
  { key: 'emailEnabled', label: 'Email alerts' },
  { key: 'pushEnabled', label: 'Push alerts' },
];

export function PreferencesPage() {
  const qc = useQueryClient();
  const { user, logout } = useAuth();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const query = useQuery({ queryKey: ['notif-prefs'], queryFn: getNotificationPrefs });
  const mut = useMutation({
    mutationFn: updateNotificationPrefs,
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Preferences saved.' });
      window.setTimeout(() => setFeedback(null), 2200);
      void qc.invalidateQueries({ queryKey: ['notif-prefs'] });
    },
    onError: (e) => {
      setFeedback({ type: 'err', text: (e as Error).message || 'Could not save preferences.' });
    },
  });

  const prefs = query.data?.data as Record<string, boolean> | undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Settings"
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myDashboard }, { label: 'Settings' }]}
      />

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            border: `1px solid ${feedback.type === 'ok' ? 'var(--color-accent-border)' : 'var(--color-negative-border)'}`,
            background: feedback.type === 'ok' ? 'var(--color-accent-light)' : 'var(--color-negative-soft)',
            color: feedback.type === 'ok' ? 'var(--color-accent)' : 'var(--color-negative)',
            fontSize: 12.5,
            fontWeight: 500,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {feedback.type === 'ok' && <Check size={14} />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', display: 'flex' }}>
            <X size={14} />
          </button>
        </div>
      )}

      <Card compact>
        <SectionHeader
          title="Account"
          subtitle={user ? `${user.name} · ${user.email}` : 'Sign in to sync across devices.'}
        />
        <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {user ? (
            <Button size="sm" variant="secondary" onClick={() => void logout()}>Sign Out</Button>
          ) : (
            <>
              <Link to="/login"><Button size="sm" variant="primary">Sign In</Button></Link>
              <Link to="/register"><Button size="sm" variant="secondary">Create Account</Button></Link>
            </>
          )}
        </div>
      </Card>

      <Card compact>
        <SectionHeader title="Appearance" subtitle="Warm Light, Velvet Emerald & Rose Dark, or System." />
        <div style={{ marginTop: 10 }}>
          <ThemeSelector />
        </div>
      </Card>

      <Card compact>
        <SectionHeader title="Alerts" />
        {query.isError ? (
          <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
        ) : query.isLoading || !prefs ? (
          <Skeleton height={220} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {TOGGLES.map((t, idx) => (
              <label
                key={t.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 2px',
                  fontSize: 13.5,
                  cursor: mut.isPending ? 'wait' : 'pointer',
                  borderBottom: idx < TOGGLES.length - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <span>{t.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(prefs[t.key])}
                  disabled={mut.isPending}
                  onChange={(e) => mut.mutate({ [t.key]: e.target.checked })}
                  style={{ width: 17, height: 17, accentColor: 'var(--color-accent)' }}
                />
              </label>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
