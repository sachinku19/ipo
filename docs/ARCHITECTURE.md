# IPOVISTA Architecture

## High-Level Design

IPOVISTA uses a decoupled three-runtime architecture coordinated inside a `pnpm` monorepo:

1. **Web Client (`apps/web`)**: Presentation, client-side routing, TanStack Query caching, and accessible CSS Module UI components. Communicates strictly over versioned HTTP APIs (`/api/v1`) and Socket.IO rooms.
2. **Core API (`apps/api`)**: Request validation (Zod), MongoDB persistence (Mongoose), provider-independent external data normalization, compliance gates (e.g., `GMP_MODULE_ENABLED`), rate limiting, and Socket.IO event fan-out.
3. **Analytics Service (`services/analytics`)**: Independently deployable Python FastAPI service performing deterministic financial calculations (growth %, margins, P/E multiples) without duplicating logic inside Node.js.

## Service Boundaries

| Boundary | Owns | Does Not Own |
| --- | --- | --- |
| `apps/web` | UI rendering, route code splitting, local state, API fetching | Secrets, financial calculation formulas, scraping |
| `apps/api` | Auth, DB storage, provider adapters, compliance gating, Socket.IO rooms | Complex numerical modeling, UI rendering |
| `services/analytics` | Pure financial calculations, division-by-zero & null-safe math | Database writes, user sessions, external scraping |
| `packages/*` | Shared TypeScript types, Zod schemas, route/event constants | Runtime side effects |

## Data Flow & Integrity Rules
- External data enters through adapters implementing `IpoDataProvider` (`apps/api/src/integrations/index.ts`).
- Every domain record carries a `DataSource` classifying it as `OFFICIAL`, `ESTIMATED`, or `UNOFFICIAL_OBSERVATION`.
- Unavailable values are explicitly `null` — never coerced to `0`.

## Extension Points Prepared in Stage 1
- **Socket.IO:** Rooms `ipo:<slug>` and `user:<userId>` in `apps/api/src/sockets/index.ts`.
- **BullMQ / Redis:** Optional queue registration contract in `apps/api/src/jobs/index.ts`.
- **AI Providers:** Server-side environment hooks (`AI_PROVIDER`, keys) kept strictly out of frontend bundles.
- **Capacitor Android:** Relative/env-configurable `VITE_API_BASE_URL`, `viewport-fit=cover`, safe-area padding, and `manifest.webmanifest`.
