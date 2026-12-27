# IPOVISTA — Enterprise Security & SLO Targets (Stage 13)

## Controls Implemented
- **Organization Isolation:** Every workspace, comment, activity log, and API key check enforces membership/ownership server-side (`403` cross-org).
- **Platform vs Org Admin Separation:** Organization owners never receive `/api/v1/enterprise/admin/*` platform access automatically.
- **API Key Hashing:** Raw `ipov_ent_*` secrets are shown once at creation; only SHA-256 hashes (`keyHash`) are stored. Supports scopes, quotas, and immediate revocation.
- **Secret Hygiene & Redaction:** Audit logs redact sensitive keys; `.env` excluded from repo.

## Initial Engineering SLO Targets *(Not Public Uptime Guarantees)*
No uptime SLA is advertised prior to collecting production measurements. Initial internal targets once deployed:
- Readiness probe success rate (non-maintenance): target ≥99.5%
- Cached ordinary read API p95 latency: target <200ms (measured locally in Stage 8: 50 concurrent reqs, p95 `104.27ms` on in-memory store)
- Zero cross-tenant authorization failures
