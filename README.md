# IPOVISTA — See Beyond the IPO.

**IPOVISTA** is an Indian IPO intelligence and financial research platform designed to transform complex IPO disclosures into clear, structured, actionable research for retail investors.

> **Stage 1 Status:** Engineering foundation, brand identity, reusable design system, shared data contracts, Express API foundation, and Python FastAPI analytics engine. No fake IPO records or synthetic live data are included.

## Technology Stack

- **Monorepo:** `pnpm` workspaces
- **Frontend (`apps/web`):** React 19, TypeScript, Vite, React Router, CSS Modules, Framer Motion, Lucide React, TanStack Query, Recharts
- **Backend (`apps/api`):** Node.js, Express, TypeScript, MongoDB, Mongoose, Zod, Socket.IO
- **Analytics (`services/analytics`):** Python, FastAPI, Pandas, NumPy, Pydantic
- **Shared Packages (`packages/*`):** `@ipovista/shared-types`, `@ipovista/validation`, `@ipovista/config`
- **Mobile Readiness:** Environment-driven API URLs, safe-area-aware responsive navigation, PWA `manifest.webmanifest`, Capacitor-compatible layout (native packaging deferred until web build is stabilized)

## Repository Layout

```
├── apps/
│   ├── web/              # React 19 frontend & original SVG brand assets
│   └── api/              # Express + TypeScript + Mongoose + Socket.IO backend
├── services/
│   └── analytics/        # Standalone Python FastAPI calculation engine
├── packages/
│   ├── shared-types/     # Nullable-first TypeScript domain contracts
│   ├── validation/       # Shared Zod schemas
│   └── config/           # Brand identity, route paths, socket events, compliance copy
├── docs/                 # Architecture, brand, API, database, and dev guides
├── .env.example
├── docker-compose.yml
├── pnpm-workspace.yaml
└── package.json
```

## Installation & Setup

### Prerequisites
- Node.js >= 20
- pnpm >= 9
- Python >= 3.11 (for `services/analytics`)
- MongoDB (optional for Stage 1 health checks; required once ingestion starts)

### 1. Install JS/TS workspace dependencies
```bash
pnpm install
```

### 2. Configure environment variables
```bash
cp .env.example .env
```

### 3. Build shared packages & apps
```bash
pnpm build
```

### 4. Run the Frontend
```bash
pnpm dev:web
# http://localhost:5173
```

### 5. Run the Backend API
```bash
pnpm dev:api
# http://localhost:4000/api/v1/health
```

### 6. Run the Python Analytics Service
```bash
cd services/analytics
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
# http://127.0.0.1:8000/health
```

### 7. Run Python unit tests
```bash
cd services/analytics
pytest
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Brand Guidelines](docs/BRAND_GUIDELINES.md)
- [API Contracts](docs/API_CONTRACTS.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Development Guide](docs/DEVELOPMENT.md)
