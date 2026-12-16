# Requirements Checklist — College Competition Platform

**Source Documents:**
1. [`Docs/College Competition Platform PRD.pdf`](College%20Competition%20Platform%20PRD.pdf) (PRD v1.0 · Draft · December 10, 2026)
2. [`Docs/PROJECT_CLARIFICATIONS.md.pdf`](PROJECT_CLARIFICATIONS.md.pdf) (PRD v1.1 Addendum · December 11, 2026 — supersedes PRD v1.0 wherever they differ)

> **Path Note:** PRD v1.0 was placed at `Docs/College Competition Platform PRD.pdf` and clarifications at `Docs/PROJECT_CLARIFICATIONS.md.pdf` (on Windows, `Docs/` and `docs/` resolve to the same folder).

---

## 1. Non-Goals (Out of Scope — Do Not Implement)

- [ ] **NG-001:** No team battles between sections or branches.
- [ ] **NG-002:** No senior-to-junior mentoring features.
- [ ] **NG-003:** No doubt or discussion forum.
- [ ] **NG-004:** No AI verification of certificates (chosen faculty reviewers/admins verify certificates manually).
- [ ] **NG-005:** No event registration or QR attendance tracking.
- [ ] **NG-006:** No mobile app (web application only).

---

## 2. Architecture, API & Cross-Phase Constraints

- [ ] **ARCH-001:** Implement backend as a single modular monolith serving one Next.js (React) web app with role-based routes and layouts (Student, Faculty, Admin).
- [ ] **ARCH-002:** Use prescribed frontend stack: Next.js (React), Tailwind CSS, Recharts (charts), React Hook Form (forms).
- [ ] **ARCH-003:** Use locked backend stack: **Node.js with NestJS** *(locked in v1.1; FastAPI/Express alternatives dropped)*.
- [ ] **ARCH-004:** Use PostgreSQL for relational data, `pgvector` inside PostgreSQL for vector search, Redis with BullMQ for leaderboards/queues, **Supabase Storage or Cloudflare R2** for certificate files, and an LLM API with a separate embeddings provider or open-source embedding model *(locked in v1.1)*.
- [ ] **ARCH-005:** Structure internal layers cleanly: 1 API server (auth, roles, validation) calling 4 services (`sync workers`, `gamification`, `approvals`, `AI service`).
- [ ] **ARCH-006:** Restrict external service calls (LeetCode, GitHub, LLM API) exclusively to the sync workers and AI service.
- [ ] **ARCH-007:** Keep LeetCode sync isolated in a single module so endpoint changes do not affect the rest of the system.
- [ ] **ARCH-008:** Implement background jobs (`Sync`, `Streak`, `Leaderboard`, `Inactivity`) as scheduled jobs sharing the backend services — never expose them as HTTP API endpoints.
- [ ] **ARCH-009:** Serve all REST JSON endpoints under `/api/v1`.
- [ ] **ARCH-010:** Store auth tokens in `httpOnly` cookies; derive user identity, role, and data visibility exclusively from the verified token (never trust client-sent user IDs).
- [ ] **ARCH-011:** Return standard HTTP errors consistently: `401` (not logged in), `403` (role not allowed), `404` (not found), `422` (bad input).
- [ ] **ARCH-012:** Build one reusable quiz engine and one reusable roadmap engine (no duplicate engines per subject/track).
- [ ] **ARCH-013:** Enforce closed access: **no signup page and no signup/registration endpoint**; keep login credential check isolated so future SSO can be added cleanly *(v1.1)*.
- [ ] **ARCH-014:** Evaluate daily streak cutoff using **Indian Standard Time (IST)** *(v1.1)*.
- [ ] **ARCH-015:** Cap AI interviews at **2 interviews per student per week** to control LLM cost *(v1.1)*.

---

## 3. Database Rules (Apply Across All Phases)

