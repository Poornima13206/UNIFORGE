# College Competition Platform — Technical Overview & PPT Preparation Guide

This document summarizes everything built in the **College Competition Platform**, the exact tech stack, system architecture, database design, implemented modules, how each feature works end-to-end, and slide-ready talking points for creating a PowerPoint presentation (PPT).

---

## 1. Project Overview & Goals (Slide 1–2)

**What it is:**  
A single-college web platform that tracks student coding consistency, problem-solving roadmaps, verified achievements, weekly contests, core-subject quizzes, AI-assisted mock interviews, and placement readiness across three role-based portals (**Student**, **Faculty / Proctor / HOD**, and **Admin**).

**Core Problems Solved:**
1. Coding progress on LeetCode and GitHub is scattered and hard for proctors/placement teams to track consistently.
2. Collecting and verifying student certificates for **Achievers Meet**, **Best Outgoing Student**, and **NBA/NAAC accreditation** takes weeks manually.
3. Students lack unified visibility into DSA roadmaps, core-subject readiness, streaks, and placement preparedness.

**Strict Scope Boundaries (PRD Non-Goals — Intentionally Excluded):**
- No inter-section/branch team battles (`NG-001`)
- No senior-to-junior mentoring (`NG-002`)
- No doubt or discussion forum (`NG-003`)
- **No AI verification of certificates** — only faculty reviewers/admins verify (`NG-004`)
- No event registration or QR attendance (`NG-005`)
- Web application only — no mobile app (`NG-006`)

---

## 2. Complete Tech Stack (Slide 3)

| Layer | Technology / Library | Exact Version / Details | Why It Is Used |
| :--- | :--- | :--- | :--- |
| **Runtime** | Node.js | `>=20.0.0 <21.0.0` (verified on `v20.20.2`) | Single JS/TS runtime across backend and frontend |
| **Frontend Framework** | Next.js (App Router, Turbopack in dev) | `15.1.3` with React `19.0.0` & TypeScript `5.7.2` | Role-based web routes (`24` App Router pages), SSR/client shell |
| **Styling & Design System** | Tailwind CSS + CSS Variables | `tailwindcss 3.4.17`, PostCSS `8.4.49`, `Inter` & `JetBrains Mono` | Minimal light theme + `[data-theme='dark']` dark mode using CSS variables |
| **Charts & Forms** | Recharts & React Hook Form | `recharts 3.11.3`, `react-hook-form 7.93.0` | Activity charts, cohort analytics, validated login/upload/admin forms |
| **Backend Framework** | NestJS (Modular Monolith) | `@nestjs/core` & `@nestjs/common 10.4.15` | Clean DI architecture, guards, validation pipes, `/api/v1` REST JSON API |
| **Authentication & Security** | `@nestjs/jwt`, `bcryptjs`, `cookie-parser`, `joi` | `@nestjs/jwt 10.2.0`, `bcryptjs 3.0.3`, `joi 17.13.3` | `httpOnly` signed JWT cookie auth, role/permission guards, env & DTO validation |
| **Primary Database & Vector Search** | PostgreSQL + `pgvector` + `pgcrypto` | Docker image `pgvector/pgvector:pg16`, driver `pg 8.13.1` | 38 domain tables + `pgmigrations` (39 total) + `vector(384)` AI RAG embeddings |
| **Schema Migrations** | `node-pg-migrate` | `9.0.1` (`database/migrations/0001`–`0007`) | Repeatable, versioned SQL schema migrations |
| **Cache & Background Queues** | Redis + BullMQ (`ioredis`) | Redis `7.4-alpine`, `bullmq 5.34.3`, `ioredis 5.4.2` | Leaderboard sorted caches, rate-limit windows, scheduled IST cron jobs |
| **Document Exports** | `exceljs` & `pdfkit` | `exceljs 4.4.0`, `pdfkit 0.21.0` | Resumes (PDF), Achievers Meet lists (Excel/PDF), NBA/NAAC reports (Excel/PDF) |
| **Testing & Quality** | Jest, Supertest, Vitest, Testing Library, ESLint, Prettier | `jest 29.7.0`, `vitest 2.1.8`, `@testing-library/react 16.1.0` | Unit tests (13 suites), E2E permission matrix, frontend UI/token tests, CI workflow |
| **Local Containers & Hosting Plan** | Docker Compose; Vercel + Render/Railway; Supabase Storage / Cloudflare R2 | `docker-compose.yml` (`pgvector:pg16`, `redis:7.4-alpine`) | Local parity; free-tier cloud deployment readiness |

