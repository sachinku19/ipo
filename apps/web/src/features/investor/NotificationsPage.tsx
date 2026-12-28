import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/investorService';
import { Badge, Button, Card, EmptyState, PageHeader } from '../../components/ui';

export function NotificationsPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['notifications'], queryFn: getNotifications });
  const readOne = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const readAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const items = query.data?.data ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="Notifications"
        description="Alerts filtered strictly by your notification preferences with duplicate prevention."
        breadcrumb={[{ label: 'My IPO', to: ROUTE_PATHS.myIpo }, { label: 'Notifications' }]}
        actions={
          <Button variant="secondary" size="sm" loading={readAll.isPending} leftIcon={<CheckCheck size={14} />} onClick={() => readAll.mutate()}>
            Mark all read
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState title="No notifications yet" description="IPO and watchlist updates will appear here." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map((n) => (
            <Card key={n.id} compact>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                    <Badge tone={n.isRead ? 'neutral' : 'accent'}>{n.category.replaceAll('_', ' ')}</Badge>
                    {!n.isRead && <Badge tone="positive">Unread</Badge>}
                  </div>
                  <strong>{n.title}</strong>
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>{n.message}</p>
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
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
