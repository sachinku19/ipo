# IPOVISTA — Launch Checklist (Stage 12)

## Engineering & Security
- [ ] Replace dev identity headers (`x-user-id`, `x-admin-id`) with production JWT + DB-backed session revocation.
- [ ] Migrate Stage 5–12 in-memory stores to MongoDB with documented indexes & run backup/restore drill.
- [ ] Initialize Git repository, run `.github/workflows/ci.yml`, test `docker-compose.prod.yml` in staging.
- [ ] Run Chrome mobile (`390×844`), accessibility, and Core Web Vitals checks.
- [ ] Initialize Capacitor & build/sign Android APK (if launching Android simultaneously).

## Providers & Billing
- [ ] Connect authorized official IPO/subscription/historical listing data feeds.
- [ ] Configure & sandbox-verify payment gateway (`PAYMENT_GATEWAY_KEY`, `PAYMENT_WEBHOOK_SECRET`).
- [ ] Configure email & push notification providers (plus LLM provider if enabling live AI).
- [ ] Configure durable object storage + malware scanning for PDF uploads.

## Business & Legal
- [ ] Complete qualified Indian legal & compliance review ([PRIVACY_AND_COMPLIANCE_REVIEW.md](./PRIVACY_AND_COMPLIANCE_REVIEW.md)).
- [ ] Finalize pricing, GST invoicing, Privacy Policy, and Terms of Service.
- [ ] Validate customer support escalation & IPO data correction SLA.
