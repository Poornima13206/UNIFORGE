# Deployment, Operations, Role Guides & Runbook

## 1. Deployment Architecture (Phase 6)

- **Frontend:** Vercel (`frontend/` Next.js 15 app). Set `NEXT_PUBLIC_API_BASE_URL` to the production backend `/api/v1` URL.
- **Backend:** Render or Railway (`backend/` NestJS modular monolith, free tiers first; confirm final hosting & AI budget after pilot limits).
- **Database:** Managed PostgreSQL with `pgvector` extension enabled; run migrations `npm --prefix backend run migrate:up` before booting the API.
- **Cache & Queue:** Managed Redis for BullMQ background jobs and leaderboard sorted sets.
- **Object Storage:** Private Supabase Storage or Cloudflare R2 bucket for certificates.
- **CI/CD:** `.github/workflows/ci.yml` enforces backend lint/build/unit/e2e and frontend lint/unit/build prior to deployment.

### Production Security Checklist
1. Set `NODE_ENV=production`, `COOKIE_SECURE=true`, strong random 32+ char `COOKIE_SECRET` and `JWT_SECRET` (the server refuses startup if development placeholder secrets remain).
2. **Never run `database/seeds/seed.js` in production.** Create the first Admin via a controlled SQL/script insert and change all credentials.
3. Keep `LLM_API_KEY`, `EMBEDDINGS_API_KEY`, `GITHUB_CLIENT_SECRET`, and storage credentials exclusively in platform environment variables.

---

## 2. Backups & Restore Procedure

- **Backup:** Run `scripts/backup-db.ps1` daily (or configure managed PostgreSQL automated daily snapshots).
- **Restore Drill:** Test restore periodically on a clean database using `scripts/restore-db.ps1 -BackupFile <path>`, then verify user logins, `audit_logs`, and `certificates` integrity.

---

## 3. Role Guides

- **Student:** Log in at `/login` -> view Dashboard (`/student`), follow Striver's SDE DSA Roadmap (`/student/roadmap`), link LeetCode via bio code & GitHub via OAuth (`/student/accounts`), upload tagged certificates (`/student/certificates`), compete on Branch/Section/Batch/Most Improved leaderboards (`/student/leaderboards`) and weekly contests (`/student/contests`), take core-subject/aptitude quizzes (`/student/quizzes`), run RAG-grounded AI interviews (`/student/interview`, max 2/week), and generate PDF / shareable resume (`/student/resume`).
- **Faculty / Proctor / HOD:** Review pending certificates sent to you and view proctees' certificates read-only (`/faculty`), track 3-week inactivity alerts, post semester/proctee announcements, view cohort analytics and export NBA/NAAC Excel/PDF reports (`/faculty/analytics`), and (if `HOD` flag or `achievers_committee` permission) shortlist Achievers Meet & Best Outgoing candidates (`/faculty/achievers`).
- **Admin:** Manage allowlist users, CSV bulk uploads, semester updates, proctor assignments, soft-deletes (`blocked`), extra role permissions (`placement_cell`, `achievers_committee`), and audit logs (`/admin`); view platform overview, create weekly contests, moderate reports, post alumni talks, and finalize/lock official lists with cut-off dates (`/admin/engagement`).

---

## 4. Admin Runbook

- **Semester Rollover:** Update `students.current_semester` via `/admin` Edit User or CSV update at the start of each term.
- **Proctor Changes:** Reassign proctor via `/admin` User Directory dropdown (only active faculty can be assigned).
- **Blocking / Soft Delete:** Use `Block / Soft-Delete` on `/admin` (`status = blocked`). Active JWT sessions are immediately rejected on the next request while preserving historical certificates and audit logs.
- **Achievers Cut-Off Lock:** Finalize Achievers Meet and Best Outgoing Student lists on `/admin/engagement` with a cut-off date; once locked, the server blocks any further shortlist edits.

---

## 5. Privacy Notice, Known Limitations & Maintenance Notes

- **Privacy Notice:** AI interviews access only the logged-in student's completed roadmap items, solved problem topics, quiz attempts, and GitHub project metadata (`WHERE student_id = $1`). Shareable resume links are disabled by default and hide email/phone unless explicitly enabled.
- **LeetCode Maintenance:** All LeetCode GraphQL logic is isolated in `backend/src/sync/adapters/leetcode.adapter.ts`. If LeetCode changes its unofficial GraphQL schema, update only that adapter; cached snapshots with `lastUpdated` and the manual screenshot fallback remain functional.
- **Future SSO Integration Point:** `AuthService.verifyPasswordCredentials` (`backend/src/auth/auth.service.ts`) isolates credential verification from the `users` allowlist check so Google/Microsoft College SSO can be plugged in later without altering role guards or database rules.
