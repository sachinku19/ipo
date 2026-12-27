import type { ReactNode } from 'react';
import { AlertCircle, Inbox } from 'lucide-react';
import { Button } from '../ui/Button';
import styles from './Feedback.module.css';

export function Skeleton({
  height = 20,
  width = '100%',
  radius,
}: {
  height?: number;
  width?: number | string;
  radius?: string;
}) {
  return (
    <div
      className={styles.skeleton}
      style={{ height, width, ...(radius ? { borderRadius: radius } : {}) }}
      aria-hidden="true"
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.stateBox}>
      {icon ?? <Inbox size={24} strokeWidth={1.75} color="var(--color-text-muted)" />}
      <div className={styles.stateTitle}>{title}</div>
      <p className={styles.stateDesc}>{description}</p>
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load this view',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className={styles.stateBox} role="alert">
      <AlertCircle size={24} strokeWidth={1.75} color="var(--color-negative)" />
      <div className={styles.stateTitle}>{title}</div>
      <p className={styles.stateDesc}>{message}</p>
      {onRetry && (
        <div style={{ marginTop: 8 }}>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}