---

## 3. High-Level System Architecture (Slide 4)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Next.js 15 Web Application (:3000)                   │
│   /student/* (14 routes)   /faculty/* (3 routes)   /admin/* (2 routes)  │
│   Shared: /, /login, /notifications, /resume/[token]                    │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │ REST JSON + httpOnly Cookie (/api/v1)
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                 NestJS Modular Monolith API Server (:4000)              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐ │
│  │ Auth & RBAC  │  │ Sync Workers │  │ Gamification │  │ Approvals & │ │
│  │ JwtAuthGuard │  │ LeetCode +   │  │ Streaks, XP, │  │ Analytics   │ │
│  │ RolesGuard   │  │ GitHub       │  │ Coins, Ranks │  │ Achievers   │ │
│  └──────────────┘  └──────┬───────┘  └──────────────┘  └─────────────┘ │
│  ┌────────────────────────┴───────────────────────────────────────────┐ │
│  │ AI & Career Layer: Quiz Engine · Weak Topics · RAG (pgvector) · LLM │ │
│  │ Background Scheduler: BullMQ CRONs (IST Sync/Streak/Board/Alerts)   │ │
│  └───────┬──────────────────────────┬────────────────────────┬────────┘ │
└──────────┼──────────────────────────┼────────────────────────┼──────────┘
           ▼                          ▼                        ▼
┌─────────────────────┐    ┌─────────────────────┐   ┌────────────────────┐
│ PostgreSQL +        │    │ Redis 7.4 + BullMQ  │   │ Private File Store │
│ pgvector (39 tables)│    │ Queues & Rate Limit │   │ (Local / R2 / Supa)│
└─────────────────────┘    └─────────────────────┘   └────────────────────┘
```

**Key Architectural Rules Enforced:**
1. **Single Modular Monolith (`backend/src/app.module.ts`):** 27 feature/infrastructure NestJS modules inside one codebase rather than premature microservices.
2. **External Isolation:** Only **Sync Workers** (`SyncModule`) call LeetCode/GitHub and only **AI Service** (`AiModule`) calls LLM/Embeddings APIs.
3. **Closed Access / Zero Self-Signup:** Login uses allowlisted `users` rows (`POST /api/v1/auth/login`) with `bcrypt` hashes; `/auth/signup` does not exist. `AuthService.verifyPasswordCredentials` is isolated so College SSO can be plugged in later.
4. **Strict Token-Derived Identity:** Backend reads `userId`, `role`, `hodFlag`, and `permissions` solely from the verified `httpOnly` JWT cookie — never from client-supplied user IDs.
5. **No Hard Deletes:** Removing a user sets `status = 'blocked'` (soft delete), preserving historical rankings, certificates, and `audit_logs`.

---

## 4. Database Design & Migrations (`database/`) (Slide 5)

Managed cleanly via 7 versioned migrations (`0001` through `0007`), yielding **39 tables in `public`** (`pgmigrations` + 38 domain tables) with `pgcrypto` and `vector` extensions:

| Migration File | Phase | Key Tables Created |
| :--- | :--- | :--- |
| `0001_phase0_baseline.js` | Phase 0 | Empty baseline migration proving runner & rollback |
| `0002_phase1_foundation.js` | Phase 1 | `users`, `departments`, `faculty`, `students`, `external_accounts`, `leetcode_snapshots`, `streaks`, `coin_ledger`, `characters`, `student_characters`, `audit_logs` |
| `0003_phase2_certificates_faculty.js` | Phase 2 | `certificates`, `announcements`, `notifications` |
| `0004_phase3_engagement.js` | Phase 3 | `roadmap_items`, `student_roadmap_progress`, `solved_leetcode_slugs`, `github_stats`, `student_xp`, `xp_events`, `badges`, `student_badges`, `connections`, `blocks`, `reports`, `contests`, `contest_scores`, `achievers_shortlists`, `achievers_finalizations`, `alumni_posts` |
| `0005_phase4_career_analytics.js` | Phase 4 | `resume_share_links` (privacy toggles + tokens), `readiness_scores` |
| `0006_phase5_quiz_ai.js` | Phase 5 | `quiz_questions`, `quiz_attempts`, `student_knowledge_chunks` (`vector(384)`), `interview_sessions`, `interview_turns`, `interview_reports` |
| `0007_phase6_permissions_hardening.js` | Phase 6 | Adds `users.permissions` (`achievers_committee`, `placement_cell`) |

**Repeatable Development Seeds (`database/seeds/`):**
- `seed.js`: 2 departments (`CSE`, `ISE`), 3 students, 3 faculty (1 HOD), 2 admins
- `import-roadmap.js` + `striver_sde_sheet.csv`: 26 Striver SDE Sheet problems with attribution
- `seed-phase3.js`: 10 starter characters (`100`–`1000` coins) + 6 badges
- `seed-phase5-quizzes.js`: 20 starter MCQs across `OS`, `DBMS`, `CN`, `OOP`, and `aptitude`

---

## 5. How Every Major Feature Works (Slides 6–9)

### A. Role-Based Portals & Permissions
- **Student (`/student/*` — 14 routes):** Dashboard, Accounts, Roadmap, Quizzes, AI Interview, Resume, Rewards, Certificates, Contests, Peers + Peer Profile (`/student/peers/[id]`), Leaderboards, Announcements Feed, Profile, plus Alerts (`/notifications`) and public shareable Resume (`/resume/[token]`).
- **Faculty / Proctor / HOD (`/faculty`, `/faculty/analytics`, `/faculty/achievers`):** Proctor dashboard for assigned students (`proctor_id`), read-only access to all proctees' certificates, certificate approval/rejection queue for certificates sent to them, cohort analytics & NBA/NAAC Excel/PDF export, HOD department-scoped Achievers & Best Outgoing shortlisting.
- **Admin (`/admin`, `/admin/engagement`):** User allowlist CRUD, CSV bulk upload, semester rollover, proctor assignment, soft-delete (`blocked`), extra permissions (`placement_cell`, `achievers_committee`), moderation reports, weekly contests, alumni talks, audit logs, and cut-off date locking for official Achievers/Best Outgoing lists.

### B. Coding Sync, Streaks, Leaderboards & Gamification
- **LeetCode Sync (`SyncModule`):** Bio-code ownership verification (`CCP-...` token), scheduled sync + manual cooldown (`1h`), cached snapshot fallback with `lastUpdated` timestamp, and **manual screenshot fallback** (proctor verifies screenshot and types solved counts creating `source = 'manual'` snapshots).
- **GitHub Sync (`GitHubAdapter`):** OAuth link flow storing verified username and syncing repositories, commits, and top languages into `github_stats`.
- **IST Streaks & Freezes (`StreaksModule`):** Evaluates daily solves in `Asia/Kolkata` (IST). Each student starts with **2 freezes** (max 2, refills **+1/month**) auto-consumed on a missed day.
- **Leaderboards (`LeaderboardsModule`):** Scoring (`Easy = 1`, `Medium = 3`, `Hard = 5` pts), scoped by Branch (`department`), Section, Batch, `month` / `all_time`, plus **Most Improved** (`minPoints = 20`, `minActiveDays = 5`). Students can hide themselves from public boards while always seeing their own rank.
- **Immutable Coin Ledger, Characters, XP & Badges (`RewardsModule`):** Every coin earned (`2/5/10` per problem + `50` per 7-day streak) or spent is an append-only row in `coin_ledger` with idempotency keys; character unlocks (`100/300/600/1000` coins) execute inside a database transaction (`SELECT ... FOR UPDATE`). XP awards (`10/25/50` + `100` streak, `250` per level) drive automated badge unlocks.

### C. Certificates, Achievers Meet & Best Outgoing Student
- **Upload & Validation (`StorageService` + `CertificatesModule`):** Magic-byte check (`PDF`/`PNG`/`JPG`, max `5 MB`), randomized UUID storage keys, short-lived HMAC signed download URLs (`300s` TTL). Tagged with mandatory `category`, `level`, `result`, and `issueDate` (deriving `academicYear`).
- **Review Rules:** Student can withdraw while `pending`. Chosen faculty reviewer approves/rejects (comment required on rejection); student's assigned proctor views all proctees' certificates read-only; Admin can override with audit logging.
- **Best Outgoing Student & Placement Readiness (`AchieversModule`, `ReadinessModule`):** Tunable weights live in `backend/src/config/platform.config.ts`:
  - **Best Outgoing:** Certificates `35%`, Coding `25%`, Projects `20%`, Placement Readiness `20%` (auto-rescales if components are pending).
  - **Placement Readiness:** DSA `35%`, AI Interview `25%`, Projects `25%`, Certificates `15%`.
  - Admin can finalize & lock lists past a cut-off date, preventing further edits, and export Excel/PDF reports.

### D. Reusable Roadmap, Core Quizzes, RAG AI Interview & Resume
- **DSA Roadmap (`RoadmapModule`):** Tracks Striver's SDE Sheet (`"Based on Striver's sheet (takeuforward)"`), auto-ticks LeetCode items on sync (`solved_leetcode_slugs`), supports manual ticks and GitHub project URL links.
- **Quizzes & Weak Topics (`QuizModule`, `WeakTopicsModule`):** Timed tests and practice mode (`2` pts/correct) hiding answers until submit; combines quiz accuracy with roadmap progress to flag weak topics.
- **RAG-Grounded AI Mock Interview (`AiModule` — `RagService`, `LlmProviderService`, `InterviewService`):**
  - Chunks & embeds (`vector(384)` in PostgreSQL `pgvector`) ONLY the student's own completed roadmap items, solved topics, quiz attempts, and projects (`WHERE student_id = $1`).
  - Wraps retrieved context in untrusted `<student_context>` delimiters against prompt injection.
  - Capped at **2 interviews per student per week** (`maxTurns = 8`, `30` min session expiry), grades answers, and saves structured `interview_reports` feeding Placement Readiness.
- **Resume Builder & Public Share (`ResumeModule`):** Generates resume from GitHub repos, approved certificates, and coding stats with PDF download (`PDFKit`). Share link is **off by default**, uses an unguessable token, is revocable, and hides email/phone unless explicitly opted in.

### E. Automated Background Scheduler (`JobsService` via BullMQ + Redis)
- `daily-leetcode-sync` (`0 2 * * *` IST): Syncs verified LeetCode/GitHub accounts, updates active contest scores, awards daily snapshot coins/XP, refreshes leaderboards.
- `midnight-streak-evaluation` (`5 0 * * *` IST): Evaluates IST streaks, applies freezes, refreshes leaderboards.
- `leaderboard-refresh` (`15 2 * * *` IST): Recomputes cached rankings.
- `inactivity-alert-check` (`30 2 * * *` IST): Creates deduplicated `proctor_alert` notifications after `3` weeks of inactivity.

---

## 6. UI/UX & Engineering Quality Highlights (Slide 10–11)

- **Design Tokens (`frontend/src/app/globals.css`):** Zero hard-coded hex colours inside `.tsx` components; all colours bind to CSS variables (`#F8FAFC` background, `#4F46E5` primary indigo, `#14B8A6` teal/easy, `#F59E0B` amber/medium, `#F97316` orange/streaks & coins, `#22C55E` approved, `#F43F5E` rejected/hard) with instant Light/Dark toggle.
- **Verification & Operations Built In:**
  - `backend` (`eslint`, `nest build`, 13 unit suites, `app.e2e-spec.ts` RBAC permission matrix)
  - `frontend` (`next lint`, `tsc --noEmit`, Vitest component/token tests, `next build` all 24 routes)
  - Live stack test (`58/58` HTTP/DB/Redis/CORS checks passing)
  - Performance script (`scripts/load-test.mjs` — `3,000` synthetic student profiles scored in `151.02 ms`)
  - Ops & CI (`scripts/backup-db.ps1`, `scripts/restore-db.ps1`, `.github/workflows/ci.yml`, production placeholder-secret startup guard in `backend/src/main.ts`)

---

## 7. Suggested 10-Slide PPT Outline (Copy-Ready)

1. **Slide 1 — Title:** College Competition Platform · Single-College Coding, Projects & Achievement Tracking System.
2. **Slide 2 — Problem Statement & Scope:** Scattered coding practice & manual Achievers Meet processing + clear Non-Goals (`NG-001`–`NG-006`).
3. **Slide 3 — System Architecture:** Next.js App Router -> REST `/api/v1` (`httpOnly` JWT cookie) -> NestJS Modular Monolith -> PostgreSQL (`pgvector`) + Redis/BullMQ + Private File Storage.
4. **Slide 4 — Complete Tech Stack:** Frontend (`Next.js 15`, `React 19`, `Tailwind`, `Recharts`, `React Hook Form`), Backend (`NestJS 10`, `TypeScript`, `BullMQ`, `ExcelJS`, `PDFKit`), Data (`PostgreSQL 16 + pgvector`, `Redis 7.4`, `node-pg-migrate`).
5. **Slide 5 — Database & Security Foundation:** 7 migrations / 39 tables, closed allowlist auth (no signup), RBAC (`Student`, `Faculty/Proctor/HOD`, `Admin`), soft-delete (`blocked`), audit logs, magic-byte upload checks & signed URLs.
6. **Slide 6 — Coding Sync, IST Streaks & Gamification:** LeetCode 5-layer sync + manual screenshot fallback, GitHub stats, IST streaks + auto streak freezes, immutable `coin_ledger`, atomic character unlocks, XP/badges, Branch/Section/Batch/Most Improved leaderboards.
7. **Slide 7 — Faculty Workflows & Certificate Governance:** Chosen reviewer approval, proctor read-only visibility, Admin override, 3-week inactivity alerts, targeted announcements, HOD Achievers & Best Outgoing shortlisting + cut-off lock + Excel/PDF exports.
8. **Slide 8 — Career Prep & RAG AI Interview:** Striver's SDE Sheet tracker, core-subject quizzes & weak-topic engine, `pgvector` RAG mock interview strictly grounded in the student's own completed work (capped at 2/week), Placement Readiness score, and privacy-first shareable Resume PDF.
9. **Slide 9 — Testing, Verification & Performance:** Unit/E2E/Vitest suites, `58/58` live API/DB/Redis/CORS verification, `3,000`-student load benchmark (`151.02 ms`), CI pipeline & backup/restore scripts.
10. **Slide 10 — Live Demo Flow & Future Scope:** Local Windows Docker setup (`ccp_postgres`, `ccp_redis`, ports `3000`/`4000`), optional keys (`GITHUB_CLIENT_ID`, `LLM_API_KEY`), and future College SSO plug-in point (`verifyPasswordCredentials`) + post-pilot launch plan.
