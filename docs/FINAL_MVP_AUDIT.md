# IPOVISTA — Final MVP Audit (Stage 11)

Audit date: 2026-12-27  
Scope: Complete pnpm monorepo (`apps/web`, `apps/api`, `services/analytics`, `packages/*`) across Stages 1–11.

## 1. Module Status Summary
| Module | Status | Notes |
|---|---|---|
| Brand identity, tokens & UI library | Complete | Warm ivory/emerald/gold design system, CSS Modules, Lucide icons, SVG brand assets |
| Dashboard & IPO Explorer (`/dashboard`, `/ipos`, `/ipos/:slug`) | Complete | Dynamic filters, tabs, pagination, provenance badges, SEO metadata |
| Financial Intelligence (Python + Node) | Complete | Decimal-safe growth, margins, P/E, issue structure, peer comparison |
| GMP, Subscription & Listing Calculator (`/gmp`, `/subscription`, `/listing-calculator`) | Complete | Unofficial GMP separated & disabled by default (`GMP_MODULE_ENABLED=false`) |
| AI Research & Document RAG (`/ai-research/*`) | Complete | PDF extraction, chunking, retrieval, citation validation, prompt guard; `AI_PROVIDER=none` |
| Investor Workspace (`/my-dashboard`, `/my-ipo/*`, `/allotment`, `/notifications`, `/settings`) | Complete | Watchlist, 14-state application machine, honest registrar links, P/L, prefs |
| Admin Control Centre (`/admin/*`) | Complete | 7 roles, 17 permissions, optimistic locking, append-only redacted audit log |
| Launch, SEO & Growth (`/`, `/learn`, `/methodology`, `/feedback`, `/contact`, `/onboarding`) | Complete | Dynamic `/sitemap.xml` & `/robots.txt`, JSON-LD, first-party consent analytics |
| Advanced Intelligence (`/intelligence/*`, `/compare/advanced`) | Complete | Anomaly detection, 7-dimension scoring, anti-leakage backtest, sector analytics, 13-section reports |
| Android / Capacitor | **Not configured** | No `capacitor.config.*` or `android/` directory exists in workspace |

## 2. Classified Issues & Blockers
| Severity | Issue | Resolution / Action Required |
|---|---|---|
| **CRITICAL** | Production JWT + DB-backed session authentication not yet wired (dev `x-user-id` / `x-admin-id` headers in use) | Required before public user launch |
| **CRITICAL** | Stage 5–10 data stores currently in-memory (only `Ipo`, `GmpObservation`, `SubscriptionSnapshot` have Mongoose models) | Wire MongoDB persistence + run restore drill before multi-instance prod |
| **HIGH** | Capacitor / Android project not initialized | Initialize Capacitor, configure prod API URL, build & sign APK if shipping Android |
| **HIGH** | No live official exchange/subscription/historical listing data feed connected | Onboard authorized providers; never scrape or fabricate |
| **MEDIUM** | Local `.env` absent; `.env.example` present | Populate secrets via environment manager per target env |
| **MEDIUM** | Live Chrome mobile (`390×844`) DOM audit unavailable (`DevToolsActivePort` missing) | Verify visually in Chrome DevTools prior to launch |
| **MEDIUM** | Git repository not yet initialized | Run `git init`, commit, push, enable `.github/workflows/ci.yml` |
| **LOW** | `recharts@2.15.4` deprecation warning & Starlette `TestClient`/`httpx` warning | Upgrade dependencies during maintenance cycle |
| **FIXED (Stage 11)** | Missing `/contact`, `/intelligence/anomalies`, dedicated `404` page, and `/ipo/:slug` redirect dropped `:slug` | Fixed in `AppRouter.tsx`, `IntelligencePages.tsx`, `NotFoundPage.tsx` |
