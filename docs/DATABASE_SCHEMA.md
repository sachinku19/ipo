# IPOVISTA Database Schema & Indexing Plan

Database: **MongoDB** via **Mongoose**.

## Stage 1 Collection: `ipos`
Defined in `apps/api/src/modules/ipo/ipo.model.ts`.

- Unique index: `{ slug: 1 }`
- Single-field indexes: `{ companyName: 1 }`, `{ symbol: 1 }`, `{ category: 1 }`, `{ status: 1 }`, `{ openDate: 1 }`
- Compound query index: `{ status: 1, category: 1, openDate: -1 }`
- Monetary convention: issue sizes in `INR_CRORE`; per-share prices in `INR`.
- Missing values stored as `null` (never `0`).

## Planned Collections (Stages 2–3)
| Collection | Purpose | Planned Index |
| --- | --- | --- |
| `subscription_snapshots` | Time-series QIB/NII/Retail/Employee demand | `{ ipoId: 1, recordedAt: -1 }` |
| `gmp_observations` | Isolated unofficial GMP records | `{ ipoId: 1, observedAt: -1 }` |
| `financial_metrics` | Audited annual financial statements | `{ ipoId: 1, financialYear: -1 }` (unique) |
| `users` | Account auth & notification preferences | `{ email: 1 }` (unique) |
| `watchlists` | User-saved IPO references | `{ userId: 1, ipoId: 1 }` (unique) |
| `applications` | Voluntary bid log (no PAN / no bank creds) | `{ userId: 1, appliedDate: -1 }` |
| `notifications` | User & system alert history | `{ userId: 1, isRead: 1, createdAt: -1 }` |
