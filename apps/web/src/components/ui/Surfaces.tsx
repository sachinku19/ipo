import type { ReactNode } from 'react';
import styles from './Surfaces.module.css';

export function Card({
  children,
  variant = 'default',
  compact = false,
  className = '',
}: {
  children: ReactNode;
  variant?: 'default' | 'subtle';
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`${styles.card} ${variant === 'subtle' ? styles.subtle : ''} ${
        compact ? styles.compact : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

export interface BadgeProps {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'positive' | 'negative' | 'highlight';
}

export function Badge({ children, tone = 'neutral' }: BadgeProps) {
  return <span className={`${styles.badge} ${styles[tone]}`}>{children}</span>;
}

export interface StatDisplayProps {
  label: string;
  value: string | number | null;
  meta?: string;
  tone?: 'default' | 'positive' | 'negative';
}

export function StatDisplay({ label, value, meta, tone = 'default' }: StatDisplayProps) {
  const color =
    tone === 'positive'
      ? 'var(--color-positive)'
      : tone === 'negative'
        ? 'var(--color-negative)'
        : 'var(--color-text)';
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue} style={{ color }}>
        {value === null || value === undefined ? '—' : value}
      </span>
      {meta && <span className={styles.statMeta}>{meta}</span>}
    </div>
  );
}

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function SectionHeader({ title, subtitle, action }: SectionHeaderProps) {
  return (
    <div className={styles.sectionHeader}>
      <div>
        <h2 className={styles.sectionTitle}>{title}</h2>
        {subtitle && <p className={styles.sectionSubtitle}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
