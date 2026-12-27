# IPOVISTA — Storage Decisions (Stage 13)

| Entity / Data | Authoritative Owner | Retention Policy | Notes |
|---|---|---|---|
| IPO Master, GMP, Subscription, Users, Orgs, Workspaces, Audit Logs, Billing | MongoDB (replica set) | Active + 7-year audit/billing archive | Single source of truth; PostgreSQL **not** added yet (unjustified for current workload) |
| RHP / DRHP / Research PDFs | S3-compatible Object Storage (prod) | Per filing/workspace retention | Local `.ipovista_uploads/` dev only |
| Hot Read Cache, Rate Limits, Job Queues | Redis (optional in dev; recommended in prod) | TTL-based ephemeral | Never authoritative for financial records |
| Document Chunk Embeddings | MongoDB Atlas Vector Search (when deployed) | Tied to parent document version | Falls back to local lexical retrieval in dev |

No extra database engine is introduced until measured latency or relational integrity requirements demand it.
