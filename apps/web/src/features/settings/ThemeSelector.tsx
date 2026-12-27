import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../app/providers/ThemeProvider';
import { IconButton, Tooltip } from '../../components/ui';
import type { ThemeMode } from './theme-preferences';

const OPTIONS: Array<{ mode: ThemeMode; label: string; Icon: typeof Sun }> = [
  { mode: 'light', label: 'Light', Icon: Sun },
  { mode: 'dark', label: 'Dark', Icon: Moon },
  { mode: 'system', label: 'System', Icon: Monitor },
];

export function ThemeSelector() {
  const { mode, setMode } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Theme mode"
      style={{
        display: 'inline-flex',
        gap: 4,
        padding: 4,
        borderRadius: 'var(--radius-md)',
        background: 'var(--color-surface-secondary)',
        border: '1px solid var(--color-border)',
      }}
    >
      {OPTIONS.map(({ mode: optMode, label, Icon }) => {
        const active = mode === optMode;
        return (
          <button
            key={optMode}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setMode(optMode)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 'var(--radius-sm)',
              border: active ? '1px solid var(--color-accent-border)' : '1px solid transparent',
              background: active ? 'var(--color-surface)' : 'transparent',
              color: active ? 'var(--color-accent)' : 'var(--color-text-secondary)',
              fontSize: 'var(--text-caption)',
              fontWeight: active ? 600 : 500,
              cursor: 'pointer',
              transition: 'background var(--duration-fast) var(--ease-standard), color var(--duration-fast) var(--ease-standard)',
            }}
          >
            <Icon size={14} strokeWidth={1.85} />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ThemeToggleButton() {
  const { resolved, toggleLightDark } = useTheme();
  const isDark = resolved === 'dark';
  return (
    <Tooltip content={isDark ? 'Switch to light mode' : 'Switch to matte dark mode'}>
      <IconButton
        label={isDark ? 'Switch to light mode' : 'Switch to matte dark mode'}
        bordered
        onClick={toggleLightDark}
      >
        {isDark ? <Sun size={16} strokeWidth={1.85} /> : <Moon size={16} strokeWidth={1.85} />}
      </IconButton>
    </Tooltip>
  );
}
