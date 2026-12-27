# IPOVISTA Legal, Privacy & Product Trust Checklist

> **Notice:** This document tracks required legal and trust disclosures prior to public launch. It does **not** constitute legal certification; obtain qualified legal counsel review before launching commercial or GMP features in India.

## Mandatory Public-Facing Disclosures (Pre-Launch Blockers)
- [ ] Privacy Policy (DPDP Act 2023 alignment, retention, user deletion & export rights)
- [ ] Terms of Service (clarifying IPOVISTA is an **information & research platform**, not a SEBI-registered investment adviser, broker, or exchange)
- [ ] Data-Source Methodology page (official filings vs third-party vs user-entered vs AI-interpreted)
- [ ] GMP Disclaimer (unofficial, unregulated, not indicative of listing price, `GMP_MODULE_ENABLED=false` until legal review completes)
- [ ] AI Research Disclaimer (grounded retrieval vs LLM interpretation, no buy/sell advice)
- [ ] Hypothetical Listing Scenario Disclaimer (user-assumed arithmetic only, not forecasts)
- [ ] Support & Grievance Contact page

## Built-In Technical Trust Controls (`PASS`)
- Zero collection/storage of UPI PIN, OTP, bank passwords, or broker credentials.
- SHA-256 hashing of Android/Web push device tokens before storage.
- Automatic secret redaction in immutable admin audit logs.
- Strict separation of `OFFICIAL`, `ESTIMATED`, `UNOFFICIAL_OBSERVATION`, and `USER_ENTERED` tags.
- `DEV_FIXTURES_ENABLED` strictly forced to `false` when `NODE_ENV=production`.
