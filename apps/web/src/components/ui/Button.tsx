import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import styles from './Button.module.css';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  leftIcon,
  rightIcon,
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  const iconSize = size === 'sm' ? 12 : size === 'lg' ? 16 : 14;
  return (
    <button
      type="button"
      disabled={Boolean(disabled || loading)}
      aria-busy={loading || undefined}
      className={`${styles.button} ${styles[variant]} ${styles[size]} ${loading ? styles.loading : ''} ${className}`}
      {...props}
    >
      {loading ? <Loader2 size={iconSize} className={styles.spinner} aria-hidden="true" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 'sm' | 'md';
  bordered?: boolean;
}

export function IconButton({
  label,
  size = 'md',
  bordered = false,
  className = '',
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`${styles.iconButton} ${size === 'sm' ? styles.iconSm : styles.iconMd} ${
        bordered ? styles.iconBordered : ''
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
