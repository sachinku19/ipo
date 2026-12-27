# IPOVISTA — Release Candidate Report (Stage 11)

Release candidate evaluated: 2026-12-27  
**Overall Release Decision: `READY WITH LIMITATIONS` (for controlled staging/MVP demo)**  
**Public Production Launch Decision: `BLOCKED` (until CRITICAL auth, DB persistence, and legal blockers below are closed)**

---

## 1. Product Status
- **Implemented:** All web application modules across Stages 1–11 (Public Homepage, IPO Explorer, IPO Details, Financial Analytics, GMP with legal guard, Subscription, Listing Calculator, AI Research/RAG, Investor Workspace, Allotment Centre, Admin Control Centre, Learn Centre, Methodology, Feedback/Contact, Onboarding, Advanced Intelligence Centre, Anomalies, Sectors, Historical Backtesting, Comparison, Report Generator, 404 Page).
- **Not Implemented / Deferred:** Capacitor/Android native project & APK build, live exchange/historical data provider connectors, live LLM provider key, email/push dispatch provider.

## 2. Technical Status (Verified Execution)
- **Monorepo Build (`pnpm build`):** `PASS` — packages, `@ipovista/api`, `@ipovista/web` (`2547` modules transformed, Vite production build succeeded).
- **Node API & E2E Tests (`pnpm test:api`):** `PASS` — **56/56** passed (`12` suites, `2095.39ms`), including Stage 11 E2E Journeys A–E.
- **Frontend Unit & SEO Tests:** `PASS` — **10/10** passed (`3` suites, `394.43ms`).
- **Python Analytics & AI (`pytest`):** `PASS` — **24/24** passed (`1.15s`, 1 Starlette `TestClient` deprecation warning).
- **Total Automated Tests Passed:** **90/90** (`0` failed, `0` skipped).
- **Cross-Service Integration:** `PASS` — Express API (`:4000`) ↔ Python FastAPI (`:8000`) verified live (`python_engine=ONLINE`).
- **Database Validation:** `NEEDS CONFIGURATION` — local MongoDB stopped; Stages 5–10 use in-memory dev stores.
- **Android Debug APK Build:** `BLOCKED / NOT TESTED` — Capacitor is not initialized in the workspace.
- **Chrome Mobile (`390×844`) Visual QA:** `NOT TESTED` — automated browser tool could not connect (`DevToolsActivePort` missing).

## 3. Security Status
- **Input sanitization (NoSQL `$*` & `__proto__`):** `PASS` (automated test verified)
- **Security headers (Helmet), rate limiting, wildcard CORS guard:** `PASS`
- **RBAC least-privilege & audit log secret redaction:** `PASS`
- **User data isolation (IDOR checks on watchlist, applications, feedback, personalized insights):** `PASS`
- **Secret hygiene (`.env` absent, `.env.example` clean):** `PASS`
- **Production JWT + DB-backed session revocation:** `BLOCKED` (currently dev header identity directory)

## 4. Data Status
- **Official Exchange Feeds:** Not connected (`status: NO_DATA_SOURCE_CONNECTED`).
- **Development Fixture:** Anjali Labtech fixture explicitly labeled, disabled in production, excluded from official counts and `sitemap.xml`.
- **GMP:** Disabled by default (`GMP_MODULE_ENABLED=false`) pending legal review.
- **Historical Listing Dataset:** Not connected (backtester reports `INSUFFICIENT_DATA`, `leakageCheckPassed=true`).

## 5. Required Actions Before Public Production Launch
1. Wire production **JWT + DB-backed sessions & refresh-token rotation**.
2. Migrate **Stage 5–10 in-memory stores to MongoDB** with documented indexes and complete a live backup/restore drill.
3. Onboard **authorized live data providers**, historical listing dataset, and optional LLM/storage/notification providers.
4. Initialize **Git**, run `.github/workflows/ci.yml`, test `docker-compose.prod.yml` in staging, and run **Chrome mobile (`390×844`) & Lighthouse QA**.
5. Complete **legal/compliance review** and publish Privacy Policy & Terms of Service pages.
6. If targeting Android, initialize **Capacitor**, configure production API URL, and build/sign the APK.
