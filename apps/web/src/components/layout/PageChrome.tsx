import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import styles from './PageChrome.module.css';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {item.to && !isLast ? (
              <Link to={item.to} className={styles.crumbLink}>
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? styles.crumbCurrent : undefined}>{item.label}</span>
            )}
            {!isLast && <ChevronRight size={12} color="var(--color-text-muted)" aria-hidden="true" />}
          </span>
        );
      })}
    </nav>
  );
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumb?: BreadcrumbItem[];
  leading?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, description, breadcrumb, leading, actions }: PageHeaderProps) {
  return (
    <header className={styles.pageHeader}>
      <div>
        {breadcrumb && breadcrumb.length > 0 && <Breadcrumb items={breadcrumb} />}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {leading}
          <div>
            <h1 className={styles.pageTitle}>{title}</h1>
            {description && <p className={styles.pageDesc}>{description}</p>}
          </div>
        </div>
      </div>
      {actions && <div>{actions}</div>}
    </header>
  );
}
