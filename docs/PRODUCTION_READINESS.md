# IPOVISTA Stage 8 — Production Readiness & Deployment Guide

## Architecture Diagram

```mermaid
flowchart LR
  User["Web / Capacitor Android"] --> Nginx["Nginx (HTTPS / Security Headers / SPA)"]
  Nginx --> API["Node.js Express API (:4000)"]
  Nginx --> WS["Socket.IO (Validated Rooms)"]
  API --> Mongo["MongoDB 8.0 (Primary Store)"]
  API --> Py["Python FastAPI Analytics & RAG (:8000)"]
  API --> Storage["Private PDF Storage Volume / Object Store"]
  API -. optional .-> LLM["LLM Provider (Gemini / OpenAI)"]
  API -. optional .-> Push["FCM / Web Push / Email"]
```

## Single Points of Failure & Mitigations
- **MongoDB instance:** Use managed replica set (e.g., Atlas M10+) with automated daily backups and PITR in production.
- **Node API process:** Stateless HTTP container (run ≥2 replicas behind load balancer once Redis Socket.IO adapter is enabled).
- **Python Analytics service:** Independent container with strict request timeouts (`1.2s–15s`) and graceful deterministic fallback for core math.
- **Local PDF disk volume:** Replace `./.ipovista_uploads` with encrypted S3-compatible object storage before scaling horizontally.

## Environment Matrix
| Environment | `NODE_ENV` | `DEV_FIXTURES_ENABLED` | `GMP_MODULE_ENABLED` | `CORS_ORIGIN` |
| --- | --- | --- | --- | --- |
| Development | `development` | `true` | `false` | `http://localhost:5173` |
| Test | `test` | `true` | `false` | `http://localhost:5173` |
| Staging | `production` | `false` (enforced) | `false` | `https://staging.ipovista.example` |
| Production | `production` | `false` (enforced) | `false` (until legal review) | `https://ipovista.example` |

Wildcard `*` in `CORS_ORIGIN` aborts startup when `NODE_ENV=production`.

## Production Deployment Steps
1. Populate secrets in your host secret manager (never commit `.env`).
2. `docker compose -f docker-compose.prod.yml up -d --build`
3. Verify `GET /api/v1/health` and `GET /api/v1/ready` return HTTP `200`.
4. Confirm `NODE_ENV=production` disables dev fixtures (`devFixturesEnabled: false`).

## Android (Capacitor) Readiness Status
- Relative/env-configurable `VITE_API_BASE_URL` — `PASS`
- `viewport-fit=cover`, safe-area bottom nav, `manifest.webmanifest`, `app-icon.svg` — `PASS`
- Native Capacitor project initialization, Android signing keystore, and Play Store privacy forms — `NEEDS CONFIGURATION` (intentionally deferred until staging web URL is live).
