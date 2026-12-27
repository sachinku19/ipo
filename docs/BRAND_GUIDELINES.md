# IPOVISTA Brand Guidelines

**Product Name:** IPOVISTA  
**Tagline:** See Beyond the IPO.  
**Tone:** Calm, analytical, trustworthy, accessible — never hype-driven or trading-terminal noisy.

## Logo System
All brand marks are editable vector SVGs stored under `apps/web/public/brand/`:
- `logo.svg` — Primary horizontal lockup (Vista aperture symbol + `IPOVISTA` wordmark).
- `logo-symbol.svg` — Standalone geometric symbol representing visibility, perspective, and insight beyond the listing.
- `logo-monochrome.svg` — Single-color `#252922` version for print or restricted surfaces.
- `favicon.svg` — Simplified 32×32 icon optimized for small tab sizes.
- `app-icon.svg` — 512×512 icon for PWA and Android launcher generation.

**Misuse rules:** Do not distort, add 3D/drop shadows, apply gradients, or pair with generic stock arrows, dollar signs, or AI brain icons.

## Color Palette

| Token | Hex | Role |
| --- | --- | --- |
| `--color-bg` | `#F7F7F2` | Primary canvas background |
| `--color-surface` | `#FFFFFF` | Primary cards, sidebar, topbar |
| `--color-surface-secondary` | `#F0F0E9` | Subtle wells, hover states, search |
| `--color-text` | `#252922` | Primary ink |
| `--color-text-secondary` | `#74786F` | Labels, metadata, helper copy |
| `--color-accent` | `#25866A` | Primary brand emerald & active states |
| `--color-accent-light` | `#E7F2EC` | Soft active tint & positive chips |
| `--color-highlight` | `#C28B43` | Warm amber focus & compliance callouts |
| `--color-positive` | `#25866A` | Positive financial movement |
| `--color-negative` | `#C65F5F` | Negative financial movement & errors |
| `--color-border` | `#E8E8E0` | Subtle structural dividers |
| `--color-text-muted` | `#A0A397` | Placeholders and inactive icons |

## Typography
- **UI & Data:** `Inter` with `font-variant-numeric: tabular-nums` on all prices, percentages, and subscription metrics.
- **Display & Brand:** `Manrope` for page headings, section headers, and the wordmark.
- Prefer `500`–`600` weights; reserve `700` sparingly for top-level page titles.

## Iconography
- Strictly `lucide-react` at `1.75`–`1.9` stroke width, sized `14px`–`18px` inline and `24px` in empty/error states.

## Spacing & Radii
- Baseline spacing grid: `4px` (`4, 8, 12, 16, 20, 24, 32, 40`).
- Radii: `6px` small, `8px` controls, `12px` cards, `16px` modals, `9999px` badges.
