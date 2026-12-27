import type { InputHTMLAttributes, SelectHTMLAttributes } from 'react';
import { Search } from 'lucide-react';
import styles from './FormControls.module.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Input({ label, hint, error, id, className = '', ...props }: InputProps) {
  return (
    <div className={styles.field}>
      {label && <label htmlFor={id} className={styles.label}>{label}</label>}
      <input id={id} className={`${styles.control} ${className}`} aria-invalid={Boolean(error)} {...props} />
      {error ? <span className={`${styles.hint} ${styles.error}`}>{error}</span> : hint && <span className={styles.hint}>{hint}</span>}
    </div>
  );
}

export interface SearchInputProps extends InputHTMLAttributes<HTMLInputElement> {}

export function SearchInput({ className = '', ...props }: SearchInputProps) {
  return (
    <div className={styles.searchWrap}>
      <Search size={15} strokeWidth={1.9} className={styles.searchIcon} aria-hidden="true" />
      <input type="search" className={`${styles.control} ${styles.searchInput} ${className}`} {...props} />
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
}

export function Select({ label, options, id, className = '', ...props }: SelectProps) {
  return (
    <div className={styles.field}>
      {label && <label htmlFor={id} className={styles.label}>{label}</label>}
      <select id={id} className={`${styles.control} ${className}`} {...props}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}
