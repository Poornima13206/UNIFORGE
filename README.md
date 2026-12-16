# College Competition Platform

A single-college competition and achievement tracking platform with three portals (**Student**, **Faculty**, **Admin**), built strictly in phases according to:
- [Docs/College Competition Platform PRD.pdf](Docs/College%20Competition%20Platform%20PRD.pdf)
- [Docs/PROJECT_CLARIFICATIONS.md.pdf](Docs/PROJECT_CLARIFICATIONS.md.pdf)
- [Docs/Master Guide (Phase 0 to Phase 6).pdf](Docs/Master%20Guide%20(Phase%200%20to%20Phase%206).pdf)
- [Docs/REQUIREMENTS_CHECKLIST.md](Docs/REQUIREMENTS_CHECKLIST.md)
- [AGENTS.md](AGENTS.md)

---

## Repository Structure

```text
.
├── AGENTS.md                 # Persistent rules & architectural constraints
├── README.md                 # Setup, startup, and troubleshooting guide
├── docker-compose.yml        # Local PostgreSQL (pgvector-capable) & Redis
├── .env.example              # Required environment variables template
├── backend/                  # NestJS modular monolith (/api/v1)
├── frontend/                 # Next.js + Tailwind CSS web application
├── database/
│   ├── migrations/           # Versioned PostgreSQL migrations
│   └── seeds/                # Development seed scripts (Phase 1+)
└── Docs/                     # PRD, clarifications, master guide, checklist, decisions
```

---

## Prerequisites

- **Node.js**: `v20.x` (tested on `v20.20.2`)
- **npm**: `v10.x` (tested on `v10.8.2`)
- **Docker Desktop** (with Docker Engine running and `docker compose` / `docker-compose` available)

---

## Quick Start (One-Command Setup & Run)

1. **Copy environment variables:**
   ```powershell
   Copy-Item .env.example .env
   ```
   Ensure all required variables in `.env` are populated (never commit `.env`).

2. **Install dependencies:**
   ```powershell
   npm run install:all
   ```

3. **Start infrastructure, run baseline migration, and launch backend + frontend:**
   ```powershell
   npm run dev
   ```
   This starts PostgreSQL and Redis via Docker Compose, applies migrations, and launches:
   - **Frontend:** `http://localhost:3000`
   - **Backend API:** `http://localhost:4000/api/v1`
   - **Health Check:** `http://localhost:4000/api/v1/health`

---

## Useful Commands

| Command | Description |
| --- | --- |
| `npm run infra:up` | Start PostgreSQL & Redis containers |
| `npm run infra:down` | Stop PostgreSQL & Redis containers |
| `npm run migrate:up` | Apply pending database migrations |
| `npm run migrate:down` | Roll back the most recent migration |
| `npm run dev:backend` | Run NestJS backend in watch mode |
| `npm run dev:frontend` | Run Next.js frontend in dev mode |
| `npm run lint` | Run ESLint across backend and frontend |
| `npm run build` | Build backend and frontend for production |
| `npm run test` | Run unit and integration tests across backend and frontend |

---

## Troubleshooting & Edge Cases

- **Occupied Ports (`3000`, `4000`, `5432`, `6379`):**
  - Check what is listening on a port in PowerShell: `Get-NetTCPConnection -LocalPort 4000`.
  - Either stop the conflicting process or update `APP_PORT`, `POSTGRES_PORT`, `REDIS_PORT`, and `NEXT_PUBLIC_API_BASE_URL` in `.env`.
- **Missing Docker or Docker Daemon Not Running:**
  - If `docker-compose` fails with `pipe/docker_engine: The system cannot find the file specified`, start **Docker Desktop** and wait until the engine reports Running before executing `npm run infra:up` or `npm run dev`.
- **Wrong Node.js Version:**
  - Verify `node -v` outputs `v20.x`. Using Node < 20 may fail Next.js/NestJS engine requirements or ESM tooling.
- **Missing Required Environment Variable:**
  - Backend configuration validation fails fast on startup with an explicit list of missing/invalid variables. Copy `.env.example` to `.env` and fill in any missing fields.
- **Redis Stopped After Startup:**
  - `GET /api/v1/health` reports `status: "degraded"` with `redis: "down"` instead of crashing the backend.
