import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ROUTE_PATHS } from '@ipovista/config';
import { useAuth } from '../../app/providers/AuthProvider';
import { getNotificationPrefs, updateNotificationPrefs } from '../../services/investorService';
import { Button, Card, PageHeader, SectionHeader, Skeleton } from '../../components/ui';
import { ThemeSelector } from '../settings/ThemeSelector';

const TOGGLES: Array<{ key: string; label: string }> = [
  { key: 'globalMute', label: 'Global Mute (silence all notifications)' },
  { key: 'ipoOpeningAlerts', label: 'IPO opening alerts' },
  { key: 'ipoClosingReminders', label: 'IPO closing reminders' },
  { key: 'allotmentReminders', label: 'Allotment reminders' },
  { key: 'listingReminders', label: 'Listing reminders' },
  { key: 'subscriptionUpdates', label: 'Subscription milestone updates' },
  { key: 'gmpUpdates', label: 'GMP observation updates (when module enabled)' },
  { key: 'watchlistNotifications', label: 'Watchlist updates' },
  { key: 'emailEnabled', label: 'Email channel (activates once provider configured)' },
  { key: 'pushEnabled', label: 'Push / Android FCM channel (activates once configured)' },
];

export function PreferencesPage() {
  const qc = useQueryClient();
  const { user, logout } = useAuth();
  const query = useQuery({ queryKey: ['notif-prefs'], queryFn: getNotificationPrefs });
  const mut = useMutation({
    mutationFn: updateNotificationPrefs,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notif-prefs'] }),
  });

  const prefs = query.data?.data as Record<string, boolean> | undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="Notification Preferences"
        description="Manage alert categories, global mute, and future Android/email delivery channels."
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myDashboard }, { label: 'Preferences' }]}
      />

      <Card>
        <SectionHeader
          title="Account"
          subtitle={user ? `Signed in as ${user.name} (${user.email})` : 'Sign in to sync your IPOVISTA account across sessions.'}
        />
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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

      <Card>
        <SectionHeader
          title="Appearance"
          subtitle="Choose between warm light mode, premium matte dark mode, or follow your device setting."
        />
        <div style={{ marginTop: 12 }}>
          <ThemeSelector />
        </div>
      </Card>

      <Card>
        {query.isLoading || !prefs ? (
          <Skeleton height={220} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {TOGGLES.map((t) => (
              <label key={t.key} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(prefs[t.key])}
                  onChange={(e) => mut.mutate({ [t.key]: e.target.checked })}
                />
                <span>{t.label}</span>
              </label>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
