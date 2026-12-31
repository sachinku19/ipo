import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
  /** Shows subtle emerald/rose flash when live value ticks up or down */
  flashOnChange?: boolean;
  formatIndian?: boolean;
}

/**
 * Smoothly interpolates numeric price/percentage transitions using requestAnimationFrame
 * and briefly flashes emerald (up) or rose (down) when a live quote changes.
 */
export function AnimatedNumber({
  value,
  decimals = 2,
  prefix = '',
  suffix = '',
  durationMs = 460,
  className,
  flashOnChange = true,
  formatIndian = true,
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const [direction, setDirection] = useState<'up' | 'down' | null>(null);
  const prevValueRef = useRef(value);
  const rafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = prevValueRef.current;
    const endVal = value;
    if (!Number.isFinite(endVal) || startVal === endVal) {
      setDisplay(endVal);
      return;
    }

    const wentUp = endVal > startVal;
    prevValueRef.current = endVal;

    if (flashOnChange) {
      setDirection(wentUp ? 'up' : 'down');
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setDirection(null), 950);
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || durationMs <= 0) {
      setDisplay(endVal);
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for silky stock ticker feel
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (endVal - startVal) * eased);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        setDisplay(endVal);
      }
    };

    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [value, durationMs, flashOnChange]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const formatted = Number.isFinite(display)
    ? formatIndian
      ? display.toLocaleString('en-IN', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : display.toFixed(decimals)
    : '—';

  const colorStyle =
    direction === 'up'
      ? { color: 'var(--color-positive)', transition: 'color 180ms ease' }
      : direction === 'down'
        ? { color: 'var(--color-negative)', transition: 'color 180ms ease' }
        : { transition: 'color 480ms ease' };

  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums', ...colorStyle }}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
