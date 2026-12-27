# IPOVISTA Backup & Disaster Recovery Runbook

## Recovery Objectives (Initial Controlled Launch)
- **RPO (Recovery Point Objective):** `24 hours` (daily automated encrypted snapshot; upgrade to continuous oplog/PITR on MongoDB Atlas M10+ before high-traffic launches).
- **RTO (Recovery Time Objective):** `2 hours` (container redeploy + restore from encrypted backup).

## Backup Schedule & Retention
| Asset | Frequency | Retention | Encryption |
| --- | --- | --- | --- |
| MongoDB (`ipovista`) | Daily (`mongodump --gzip`) | 30 daily, 12 monthly | AES-256 / cloud KMS |
| Uploaded PDFs (`upload_data` volume / object storage) | Daily incremental sync | 30 days (with user-deletion propagation) | Bucket/volume encryption |
| Config / env templates | Git-tracked (`.env.example` only; secrets in secret manager) | Indefinite | Secret manager |

## Restore Procedure
```bash
# 1. Stop writes to API container
docker compose -f docker-compose.prod.yml stop api

# 2. Restore MongoDB into isolated staging/recovery DB first
mongorestore --gzip --archive=ipovista-backup-YYYYMMDD.gz --nsFrom="ipovista.*" --nsTo="ipovista_restore.*"

# 3. Verify collection counts and indexes before swapping
# 4. Restart API and verify GET /api/v1/ready returns 200 OK
docker compose -f docker-compose.prod.yml start api
curl -sf http://localhost/api/v1/ready
```

## Rollback Procedure
1. Pin previous Docker image tag in `docker-compose.prod.yml`.
2. Run `docker compose -f docker-compose.prod.yml up -d --no-deps api web`.
3. Backward-compatible migrations ensure schema changes never drop existing production data.

> **Status:** Runbook documented (`PASS`). Actual live restore drill on production MongoDB is **`NOT TESTED`** until staging/production database is provisioned.
