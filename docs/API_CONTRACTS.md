# IPOVISTA API Contracts (`v1`)

Base path: `/api/v1`

## Response Envelope

### Success
```json
{
  "success": true,
  "data": {},
  "meta": {
    "timestamp": "2026-12-27T15:30:00.000Z",
    "requestId": "uuid",
    "dataStatus": "AVAILABLE | UNAVAILABLE | RESTRICTED",
    "notice": "Optional compliance or availability note"
  }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "BAD_REQUEST | NOT_FOUND | SERVICE_UNAVAILABLE | RATE_LIMITED | INTERNAL_ERROR",
    "message": "Human-readable error description"
  },
  "meta": {
    "timestamp": "2026-12-27T15:30:00.000Z",
    "requestId": "uuid"
  }
}
```

## Stage 1 Endpoints

### Express Core API (`apps/api`)
| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Service status, uptime, DB connectivity, GMP gate flag |
| `GET` | `/api/v1/ipo` | Paginated IPO listing (`category`, `status`, `search`, `page`, `limit`) |
| `GET` | `/api/v1/ipo/:slug` | Single IPO record by slug (`503` when DB offline, `404` when missing) |
| `GET` | `/api/v1/market/overview` | Stage-honest counts, data availability, and analytics reachability |
| `GET` | `/api/v1/ipo/:id/subscription` | Subscription snapshots (`UNAVAILABLE` in Stage 1) |
| `GET` | `/api/v1/ipo/:id/gmp` | Compliance-gated GMP observation (`RESTRICTED` when disabled) |

### Python Analytics Service (`services/analytics`)
| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Service liveness check |
| `POST` | `/api/v1/metrics/calculate` | Deterministic growth %, EBITDA/PAT margins, and P/E ratio |
