# AGENTS.md — College Competition Platform

> **Persistent Project Instructions**
> Sources of Truth:
> 1. [`Docs/College Competition Platform PRD.pdf`](Docs/College%20Competition%20Platform%20PRD.pdf) (PRD v1.0 · Draft · December 10, 2026)
> 2. [`Docs/PROJECT_CLARIFICATIONS.md.pdf`](Docs/PROJECT_CLARIFICATIONS.md.pdf) (PRD v1.1 Addendum · December 11, 2026 — **wins wherever it disagrees with PRD v1.0**)
> 3. [`Docs/REQUIREMENTS_CHECKLIST.md`](Docs/REQUIREMENTS_CHECKLIST.md)

## 1. Core Mandate

1. **Follow the PRD and v1.1 Addendum strictly.** All requirements, architecture decisions, database tables, API conventions, UI guidelines, constraints, and phase order are defined in `Docs/College Competition Platform PRD.pdf` and `Docs/PROJECT_CLARIFICATIONS.md.pdf`. Where the two disagree, `PROJECT_CLARIFICATIONS.md.pdf` takes precedence.
2. **Do not redesign or recreate** anything already specified in the PRD or v1.1 Addendum.
3. **Do not invent missing requirements.** Whenever something remains open (see `Docs/REQUIREMENTS_CHECKLIST.md` Section 7.2), ask for clarification before implementing assumptions.
4. **Track progress** against `Docs/REQUIREMENTS_CHECKLIST.md` using the assigned requirement IDs (`P0-*` through `P6-*`, `ARCH-*`, `DB-*`, `UI-*`).

---

## 2. Non-Goals (Strictly Out of Scope)

Never build, propose, or add scaffolding for any of the following PRD Non-Goals:
- **NG-001:** Team battles between sections or branches
- **NG-002:** Senior-to-junior mentoring
- **NG-003:** A doubt or discussion forum
- **NG-004:** AI verification of certificates (proctors/reviewers/admins verify them)
- **NG-005:** Event registration and QR attendance
- **NG-006:** A mobile app (web only for now)

---

## 3. Fixed System Architecture & Tech Stack (Locked in v1.1)

- **Architecture:** Single modular monolith backend serving one web application (`routes` and `layouts` per role: Student, Faculty, Admin).
- **Frontend:** Next.js (React), Tailwind CSS, Recharts (charts), React Hook Form (forms).
- **Backend:** **Node.js with NestJS** (locked in v1.1).
- **Database & Vector Search:** PostgreSQL with `pgvector` inside PostgreSQL (for AI interview embeddings). Use migration files from day one so every team member has the exact same schema.
- **Cache & Queue:** Redis with BullMQ for leaderboards and background jobs.
- **File Storage:** **Supabase Storage or Cloudflare R2** for certificate files.
- **AI & Embeddings:** An LLM API for the AI interview, paired with a separate embeddings provider or an open-source embedding model. Cap AI interviews at **2 per student per week**.
- **Hosting:** Vercel (frontend); **Render or Railway** (backend, on free tiers first; final hosting choice & AI budget confirmed after testing free-tier limits).
- **API & Auth:**
  - Base path: `/api/v1`, REST with JSON.
  - Token stored in an `httpOnly` cookie carrying the user's role.
  - The backend **must** determine user identity and visibility strictly from the verified token — **never** from an ID sent by the client.
  - Standard HTTP error codes: `401` (not logged in), `403` (role not allowed), `404` (not found), `422` (bad input).
  - **Closed Access / No SSO for Now:** Login uses email + password (`bcrypt` hashes) for seeded/admin-created users. **There is no signup page and no signup endpoint.** Keep the credential check isolated in the login module so College SSO (now deferred to future work, removed from Phase 6) can be added later with a small change.
- **Service Layering & External Isolation:**
  - Three portals call one API server (authentication, roles, validation).
  - The API uses four internal services: **sync workers**, **gamification**, **approvals**, and **AI service**.
  - External services (LeetCode, GitHub, LLM API) may be called **only** by the sync workers and the AI service.
  - LeetCode sync code must stay isolated in a single module with the 5-layer fallback (bio-code verification + unofficial GraphQL -> scheduled 1–2x/day sync, plus daily sync during contest weeks -> cached data with `"last updated"` timestamp -> community API wrappers backup -> manual screenshot fallback where proctor types counts creating `source = manual` snapshots).
  - Background jobs (`Sync`, `Streak`, `Leaderboard`, `Inactivity`) are scheduled jobs using the same services — **never** expose them as public HTTP endpoints.

---

## 4. Non-Negotiable Data, Access & Business Rules

1. **Allowlist Login & Seed Data:**
   - Login checks `users` for email (unknown email refused with `"Account not registered"`), then active status (blocked users refused), then bcrypt password hash.
   - Development starts with made-up seed data only (**3 students, 3 faculty, 2 admins** per v1.1; no real college data).
   - Demo passwords are acceptable locally only; before public hosting they **must** be changed and **never** committed in plain text.
