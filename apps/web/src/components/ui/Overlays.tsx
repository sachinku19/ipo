import { useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from './Button';
import styles from './Overlays.module.css';

export interface TabItem {
  id: string;
  label: string;
}

export function Tabs({
  items,
  activeId,
  onChange,
}: {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className={styles.tabs} role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={activeId === item.id}
          className={`${styles.tab} ${activeId === item.id ? styles.tabActive : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Tooltip({
  content,
  children,
  placement = 'bottom',
}: {
  content: string;
  children: ReactNode;
  placement?: 'top' | 'bottom' | 'right';
}) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const show = () => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (placement === 'right') {
      setCoords({ top: rect.top + rect.height / 2, left: rect.right + 10 });
    } else if (placement === 'top') {
      setCoords({ top: rect.top - 8, left: rect.left + rect.width / 2 });
    } else {
      setCoords({ top: rect.bottom + 8, left: rect.left + rect.width / 2 });
    }
  };

  const hide = () => setCoords(null);

  const placementClass =
    placement === 'right'
      ? styles.tooltipRight
      : placement === 'top'
        ? styles.tooltipTop
        : styles.tooltipBottom;

  return (
    <span
      ref={wrapRef}
      className={styles.tooltipWrap}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            role="tooltip"
            className={`${styles.tooltipBox} ${placementClass}`}
            style={{ top: coords.top, left: coords.left }}
          >
            {content}
          </span>,
          document.body
        )}
    </span>
  );
}

export interface DropdownOption {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
}

export function Dropdown({ trigger, items }: { trigger: ReactNode; items: DropdownOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.dropdownWrap}>
      <div onClick={() => setOpen((v) => !v)}>{trigger}</div>
      {open && (
        <div className={styles.dropdownMenu} role="menu">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className={styles.dropdownItem}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h3 style={{ fontSize: 'var(--text-section)', fontWeight: 600 }}>{title}</h3>
          <IconButton label="Close dialog" size="sm" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Drawer({
  open,
  side = 'left',
  title,
  onClose,
  children,
}: {
  open: boolean;
  side?: 'left' | 'right';
  title?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <>
      <div className={styles.drawerBackdrop} onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title ?? 'Drawer panel'}
        className={`${styles.drawerPanel} ${side === 'left' ? styles.drawerLeft : styles.drawerRight}`}
      >
        {title && (
          <div className={styles.modalHeader}>
            <h3 style={{ fontSize: 'var(--text-section)', fontWeight: 600 }}>{title}</h3>
            <IconButton label="Close panel" size="sm" onClick={onClose}>
              <X size={16} />
            </IconButton>
          </div>
        )}
        {children}
      </div>
    </>
  );
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage = 'No records available.',
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  emptyMessage?: string;
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={{ textAlign: col.align ?? 'left' }}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} style={{ textAlign: 'center', color: 'var(--color-text-secondary)', padding: '24px 12px' }}>
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={getRowKey(row)}>
                {columns.map((col) => (
                  <td key={col.key} style={{ textAlign: col.align ?? 'left' }}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
