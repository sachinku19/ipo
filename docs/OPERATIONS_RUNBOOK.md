# IPOVISTA — Operations Runbook (Stage 12)

## Environments
- **Development:** Local Vite (`:5173`), Express API (`:4000`), Python FastAPI (`:8000`). `DEV_FIXTURES_ENABLED=true`, `GMP_MODULE_ENABLED=false`, `AI_PROVIDER=none`.
- **Staging:** `docker-compose.prod.yml` with sandbox payment/email/LLM credentials and MongoDB Atlas or self-hosted replica set.
- **Production:** `NODE_ENV=production`, `DEV_FIXTURES_ENABLED=false`, explicit `CORS_ORIGIN` (no `*` wildcard — startup aborts otherwise), verified secrets in secret manager.

## Operational Controls
- **Billing Webhooks:** Verify HMAC-SHA256 signature (`x-webhook-signature`), check idempotency key (`provider:eventId`), never trust frontend payment success.
- **Plan Overrides:** Use `/admin/billing` (`settings.manage` permission) — all changes write append-only audit logs.
- **Support & Data Corrections:** Triage `/admin/support` and `/admin/feedback`; update verified values only via `/admin/data-quality` review workflow.
- **AI Cost Control:** Enforce per-tier daily/monthly quotas via `GET /api/v1/usage`; never expose LLM keys to the browser.
