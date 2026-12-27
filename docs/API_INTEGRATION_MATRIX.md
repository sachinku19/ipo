# IPOVISTA — API Integration Matrix (Stage 11)

Base URL: `/api/v1` (proxied from Vite in dev and Nginx in prod). All Python FastAPI calls are internal-only behind the Node Express API.

| Feature | Method & Endpoint | Auth | Backend Implementation | Data Store | Status |
|---|---|---|---|---|---|
| Health / Readiness | `GET /health`, `GET /ready` | Public | `apps/api/src/app.ts` | Process / DB status | Integrated |
| Market Overview | `GET /market/overview` | Public | `market.routes.ts` | MongoDB / Dev fixture | Integrated |
| IPO List & Detail | `GET /ipo`, `GET /ipo/:slug` | Public | `ipo.routes.ts` | MongoDB / Dev fixture | Integrated |
| IPO Research Sections | `GET /ipo/:slug/{company-profile,issue-structure,financials,valuation,peers,shareholding,objectives,risks,documents}` | Public | `ipo.routes.ts` + Python | MongoDB / Fixture | Integrated |
| GMP Intelligence | `GET /gmp`, `GET /gmp/:slug` | Public | `gmp.routes.ts` | MongoDB (`GMP_MODULE_ENABLED=false`) | Integrated |
| Subscription | `GET /subscription` | Public | `subscription.routes.ts` | MongoDB / Dev fixture | Integrated |
| Listing Calculator | `POST /listing-scenarios/calculate` | Public | `listing-scenarios.routes.ts` | Stateless math | Integrated |
| AI Documents & RAG | `/documents/*`, `/ai-research/*`, `/research-reports/*` | User + rate limit | `documents/`, `ai-research/`, `reports/` | In-memory dev + `.ipovista_uploads/` | Integrated (`AI_PROVIDER=none`) |
| Watchlist | `GET/POST/DELETE /watchlist` | User (`x-user-id`) | `watchlist.routes.ts` | In-memory dev | Integrated |
| Applications | `GET/POST/PATCH /applications` | User (`x-user-id`) | `application.routes.ts` | In-memory dev | Integrated |
| Allotment / Registrars | `GET /allotment`, `GET /registrars` | User / Public | `allotment.routes.ts` | In-memory dev (`apiSupported: false`) | Integrated |
| Portfolio | `GET/POST/PATCH /portfolio` | User (`x-user-id`) | `portfolio.routes.ts` | In-memory dev | Integrated |
| Notifications | `GET/PATCH /notifications` | User (`x-user-id`) | `notification.routes.ts` | In-memory dev | Integrated |
| Content & Methodology | `GET /content/articles`, `GET /content/articles/:slug`, `GET /methodology` | Public | `content.routes.ts` | In-memory editorial seed | Integrated |
| Onboarding | `GET/PATCH /users/onboarding` | User (`x-user-id`) | `onboarding.routes.ts` | In-memory dev | Integrated |
| Feedback | `POST /feedback`, `GET /feedback/:id` | Public / Owner only | `feedback.routes.ts` | In-memory dev | Integrated |
| Product Analytics | `POST /analytics/events` | Public (opt-out respected) | `analytics.routes.ts` | In-memory dev | Integrated |
| SEO Root | `GET /robots.txt`, `GET /sitemap.xml` | Public | `seo.routes.ts` | Live IPO & published articles | Integrated |
| Intelligence Centre | `GET /intelligence/{overview,insights,anomalies,sectors,historical-performance,personalized,ipo/:id}`, `POST /intelligence/{compare,reports}`, `PATCH /intelligence/personalized/:id` | Public / User | `intelligence.routes.ts` + Python `:8000` | In-memory + live Python | Integrated |
| Admin Ops & Growth | `/admin/{overview,ipos,data-reviews,integrations,jobs,users,audit-logs,system-health,content,feedback,growth}` | Admin RBAC (`x-admin-id` dir) | `admin.routes.ts`, `content.routes.ts`, `feedback.routes.ts`, `analytics.routes.ts` | In-memory dev | Integrated |