2. **No Hard Deletes:** Deleting a user is a soft delete (`status = blocked`), preserving old certificates, rankings, and `audit_logs`.
3. **Strict Role Isolation:**
   - Students access only their own data and public profiles (rank is always visible on own profile, optionally hidden from public leaderboards). Shareable resume links are off by default, use an unguessable URL, can be revoked, and hide email/phone unless the student opts to show them.
   - Faculty see only their own proctees (and certificates sent to them). HOD flag grants department-level view/shortlisting.
   - Only Admins can add, edit, block, or soft-delete users, assign/change proctors, create contests, and finalize official lists.
   - Optional roles (Placement Cell, Achievers Committee) are granted as extra permissions by Admin without creating a separate portal (exact permissions to be revisited after pilot).
4. **Certificate Reviewer & Database Integrity:**
   - Unique constraints on `users.email`, `students.usn`, `departments.code`.
   - Fixed allowed values for `role` and `status` enforced via check constraints.
   - A student's proctor **must** be a faculty member.
   - **Certificate Approval (v1.1):** The reviewer dropdown defaults to the student's assigned proctor, but the student may choose another faculty member (e.g., club coordinator). The **chosen reviewer** approves or rejects; the student's **assigned proctor** can see all their proctees' certificates **read-only**; and an **Admin can override any decision**.
   - Certificate tags (`category`, `level`, `result`) must exist from day one. Students may withdraw a certificate only while `pending`.
   - Schema conventions (v1.1): store `department` in DB and display `Branch` in UI; include `current_semester` on `students`; store events inside `announcements` (`type = update | event`, optional `event_date`); include `source` (`synced | manual`) on `leetcode_snapshots`.
5. **Streaks, Freezes, Immutable Coin Ledger & Atomic Unlocks:**
   - Streak day = at least 1 new accepted problem that day using **Indian Standard Time (IST)**.
   - Each student starts with **2 streak freezes**, **1 refilled each month up to a max of 2**, used automatically on a missed day.
   - Every coin change is written as a row in `coin_ledger`; balances are the sum of rows and must never be overwritten or double-spent. Coin & character tables are created in Phase 1 migrations (empty) and features built in Phase 3.
   - Character unlocks must be verified and applied inside a database transaction.
6. **DSA Roadmap Attribution & AI Interview Grounding (RAG):**
   - Striver's sheet CSV loaded into `roadmap_items` with attribution `"Based on Striver's sheet (takeuforward)"` and link to original (problem names, topics, links only — no explanations/videos).
   - AI interview questions must stay strictly within what the student has actually completed (ticked roadmap items, solved problem topics, quiz results, project descriptions), retrieving only that student's own chunks from `pgvector`.
7. **Tunable Weights:** Placement readiness and Best Outgoing Student score weights must live in a configuration file, not hardcoded.

---

## 5. UI & Design Guidelines

- **Style:** Minimal, light, tech-oriented (not too dark). Dark mode is added in Phase 4 as a second CSS variable set — **not** a redesign.
- **CSS Variables Mandatory:** Define all colours as CSS variables from day one.
- **Colours (Updated in v1.1):**
  - Background: `#F8FAFC` | Cards: `#FFFFFF` | Border: `#E2E8F0`
  - Main text: `#0F172A` | Muted text: `#64748B`
  - Primary brand indigo: `#4F46E5` (hover `#4338CA`, tint `#EEF2FF`) | Accent teal: `#14B8A6`
  - Status/game: **Orange `#F97316`** (streaks, coins), **Amber `#F59E0B`** (medium problems), Green `#22C55E` (approved), Rose `#F43F5E` (rejected, hard problems), Teal `#14B8A6` (easy problems).
- **Fonts:** `Inter` (UI) and `JetBrains Mono` (numbers: streaks, ranks, coin counts).
- **Terminology:** Display **Branch** in the UI for the database `department` column.

---

## 6. Development Discipline

- **Phased Execution:** Build strictly in phase order (**Phase 0 -> Phase 6**, as adjusted in v1.1 Section 9). A **Fast Demo Option** exists (Phase 1 + Phase 2 certificate approval flow).
- **Two Pilots:** Run an **early pilot** (one section) after **Phase 2** for LeetCode sync + certificate flow, and a **full pilot** in **Phase 6** for the complete feature set.
- **Phase Cycle:** Week 1: design screens & finalize tables/endpoints -> parallel backend & frontend implementation with frequent merges -> final week: test and demo to a faculty member.
- **Scope Control:** If a phase runs late, drop items from the end of that phase rather than delaying the next phase.
- **Testing & Secrets:** Never commit secrets to code. Cover unit logic (streaks, coin balance, scoring, permissions), API role/bad-input checks, frontend, E2E, security, load/performance, and external failure cases (LeetCode down, storage failure).
