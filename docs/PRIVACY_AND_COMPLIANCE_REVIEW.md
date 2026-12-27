# IPOVISTA — Privacy & Compliance Review (Stage 12)

Status: **UNRESOLVED — Requires Qualified Indian Legal Counsel Sign-Off**

| Area | Technical Control Implemented | Legal / Regulatory Blocker |
|---|---|---|
| Non-advisory positioning | Clear disclaimers, no buy/sell verdicts, no guaranteed returns | Obtain Indian securities-law opinion before monetizing research reports or scoring |
| Grey Market Premium (GMP) | Disabled by default (`GMP_MODULE_ENABLED=false`), labeled unofficial | Confirm permissibility & source redistribution rights before enabling |
| DPDP Act / Privacy | Data minimization (no PAN/UPI/OTP/bank creds), analytics opt-out consent | Finalize Privacy Policy, retention/deletion SLAs, grievance officer contact |
| Payments & Tax | Webhook HMAC verification, idempotency, no raw card storage | Complete merchant KYC, GST invoicing, refund/cancellation terms |
| Referrals | Attribution-only codes, zero cash rewards | Legal review required before adding any financial/monetary incentives |
| Registrar Allotment | Direct official registrar links, `apiSupported: false` | Never bypass CAPTCHA or automate unauthorized scraping |
