import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidThemeMode, resolveThemeMode } from '../src/features/settings/theme-preferences.js';

function relativeLuminance(hex: string): number {
  const c = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const lin = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

describe('Matte Dark Mode theme logic & WCAG contrast', () => {
  it('resolves light, dark, and system theme preferences correctly', () => {
    assert.equal(resolveThemeMode('light', true), 'light');
    assert.equal(resolveThemeMode('dark', false), 'dark');
    assert.equal(resolveThemeMode('system', true), 'dark');
    assert.equal(resolveThemeMode('system', false), 'light');
    assert.equal(isValidThemeMode('dark'), true);
    assert.equal(isValidThemeMode('neon'), false);
  });

  it('meets WCAG AA (>= 4.5:1) for primary, secondary, emerald, champagne, positive & negative text on matte dark surfaces', () => {
    const surface = '#222620';
    const bg = '#171916';
    assert.ok(contrastRatio('#E8EAE3', bg) >= 10, `primary on bg too low`);
    assert.ok(contrastRatio('#E8EAE3', surface) >= 9, `primary on surface too low`);
    assert.ok(contrastRatio('#B0B5AA', surface) >= 6, `secondary on surface too low`);
    assert.ok(contrastRatio('#858C80', bg) >= 4.5, `muted on bg < 4.5`);
    assert.ok(contrastRatio('#72A88B', surface) >= 4.5, `emerald on surface < 4.5`);
    assert.ok(contrastRatio('#C4A675', surface) >= 4.5, `champagne on surface < 4.5`);
    assert.ok(contrastRatio('#83B99A', surface) >= 4.5, `positive on surface < 4.5`);
    assert.ok(contrastRatio('#D88780', surface) >= 4.5, `negative on surface < 4.5`);
  });
});
