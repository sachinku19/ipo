# IPOVISTA — Enterprise Architecture Assessment (Stage 13)

Status: **Foundation / Long-Term Scaling Blueprint** (incremental — no premature microservices introduced).

## 1. Current Architecture
- **Web:** React 19 + TypeScript + Vite SPA (route-level code splitting, Nginx static serving).
- **API:** Node.js + Express + TypeScript (RBAC, rate limits, Helmet, NoSQL sanitizer, Socket.IO).
- **Analytics & AI:** Python 3.13 + FastAPI (deterministic Decimal financial engines, anomaly detection, explainable scoring, anti-leakage backtesting, PDF extraction/RAG).
- **Data:** MongoDB (primary target; Stage 5–13 dev modules currently use in-memory stores pending persistence migration).

## 2. Expected Bottlenecks & Scaling Path
| Bottleneck | Trigger Threshold | Pragmatic Mitigation |
|---|---|---|
| Single Node API memory & in-memory stores | Multi-instance deploy or restarts | Migrate Stages 5–13 stores to MongoDB + Redis session/cache |
| Local PDF disk storage (`.ipovista_uploads/`) | >1 replica or >10 GB PDFs | Move to S3-compatible object storage + async queue workers |
| Python FastAPI synchronous PDF parsing | Concurrent large RHP uploads | Dedicated worker pool with BullMQ/Redis + timeout & size caps |
| Full-text / semantic search across RHP corpus | >1,000 indexed prospectuses | Enable MongoDB Atlas Vector Search or dedicated search index |

## 3. Rollback Strategy
Every release runs stateless containers behind Nginx/load balancer with immutable version tags and backward-compatible MongoDB schema migrations. No technology is adopted without measurable workload justification.