- [ ] **DB-001:** Enforce uniqueness on `users.email`, `students.usn`, and `departments.code`.
- [ ] **DB-002:** Enforce fixed allowed values for `users.role` and `users.status` using database check constraints.
- [ ] **DB-003:** Enforce that every student's `proctor` references a valid `faculty` member.
- [ ] **DB-004:** Enforce certificate review permissions: the **chosen faculty reviewer** (defaulting to the student's assigned proctor, or another faculty member such as a club coordinator) approves or rejects; the student's assigned proctor can view all their proctees' certificates **read-only**; and an **Admin can override any decision** *(updated in v1.1)*.
- [ ] **DB-005:** Never hard-delete users; soft-delete by setting `status` to `blocked` so certificates, rankings, and `audit_logs` remain intact.
- [ ] **DB-006:** Create indexes supporting leaderboards, `leetcode_snapshots` by date, and `certificates` by status.
- [ ] **DB-007:** Manage all schema changes via versioned migration files so every team member runs the exact same database.

---

## 4. UI & Design Guidelines (Apply Across All Phases)

- [ ] **UI-001:** Follow a minimal, light, tech-oriented visual style.
- [ ] **UI-002:** Define all colours as CSS variables from day one so dark mode can be added as a second variable set without redesigning components.
- [ ] **UI-003:** Use exact base colours: background `#F8FAFC`, cards `#FFFFFF`, border `#E2E8F0`, main text `#0F172A`, muted text `#64748B`.
- [ ] **UI-004:** Use exact brand colours: primary indigo `#4F46E5` (hover `#4338CA`, tint `#EEF2FF`), accent teal `#14B8A6`.
- [ ] **UI-005:** Use exact status and game colours *(updated in v1.1)*: **orange `#F97316`** (streaks & coins), **amber `#F59E0B`** (medium problems), green `#22C55E` (approved), rose `#F43F5E` (rejected & hard problems), teal `#14B8A6` (easy problems).
- [ ] **UI-006:** Load and apply `Inter` for interface text and `JetBrains Mono` for numeric counters (streaks, ranks, coin counts).
- [ ] **UI-007:** Use `department` in the database schema and display **Branch** in the user interface *(v1.1)*.

---

## 5. Phase-by-Phase Actionable Requirements

> **Fast Demo Option:** Phase 1 + the certificate upload/approval flow from Phase 2 (~6–7 weeks) delivers login, LeetCode stats, streaks, leaderboards, and certificate approval.  
> **Scope Rule:** If a phase runs late, drop items from the end of that phase rather than delaying the next phase.

### Phase 0 — Setup (1 week)

- [x] **P0-001 (`Verified`):** Initialize Git repository and create NestJS backend (modular monolith) and Next.js frontend project skeletons (`backend/`, `frontend/`, `database/`, `Docs/`, `README.md`, `Docs/DECISIONS.md`).
- [x] **P0-002 (`Implemented` — Docker daemon offline for live run):** Provision PostgreSQL (`pgvector/pgvector:pg16` in `docker-compose.yml`), configure `node-pg-migrate` with empty baseline migration (`0001_phase0_baseline.js`), configure Redis (`redis:7.4-alpine`) + BullMQ connectivity check. *(Live `docker-compose up` & `migrate:up/down` pending Docker Desktop engine startup on host.)*
- [x] **P0-003 (`Verified`):** Implement CSS variable design tokens (`UI-002`..`UI-005`) and configure `Inter` and `JetBrains Mono` fonts (`UI-006`) — verified via Vitest (`tokens.test.tsx`), `next lint`, and `next build`.
- [x] **P0-004 (`Verified`):** Build base shared frontend layout (`AppShell`), role-specific navigation/layouts (Student, Faculty, Admin placeholders), and overview/token verification page — verified via Vitest, `next lint`, and `next build`.
- [x] **P0-005 (`Verified`):** Scaffold `/api/v1` API server with `Joi` env validation, `ValidationPipe` (`422`), `AllExceptionsFilter` (`401`/`403`/`404`/`422`), `RequestLoggingInterceptor`, and `GET /api/v1/health` (`ok` / `degraded`) — verified via Jest unit tests (9/9), Supertest e2e (3/3), ESLint, and `nest build` (`backend/dist/main.js`).

### Phase 1 — Foundation (4 weeks)

#### Database & Seed Data
- [x] **P1-001 (`Implemented` — live DB apply pending Docker daemon):** Created Phase 1 tables in `database/migrations/0002_phase1_foundation.js` (`users`, `departments`, `students` with `current_semester`, `faculty` with `hod_flag`, `external_accounts`, `leetcode_snapshots` with `source`, `streaks` starting with `freezes_left = 2`, `audit_logs`, plus empty `coin_ledger`, `characters`, `student_characters`).
- [x] **P1-002 (`Implemented` — live DB apply pending Docker daemon):** Added uniqueness, check constraints, proctor-to-faculty FK, and leaderboard/snapshot/audit indexes in `0002_phase1_foundation.js`.
- [x] **P1-003 (`Implemented` — live DB run pending Docker daemon):** Created repeatable `database/seeds/seed.js` with bcrypt-hashed demo passwords for the 3 v1.1 students (`Aarav Sharma`, `Diya Rao`, `Rohan Gowda`), 3 faculty (`Dr. Kavitha Murthy`, `Prof. Suresh Patil`, `Prof. Anita Desai`), and 2 admins (`Admin One`, `Admin Two`).

#### Authentication & Role Access Control
- [x] **P1-004 (`Verified`):** Closed-access email + password login (`AuthService.login`) checking `users` allowlist (`"Account not registered"`), active status (`"Account is blocked"`), and bcrypt hash, with isolated credential verification and zero signup routes — verified in `app.e2e-spec.ts`.
- [x] **P1-005 (`Verified`):** Issued `httpOnly` cookie JWT (`ccp_session`), `logout`, `me`, and `change-password` endpoints under `/api/v1/auth` — verified in `app.e2e-spec.ts`.
- [x] **P1-006 (`Verified`):** Built `/login`, `ProtectedRoute`, `JwtAuthGuard` (re-checks active DB status on every request), and `RolesGuard` across backend & frontend — verified in `app.e2e-spec.ts` and `phase1.test.tsx`.

#### Admin User Management
- [x] **P1-007 (`Implemented` / `Tested`):** Built Admin user management API (`UsersController` / `UsersService`) and `/admin` UI (add, list/search, edit including `current_semester`, block/unblock, soft-delete `status = blocked`).
- [x] **P1-008 (`Implemented`):** Implemented CSV bulk upload (`POST /api/v1/admin/users/bulk-upload`) and `/admin` CSV paste uploader.
- [x] **P1-009 (`Implemented`):** Implemented proctor assignment (`PATCH /api/v1/admin/students/:id/proctor`) enforcing active faculty membership and `/admin` dropdown.
- [x] **P1-010 (`Implemented`):** Implemented `AuditService` logging all auth/admin mutations to `audit_logs` and Admin `/admin` viewer (`GET /api/v1/admin/audit-logs`).

#### Student Profile, LeetCode Sync & GitHub Link
- [x] **P1-011 (`Verified`):** Built Student profile API (`/student/profile`, `/students/:id`, `/stats/me`, `/stats/students/:id`) and `/student` + `/student/profile` + `/student/peers/[id]` UI with `Branch` label and non-editable USN/proctor enforcement (`422` verified in e2e).
- [x] **P1-012 (`Verified`):** Implemented isolated `LeetCodeAdapter` + `SyncService` (bio-code start/verify, GraphQL stats, BullMQ daily sync, cached fallback with `lastUpdated`, 1/hr rate-limited manual sync) — verified via `sync.service.spec.ts` fixtures and failure tests.
- [x] **P1-013 (`Implemented`):** Implemented Phase 1 GitHub OAuth linking/disconnecting in `GitHubAdapter` + `SyncController` (storing username in `external_accounts`; `github_stats` deferred to Phase 3).
- [x] **P1-014 (`Verified`):** Built Student dashboard Recharts daily & monthly activity charts, Easy/Medium/Hard counts (teal/amber/rose), and streak indicators (orange `#F97316`) — compiled and tested in `next build` and Vitest.

#### Streaks, Streak Freeze & Leaderboards
- [x] **P1-015 (`Verified`):** Implemented IST midnight `StreakCalculator` + `StreaksService` + BullMQ job (streak day = >=1 problem in IST, start with 2 freezes, refill 1/month up to 2, auto-consume on missed day) — verified in `streak.calculator.spec.ts`.
- [x] **P1-016 (`Verified`):** Implemented `LeaderboardScoring` (`easy=1, medium=3, hard=5`) + `LeaderboardsService` (Branch, Section, Batch, `month`/`all_time`, Most Improved with `minPoints=20`, `minActiveDays=5`) + Redis sorted sets + BullMQ refresh job — verified in `leaderboard.scoring.spec.ts`.
- [x] **P1-017 (`Implemented` / `Tested`):** Built leaderboard endpoints and `/student/leaderboards` UI with public visibility toggle (`PATCH /api/v1/leaderboards/visibility`) while keeping own rank visible (`GET /api/v1/leaderboards/me/rank`).

### Phase 2 — Certificates and Faculty (3 weeks)

#### Certificate Vault & Proctor Approval
- [x] **P2-001 (`Implemented` — live DB apply pending Docker daemon):** Created `certificates`, `announcements` (`type`, optional `event_date`), and `notifications` (with inactivity deduplication partial unique index) in `database/migrations/0003_phase2_certificates_faculty.js`.
- [x] **P2-002 (`Verified`):** Implemented private file upload in `StorageService` (magic-byte PDF/PNG/JPG validation, 5 MB limit, randomized UUID file keys, HMAC short-lived signed URLs) — verified in `storage.service.spec.ts`.
- [x] **P2-003 (`Implemented`):** Built tagged certificate upload API (`POST /api/v1/certificates`) and `/student/certificates` form with mandatory `category`, `level`, `result`, `issueDate` (deriving `academicYear`), and reviewer dropdown defaulting to assigned proctor.
- [x] **P2-004 (`Verified`):** Implemented LeetCode manual screenshot fallback submission (`submissionType = 'leetcode_screenshot'`) where proctor enters counts on approval to upsert `leetcode_snapshots` (`source = 'manual'`) — verified in `certificates.service.spec.ts`.
- [x] **P2-005 (`Verified`):** Implemented pending status lifecycle, status filtering, and student withdraw while `pending` (`POST /api/v1/certificates/:id/withdraw`) — verified in `certificates.service.spec.ts`.
- [x] **P2-006 (`Verified`):** Built Faculty pending review queue, read-only proctee certificate overview, comment-enforced rejection, Admin override with audit log, and profile display — verified in `certificates.service.spec.ts` and `app.e2e-spec.ts`.

#### Faculty Dashboard, Announcements, Alerts & Early Pilot
- [x] **P2-007 (`Verified`):** Built Faculty dashboard (`GET /api/v1/faculty/dashboard`, `/faculty`) with proctees list, empty state, and proctee group notification sender — verified in `tokens.test.tsx` and `next build`.
- [x] **P2-008 (`Verified`):** Implemented sanitized announcements CRUD (`AnnouncementsService`, `/student/announcements`, `/faculty`) targeting `everyone`, `semester`, or `proctee_group` — verified in `announcements.service.spec.ts` and `app.e2e-spec.ts`.
- [x] **P2-009 (`Verified`):** Implemented daily BullMQ `inactivity-alert-check` job creating deduplicated `proctor_alert` notifications after 3 weeks without activity — verified in `faculty.service.spec.ts`.
- [x] **P2-010 (`Implemented` — pilot execution operational):** Early pilot flows (LeetCode sync + tagged certificate approval) are built and ready for single-section pilot once Docker/live DB is started.

### Phase 3 — Engagement (4 weeks)

#### DSA Roadmap & GitHub Stats
- [x] **P3-001 (`Implemented`):** Built reusable roadmap engine (`RoadmapModule`, `roadmap_items`, `student_roadmap_progress`) + CSV importer (`database/seeds/striver_sde_sheet.csv`, `import-roadmap.js`) + Faculty/Admin item creation endpoint (`POST /api/v1/roadmap/items`).
- [x] **P3-002 (`Implemented`):** Built `/student/roadmap` with Striver's SDE Sheet attribution (`"Based on Striver's sheet (takeuforward)"`), LeetCode auto-ticking on sync (`solved_leetcode_slugs`), manual ticks for GFG/Coding Ninjas, and GitHub repo URL linking for project items.
- [x] **P3-002b (`Implemented`):** Added `github_stats` table and `GitHubAdapter.fetchPublicStats` / `SyncService.syncStudentGitHub` storing repositories, commits, and languages.

#### Coins, Characters, Badges & XP
- [x] **P3-003 (`Implemented`):** Activated `coin_ledger` (sum-of-rows balance, idempotency keys) in `RewardsService`, awarding `2/5/10` coins per solved problem and `50` coins per 7-day streak week, with `/student/rewards` ledger UI.
- [x] **P3-004 (`Implemented`):** Seeded 10 starter placeholder characters (`seed-phase3.js` — `100/300/600/1000` coins) and implemented transactional unlock (`SELECT ... FOR UPDATE` + balance check inside DB transaction) and equip endpoints/UI.
- [x] **P3-005 (`Implemented`):** Added `student_xp`, `xp_events`, `badges`, `student_badges` with automated badge & level evaluation (`RewardsService.evaluateBadges`).

#### Search, Connections & Moderation
- [x] **P3-006 (`Implemented`):** Added `connections` + `blocks` tables, same-college peer search (`GET /api/v1/peers` excluding blocked pairs), connection request/accept/reject endpoints, and `/student/peers` UI.
- [x] **P3-007 (`Implemented`):** Added `reports` table, student reporting (`POST /api/v1/reports`), and Admin moderation endpoints/UI (`/admin/engagement`).

#### Contests, Achievers Meet & Best Outgoing Student
- [x] **P3-008 (`Implemented`):** Added `contests` & `contest_scores`, Admin weekly contest creation, Student join & standings UI (`/student/contests`), and recent-submission contest scoring ranked by problems solved then earliest finish.
- [x] **P3-009 (`Implemented`):** Built HOD department-scoped verified achievements view and shortlisting (`/faculty/achievers`).
- [x] **P3-010 (`Implemented`):** Implemented end-to-end Achievers Meet workflow (`student upload -> chosen reviewer verify -> HOD shortlist -> admin finalize`) with academic year/category/level filters and Excel/PDF exports (`ExportsService`).
- [x] **P3-011 (`Implemented`):** Implemented Best Outgoing Student weighted points breakdown (`35/25/20/20` in `PLATFORM_CONFIG`, provisionally rescaled before Phase 4/5).
- [x] **P3-012 (`Implemented`):** Implemented Admin cut-off date finalization and server-side lock (`achievers_finalizations.is_locked`) preventing edits after lock. *(Also implemented Admin Alumni Talks `AlumniModule`.)*

### Phase 4 — Career and Analytics (3 weeks)

- [x] **P4-001 (`Implemented`):** Built `ResumeModule` + `/student/resume` + `/resume/[token]` public viewer (from GitHub projects, approved certificates, coding stats; PDF download via `ExportsService`; share link off by default, unguessable token, revocable, email/phone hidden unless enabled).
- [x] **P4-002 (`Implemented`):** Built `ReadinessModule` (`computePlacementReadiness`) reading `PLATFORM_CONFIG.compositeWeights.placementReadiness` (`35/25/25/15`, rescaling available weights while Phase 5 AI interview is pending).
- [x] **P4-003 (`Implemented`):** Built `AnalyticsModule` + `/faculty/analytics` (Recharts cohort chart & SQL aggregations) + `/admin/engagement` platform overview (top performers, totals, monthly activity) + `AlumniModule`.
- [x] **P4-004 (`Implemented`):** Built Faculty NBA/NAAC accreditation exports (`GET /api/v1/analytics/accreditation-export`) in Excel and PDF formats.
- [x] **P4-005 (`Implemented`):** Added Phase 4 dark mode `[data-theme='dark']` CSS variable set in `globals.css`, `ThemeProvider`, and `AppShell` toggle preserving orange `#F97316` and amber `#F59E0B`.

### Phase 5 — Quiz and AI (4 to 5 weeks)

- [x] **P5-001 (`Implemented`):** Built reusable `QuizModule` (`quiz_questions`, `quiz_attempts`, CSV importer, `seed-phase5-quizzes.js` 20 starter MCQs across `OS`, `DBMS`, `CN`, `OOP`, `aptitude`) enforcing server timer, single submission, and hiding answers until submission, plus `/student/quizzes` UI.
- [x] **P5-002 (`Implemented`):** Built `WeakTopicsModule` combining DSA roadmap progress and quiz attempt accuracy to classify weak topics and suggest adaptive roadmap items.
- [x] **P5-003 (`Implemented`):** Added `pgvector` extension (`vector(384)` in `0006_phase5_quiz_ai.js`) and `RagService` chunking/embedding completed roadmap items, solved LeetCode topics, quiz attempts, and GitHub repositories per student.
- [x] **P5-004 (`Implemented`):** Built `InterviewService` + `LlmProviderService` enforcing 2 interviews/week cap, `WHERE student_id = $1` SQL retrieval isolation, prompt-injection delimiters, `"complete more first"` empty-material guard, resumable turns, and `/student/interview` UI.
- [x] **P5-005 (`Implemented`):** Implemented grading and `interview_reports` persistence (`overall_score`, `correctness_summary`, `weak_topics`, `suggestions`) feeding into `ReadinessService`.

### Phase 6 — Launch (2 weeks)

- [x] **P6-001 *(Deferred to Future Work per v1.1)*:** College SSO integration (Google/Microsoft) is **removed from Phase 6** and moved to future work; login remains email + password against `users` with isolated credential check (`AuthService.verifyPasswordCredentials`) for future swap.
- [x] **P6-002 (`Implemented`):** Added `users.permissions` (`0007_phase6_permissions_hardening.js`), Admin assignment endpoint (`PATCH /api/v1/admin/users/:id/permissions`), and `achievers_committee` / `placement_cell` permission checks without adding a separate portal.
- [x] **P6-003 (`Verified` — live cloud deployment pending credentials):** Executed full verification cycle: live Docker PostgreSQL (`0001`–`0007` migrations + `seed.js`, `import-roadmap.js`, `seed-phase3.js`, `seed-phase5-quizzes.js`) & Redis `/api/v1/health` + `/api/v1/auth/login` smoke test; backend `eslint` + `nest build` + all 13 unit test suites (8 prior + 5 re-run after edits: 12/12 passing) + `test/app.e2e-spec.ts` (3/3); frontend `next lint` + `tsc --noEmit` + Vitest (2 files, 5/5) + `next build` (24/24 routes); `.env` gitignore & startup secret guard; and `scripts/load-test.mjs` (3000 synthetic students in 151.02 ms).
- [x] **P6-004 (`Implemented` — live cloud deploy & Docker restore drill require host Docker/cloud credentials):** Added `.github/workflows/ci.yml`, `scripts/backup-db.ps1`, `scripts/restore-db.ps1`, production placeholder-secret startup block (`main.ts`), and `Docs/DEPLOYMENT_AND_OPERATIONS.md`.
- [x] **P6-005 (`Implemented` — operational pilot readiness):** Documented section CSV onboarding, feedback, metrics tracking (`MET-001`–`MET-006`), Role Guides, and Admin Runbook in `Docs/DEPLOYMENT_AND_OPERATIONS.md`.

---

## 6. Success Metrics (Section 3 of PRD v1.0)

- [ ] **MET-001:** Share of students who link a verified LeetCode account.
- [ ] **MET-002:** Weekly active students and average streak length.
- [ ] **MET-003:** Share of uploaded certificates reviewed by proctors/reviewers within a set time.
- [ ] **MET-004:** Share of final-year students with at least one verified certificate by the cut-off date.
- [ ] **MET-005:** Time taken to produce the Achievers Meet list (target: minutes, not weeks).
- [ ] **MET-006:** Student and faculty feedback after the pilots.

---

## 7. Clarifications Status (PRD v1.1 Addendum Cross-Reference)

### 7.1 Resolved Conflicts & Clarifications `[RESOLVED]`

- [x] **OPEN-001 `[RESOLVED]` — GitHub in Phase 1:** Phase 1 links GitHub only (username + OAuth in `external_accounts`). `github_stats` and project syncing move to **Phase 3**.
- [x] **OPEN-002 `[RESOLVED]` — Coins, Characters & Streak Freeze:** `coin_ledger`, `characters`, and `student_characters` tables are created empty in **Phase 1** migrations; features are built in **Phase 3**. Each student starts with **2 freezes**, **1 refilled per month up to max 2**, auto-used on a missed day.
- [x] **OPEN-003 `[RESOLVED]` — Pilot Timing:** Two pilots — **Early Pilot** (one section, after Phase 2) for LeetCode sync + certificate flow, and **Launch Pilot** (Phase 6) for the full feature set.
- [x] **OPEN-004 `[RESOLVED]` — Tech Stack & Vendors:** Locked to Next.js + Tailwind; **NestJS on Node.js**; PostgreSQL + `pgvector`; Redis + BullMQ; **Supabase Storage or Cloudflare R2**; Vercel frontend; **Render or Railway** backend (free tiers first); LLM API + separate embeddings provider or open-source embedding model. *(Final hosting & AI budget remain in `OPEN-015` after free-tier testing.)*
- [x] **OPEN-005 `[RESOLVED]` — Certificate Reviewer & Proctor Access:** Reviewer dropdown defaults to assigned proctor but student may pick another faculty member (e.g., club coordinator). The **chosen reviewer** approves/rejects; the **proctor** has read-only access to all proctees' certificates; **Admin** can override any decision.
- [x] **OPEN-006 `[RESOLVED]` — Schema Gaps & Naming:** Use `department` in DB and `Branch` in UI; add `students.current_semester`; keep events inside `announcements` (`type`, optional `event_date`); add `roadmap_items`, `student_roadmap_progress`, `alumni_posts`, `reports`, `blocks`; move `notifications` to **Phase 2**; add `source` (`synced` | `manual`) to `leetcode_snapshots`.
- [x] **OPEN-007 `[RESOLVED]` — Manual Fallback, Coding Points & Streaks:** Proctor types counts on screenshot approval -> snapshot with `source = manual`. Problem points: `easy = 1`, `medium = 3`, `hard = 5`. Leaderboard: total points in `month` or `all-time`; Most Improved = `this month - last month` with a minimum activity threshold. Streak day: >=1 new accepted problem in **IST**.
- [x] **OPEN-008 `[RESOLVED]` — Resume Link, Contests, UI Colours & AI Cap:** Shareable resume link is off by default, unguessable URL, revocable, hides email/phone unless enabled. Weekly contests: admin picks weekly problem set, scored from recent accepted submissions with daily sync during contest weeks, ranked by problems solved then earliest finish. UI: medium problems stay **amber (`#F59E0B`)**; streaks and coins move to **orange (`#F97316`)**. AI interviews capped at **2 per student per week**.
- [x] **OPEN-009 `[RESOLVED]` — Seed Data, Closed Access & No SSO:** No real college data and **no SSO for now** (SSO removed from Phase 6 as future work). Seed data uses **3 students** (Aarav Sharma CSE Y3 Sec A, Diya Rao CSE Y3 Sec B, Rohan Gowda ISE Y3 Sec B), **3 faculty** (Dr. Kavitha Murthy, Prof. Suresh Patil, Prof. Anita Desai), and **2 admins** (`Admin One`, `Admin Two`). No signup page/endpoint; demo passwords changed before public hosting.
- [x] **OPEN-012 `[RESOLVED]` — Inactivity Alert Threshold:** Proctor inactivity alert triggers after **3 weeks** without activity.

### 7.2 Still Open / Pending Decisions

> **Action Required:** Confirm these remaining items (from `PROJECT_CLARIFICATIONS.md.pdf` Section 10 and minor implementation thresholds) before implementing the affected modules.

- [ ] **OPEN-010 *(Still Open)* — Composite Score Weights & CGPA:** Confirm faculty review of **Best Outgoing Student** (`35/25/20/20`) and **Placement Readiness** (`35/25/25/15`) weights, and decide whether **CGPA** counts (the platform does not currently store CGPA).
- [ ] **OPEN-011 *(Still Open)* — Striver Sheet Version & Phase 5 Question Sources:** Confirm which Striver sheet version to load first (shorter **SDE sheet** is recommended; roadmap structure/CSV/attribution itself is resolved), and confirm exact open-resource/faculty sources for **core-subject (OS, DBMS, CN, OOP) and aptitude** questions in Phase 5.
- [ ] **OPEN-013 *(Still Open)* — Character Artwork Assets:** Coin rules (`2/5/10` + `50` weekly streak) and character prices (`100/300/600/1000`) are resolved; **character artwork** (8–10 starter characters drawn by student designers or openly licensed illustrations) remains to be supplied.
- [ ] **OPEN-014 *(Still Open)* — Optional Role Permissions:** Confirm specific permissions for **Placement Cell** and **Achievers Committee** (to be revisited after the pilot).
- [ ] **OPEN-015 *(Still Open)* — Final Hosting & AI Budget:** Confirm final hosting choice (Render vs. Railway vs. college server) and LLM/embeddings budget after testing free-tier limits.
- [ ] **OPEN-016 *(New Minor Clarification)* — "Most Improved" Minimum Activity Threshold:** Specify the exact minimum activity threshold (e.g., minimum problems solved or points in the prior/current month) used to filter out near-zero baselines on the Most Improved leaderboard (or confirm it should live in the tunable config file).
