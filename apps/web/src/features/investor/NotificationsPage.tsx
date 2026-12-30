import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, X } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/investorService';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui';

export function NotificationsPage() {
  const qc = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['notifications'], queryFn: getNotifications });
  const readOne = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      setErrorMsg(null);
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (e) => setErrorMsg((e as Error).message || 'Could not update notification.'),
  });
  const readAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      setErrorMsg(null);
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (e) => setErrorMsg((e as Error).message || 'Could not mark notifications read.'),
  });

  const items = query.data?.data ?? [];
  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Notifications"
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myIpo }, { label: 'Notifications' }]}
        actions={
          unreadCount > 0 ? (
            <Button variant="secondary" size="sm" loading={readAll.isPending} leftIcon={<CheckCheck size={14} />} onClick={() => readAll.mutate()}>
              Mark all read ({unreadCount})
            </Button>
          ) : undefined
        }
      />

      {errorMsg && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-negative-border)',
            background: 'var(--color-negative-soft)',
            color: 'var(--color-negative)',
            fontSize: 12.5,
          }}
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', display: 'flex' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <Skeleton height={180} />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" description="IPO and watchlist updates will appear here." />
      ) : (
        <Card compact>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {items.map((n, idx) => (
              <div
                key={n.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '12px 2px',
                  borderBottom: idx < items.length - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <div style={{ minWidth: 0, flex: '1 1 240px' }}>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                    <Badge tone={n.isRead ? 'neutral' : 'accent'}>{n.category.replaceAll('_', ' ')}</Badge>
                    {!n.isRead && <Badge tone="positive">New</Badge>}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{n.title}</div>
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', marginTop: 2 }}>{n.message}</p>
                </div>
                {!n.isRead && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={readOne.isPending && readOne.variables === n.id}
                    onClick={() => readOne.mutate(n.id)}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
