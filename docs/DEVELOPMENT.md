# IPOVISTA Development Guide

## Conventions
- **TypeScript:** Strict mode across all workspaces (`@ipovista/config/tsconfig.base.json`).
- **Styling:** CSS Modules consuming CSS custom properties from `apps/web/src/styles/tokens.css`. Do not introduce Tailwind CSS.
- **No fabricated data:** Unavailable metrics must be typed and rendered as `null` / `—` rather than `0` or mock numbers.
- **Icons:** Use `lucide-react` exclusively.
- **File naming:**
  - React components/pages: `PascalCase.tsx` + `PascalCase.module.css`
  - API module files: `<domain>.{model,service,controller,routes}.ts`
  - Python modules: `snake_case.py`

## Branching & Quality Checks
- Feature branches: `feat/<stage>-<scope>`
- Bug fixes: `fix/<scope>`
- Before opening a PR:
  1. `pnpm build` passes across all packages, API, and web.
  2. `pytest` passes in `services/analytics`.
  3. No `.env` files, secrets, or unnecessary sensitive investor fields are committed.
