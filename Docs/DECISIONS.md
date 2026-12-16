# Architecture & Technical Decisions Log

This document records technical decisions made during implementation across phases, preserving the order of authority in `Docs/Master Guide (Phase 0 to Phase 6).pdf`.

---

## Phase 0 — Setup

1. **Repository Layout (Monorepo without hidden magic):**
   - Root folders: `frontend/`, `backend/`, `database/migrations/`, `database/seeds/`, `Docs/`.
   - Root `package.json` provides single-command orchestration (`npm run dev`, `npm run test`, `npm run lint`, `npm run build`, `npm run migrate:up`, `npm run migrate:down`).

2. **Package Manager & Runtime:**
   - **Node.js v20.20.2** and **npm v10.8.2** (pre-installed in the workspace environment; `pnpm` and `yarn` are not installed).
   - Dependencies are pinned to exact versions (`save-exact`) in `package.json` and locked via `package-lock.json`.

3. **PostgreSQL Image & Migration Tool:**
   - Docker Compose uses `pgvector/pgvector:pg16` so `pgvector` is ready for Phase 5 without enabling the extension or creating vector tables in Phase 0.
   - Migrations use `node-pg-migrate` with `pg` (SQL/JS migrations in `database/migrations/`), enabling explicit `up`/`down` migrations, PostgreSQL check constraints, `pgvector` columns in Phase 5, and direct parameterized SQL queries without ORM abstraction overhead. *(To be confirmed in Phase 0 consolidated review.)*

4. **Redis & Queue Library:**
   - Docker Compose uses `redis:7.4-alpine`.
   - Backend uses `bullmq` (`ioredis` underneath) for queue connectivity checks in Phase 0 and scheduled background jobs from Phase 1.

5. **Testing Frameworks:**
   - Backend: `jest` + `supertest`.
   - Frontend: `vitest` + `@testing-library/react`.
   - End-to-end (Phase 1+): `playwright` (recommended default; to be confirmed in Phase 0 review).

6. **UI Design Tokens:**
   - All colours are declared exclusively as CSS custom properties (`:root` in `frontend/src/app/globals.css`) and mapped in `frontend/tailwind.config.ts`. No component uses hard-coded hex colours. Dark mode is intentionally omitted until Phase 4.

---

## Phase 1 — Foundation

1. **Nested `dist/` & OneDrive Build Lock:**
   - Configured `backend/tsconfig.build.json` (`rootDir: "src"`, `incremental: false`) and `backend/nest-cli.json` (`deleteOutDir: false`) so `nest build` reliably emits `backend/dist/main.js` without hitting OneDrive directory-lock `EPERM` errors.
2. **Tunable Configuration (`backend/src/config/platform.config.ts`):**
   - Centralized rate limits (login, 1-hour manual sync cooldown), IST timezone (`Asia/Kolkata`), cron schedules, LeetCode point weights (`1/3/5`), Most Improved limits (`minPoints: 20`, `minActiveDays: 5`), and streak freeze defaults (`initial: 2, max: 2, monthlyRefill: 1`).
3. **Graceful Degradation for Rate Limiting & Leaderboards:**
   - `RateLimiterService` uses Redis when ready and falls back to an in-memory TTL store when Redis is unavailable so security rate limits and tests function cleanly without crashing.
   - `LeaderboardsService` updates Redis sorted sets when Redis is ready and computes from PostgreSQL seamlessly if Redis is temporarily offline.
4. **Blocker Recorded:**
   - Live container startup (`docker-compose up`) and executing `0002_phase1_foundation.js` + `seed.js` against live PostgreSQL/Redis remain pending Docker Desktop daemon startup on the host. All unit, e2e permission-matrix, lint, and build checks pass.
