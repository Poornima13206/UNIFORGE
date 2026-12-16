/**
 * Repeatable Development Seed Script.
 * Seeds the college departments, 4 students, 2 proctors/faculty, and 2 admins.
 * Safe to run multiple times (idempotent).
 */
const path = require('node:path');
function loadDep(name) {
  try {
    return require(name);
  } catch {
    return require(path.resolve(__dirname, '../../backend/node_modules', name));
  }
}
loadDep('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { Pool } = loadDep('pg');
const bcrypt = loadDep('bcryptjs');

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed script in production.');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run database/seeds/seed.js');
  }

  const studentPassword = process.env.SEED_STUDENT_PASSWORD || 'Student@Dev123';
  const facultyPassword = process.env.SEED_FACULTY_PASSWORD || 'Faculty@Dev123';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@Dev123';

  const [studentHash, facultyHash, adminHash] = await Promise.all([
    bcrypt.hash(studentPassword, 10),
    bcrypt.hash(facultyPassword, 10),
    bcrypt.hash(adminPassword, 10),
  ]);

  const pool = new Pool({ connectionString: databaseUrl });

  try {
    await pool.query('BEGIN');

    // Remove previously seeded dummy @college.edu students & faculty before inserting updated roster
    const legacyDummyEmails = [
      'aarav.sharma@college.edu',
      'diya.rao@college.edu',
      'rohan.gowda@college.edu',
      'kavitha.murthy@college.edu',
      'suresh.patil@college.edu',
      'anita.desai@college.edu',
    ];
    const legacyRes = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = ANY($1::text[])`,
      [legacyDummyEmails],
    );
    const legacyIds = legacyRes.rows.map((r) => r.id);
    if (legacyIds.length > 0) {
      await pool.query(
        `DELETE FROM interview_sessions WHERE student_id = ANY($1::uuid[])`,
        [legacyIds],
      );
      await pool.query(
        `DELETE FROM student_knowledge_chunks WHERE student_id = ANY($1::uuid[])`,
        [legacyIds],
      );
      await pool.query(`DELETE FROM quiz_attempts WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM readiness_scores WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM resume_share_links WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(
        `DELETE FROM achievers_shortlists WHERE student_id = ANY($1::uuid[]) OR shortlisted_by = ANY($1::uuid[])`,
        [legacyIds],
      );
      await pool.query(`DELETE FROM alumni_posts WHERE author_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM contest_scores WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM contests WHERE created_by = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(
        `DELETE FROM reports WHERE reporter_id = ANY($1::uuid[]) OR target_user_id = ANY($1::uuid[])`,
        [legacyIds],
      );
      await pool.query(
        `DELETE FROM blocks WHERE blocker_id = ANY($1::uuid[]) OR blocked_id = ANY($1::uuid[])`,
        [legacyIds],
      );
      await pool.query(
        `DELETE FROM connections WHERE requester_id = ANY($1::uuid[]) OR addressee_id = ANY($1::uuid[])`,
        [legacyIds],
      );
      await pool.query(`DELETE FROM student_badges WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM xp_events WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM student_xp WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM github_stats WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(
        `DELETE FROM student_roadmap_progress WHERE student_id = ANY($1::uuid[])`,
        [legacyIds],
      );
      await pool.query(`DELETE FROM notifications WHERE recipient_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM announcements WHERE author_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(
        `DELETE FROM certificates WHERE student_id = ANY($1::uuid[]) OR reviewer_id = ANY($1::uuid[])`,
        [legacyIds],
      );
      await pool.query(`DELETE FROM student_characters WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM coin_ledger WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM streaks WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM leetcode_snapshots WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM external_accounts WHERE student_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM students WHERE user_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM faculty WHERE user_id = ANY($1::uuid[])`, [legacyIds]);
      await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [legacyIds]);
    }

    // Departments
    const deptRows = [
      { code: 'CSE', name: 'Computer Science and Engineering' },
      { code: 'ISE', name: 'Information Science and Engineering' },
    ];

    const deptIdByCode = {};
    for (const dept of deptRows) {
      const res = await pool.query(
        `INSERT INTO departments (code, name)
         VALUES ($1, $2)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
         RETURNING id, code`,
        [dept.code, dept.name],
      );
      deptIdByCode[res.rows[0].code] = res.rows[0].id;
    }

    // Admins (2)
    const admins = [
      { email: 'admin.one@college.edu' },
      { email: 'admin.two@college.edu' },
    ];
    for (const admin of admins) {
      await pool.query(
        `INSERT INTO users (email, password_hash, role, status)
         VALUES ($1, $2, 'admin', 'active')
         ON CONFLICT (email) DO UPDATE
           SET password_hash = EXCLUDED.password_hash,
               role = 'admin',
               status = 'active',
               updated_at = NOW()`,
        [admin.email, adminHash],
      );
    }

    // Faculty / Proctors (2 — no HODs assigned right now)
    const facultySeed = [
      {
        email: 'priya.arundhati@saividya.ac.in',
        fullName: 'Dr. Priya Arundhati',
        deptCode: 'ISE',
        designation: 'Associate Professor & Head (R & D)',
        hodFlag: false,
      },
      {
        email: 'radha.rao@saividya.ac.in',
        fullName: 'Prof. Radha R',
        deptCode: 'ISE',
        designation: 'Assistant Professor',
        hodFlag: false,
      },
    ];

    const facultyIdByEmail = {};
    for (const fac of facultySeed) {
      const userRes = await pool.query(
        `INSERT INTO users (email, password_hash, role, status)
         VALUES ($1, $2, 'faculty', 'active')
         ON CONFLICT (email) DO UPDATE
           SET password_hash = EXCLUDED.password_hash,
               role = 'faculty',
               status = 'active',
               updated_at = NOW()
         RETURNING id`,
        [fac.email, facultyHash],
      );
      const userId = userRes.rows[0].id;
      facultyIdByEmail[fac.email] = userId;

      await pool.query(
        `INSERT INTO faculty (user_id, full_name, department_id, designation, hod_flag)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id) DO UPDATE
           SET full_name = EXCLUDED.full_name,
               department_id = EXCLUDED.department_id,
               designation = EXCLUDED.designation,
               hod_flag = EXCLUDED.hod_flag,
               updated_at = NOW()`,
        [userId, fac.fullName, deptIdByCode[fac.deptCode], fac.designation, fac.hodFlag],
      );
    }

    // Students (4)
    const studentsSeed = [
      {
        email: 'poorniman.24is@saividya.ac.in',
        usn: '1VA24IS071',
        fullName: 'POORNIMA N',
        deptCode: 'ISE',
        year: 3,
        currentSemester: 5,
        section: 'A',
        batch: 2028,
        proctorEmail: 'priya.arundhati@saividya.ac.in',
      },
      {
        email: 'poojan.24is@saividya.ac.in',
        usn: '1VA24IS070',
        fullName: 'POOJA N',
        deptCode: 'ISE',
        year: 3,
        currentSemester: 5,
        section: 'A',
        batch: 2028,
        proctorEmail: 'priya.arundhati@saividya.ac.in',
      },
      {
        email: 'gayatrivilasamari.24is@saividya.ac.in',
        usn: '1VA24IS034',
        fullName: 'GAYATRI VILAS AMARI',
        deptCode: 'ISE',
        year: 3,
        currentSemester: 5,
        section: 'A',
        batch: 2028,
        proctorEmail: 'radha.rao@saividya.ac.in',
      },
      {
        email: 'diyasuresh.24is@saividya.ac.in',
        usn: '1VA24IS031',
        fullName: 'DIYA SURESH',
        deptCode: 'ISE',
        year: 3,
        currentSemester: 5,
        section: 'A',
        batch: 2028,
        proctorEmail: 'radha.rao@saividya.ac.in',
      },
    ];

    for (const stu of studentsSeed) {
      const userRes = await pool.query(
        `INSERT INTO users (email, password_hash, role, status)
         VALUES ($1, $2, 'student', 'active')
         ON CONFLICT (email) DO UPDATE
           SET password_hash = EXCLUDED.password_hash,
               role = 'student',
               status = 'active',
               updated_at = NOW()
         RETURNING id`,
        [stu.email, studentHash],
      );
      const userId = userRes.rows[0].id;

      await pool.query(
        `INSERT INTO students (
           user_id, usn, full_name, department_id, year, current_semester, section, batch, proctor_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (user_id) DO UPDATE
           SET usn = EXCLUDED.usn,
               full_name = EXCLUDED.full_name,
               department_id = EXCLUDED.department_id,
               year = EXCLUDED.year,
               current_semester = EXCLUDED.current_semester,
               section = EXCLUDED.section,
               batch = EXCLUDED.batch,
               proctor_id = EXCLUDED.proctor_id,
               updated_at = NOW()`,
        [
          userId,
          stu.usn,
          stu.fullName,
          deptIdByCode[stu.deptCode],
          stu.year,
          stu.currentSemester,
          stu.section,
          stu.batch,
          facultyIdByEmail[stu.proctorEmail],
        ],
      );

      await pool.query(
        `INSERT INTO streaks (student_id, current_streak, longest_streak, freezes_left)
         VALUES ($1, 0, 0, 2)
         ON CONFLICT (student_id) DO NOTHING`,
        [userId],
      );
    }

    await pool.query('COMMIT');
    console.log('Seed completed cleanly: 2 departments, 4 students, 2 faculty/proctors, 2 admins.');
  } catch (err) {
    await pool.query('ROLLBACK');
    throw err;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seed };
