/**
 * Repeatable Uniforge Rewards seed script:
 * - 5 curated characters aligned with the Character Store reference (Byte .. Cyber Guardian)
 * - 6 core achievement badges + milestone badges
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

const UNIFORGE_CHARACTERS = [
  {
    name: 'Byte',
    rarity: 'common',
    price: 0,
    minLevel: 1,
    assetKey: 'byte',
    description: 'The Beginner — Energetic starter coder building daily habits and fundamentals.',
  },
  {
    name: 'Code Ninja',
    rarity: 'rare',
    price: 200,
    minLevel: 1,
    assetKey: 'code-ninja',
    description: 'Stealthy problem solver slicing cleanly through arrays, strings, and algorithms.',
  },
  {
    name: 'Astro Coder',
    rarity: 'epic',
    price: 400,
    minLevel: 1,
    assetKey: 'astro-coder',
    description: 'Cosmic explorer conquering graphs, shortest paths, and dynamic trees.',
  },
  {
    name: 'Tech Wizard',
    rarity: 'epic',
    price: 700,
    minLevel: 1,
    assetKey: 'tech-wizard',
    description: 'Arcane specialist mastering dynamic programming, system architecture, and optimization.',
  },
  {
    name: 'Cyber Guardian',
    rarity: 'legendary',
    price: 1000,
    minLevel: 1,
    assetKey: 'cyber-guardian',
    description: 'Elite campus sentinel representing full-stack mastery, research, and hackathon leadership.',
  },
];

const UNIFORGE_BADGES = [
  {
    code: 'FIRST_COMMIT',
    name: 'First Commit',
    description: 'Recorded your first commit on a synced GitHub profile',
    criteriaType: 'github_commits',
    threshold: 1,
  },
  {
    code: 'DSA_CHAMPION',
    name: 'DSA Champion',
    description: 'Completed 10 or more DSA roadmap items',
    criteriaType: 'roadmap_completed',
    threshold: 10,
  },
  {
    code: 'STREAK_7',
    name: '7-Day Streak',
    description: 'Maintained a 7-day coding streak in IST',
    criteriaType: 'longest_streak',
    threshold: 7,
  },
  {
    code: 'QUIZ_MASTER',
    name: 'Quiz Master',
    description: 'Scored 80%+ on a quiz or completed 3+ core CS quizzes',
    criteriaType: 'quiz_mastery',
    threshold: 1,
  },
  {
    code: 'PROJECT_BUILDER',
    name: 'Project Builder',
    description: 'Completed an approved project or portfolio build',
    criteriaType: 'projects_completed',
    threshold: 1,
  },
  {
    code: 'HACKATHON_EXPLORER',
    name: 'Hackathon Explorer',
    description: 'Earned an approved or recorded hackathon participation',
    criteriaType: 'hackathons_participated',
    threshold: 1,
  },
];

async function seedPhase3() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');

  const pool = new Pool({ connectionString: databaseUrl });

  try {
    await pool.query('BEGIN');

    for (const c of UNIFORGE_CHARACTERS) {
      await pool.query(
        `INSERT INTO characters (name, rarity, price, min_level, asset_key, description, is_placeholder)
         SELECT $1::text, $2::text, $3::integer, $4::integer, $5::text, $6::text, FALSE
         WHERE NOT EXISTS (SELECT 1 FROM characters WHERE name = $1::text)`,
        [c.name, c.rarity, c.price, c.minLevel, c.assetKey, c.description],
      );
      await pool.query(
        `UPDATE characters
         SET rarity = $2, price = $3, min_level = $4, asset_key = $5, description = $6, is_placeholder = FALSE
         WHERE name = $1`,
        [c.name, c.rarity, c.price, c.minLevel, c.assetKey, c.description],
      );
    }

    for (const b of UNIFORGE_BADGES) {
      await pool.query(
        `INSERT INTO badges (code, name, description, criteria_type, threshold)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description,
               criteria_type = EXCLUDED.criteria_type,
               threshold = EXCLUDED.threshold`,
        [b.code, b.name, b.description, b.criteriaType, b.threshold],
      );
    }

    await pool.query('COMMIT');
    console.log('Uniforge rewards seed completed: 5 curated characters and 6 core badges.');
  } catch (err) {
    await pool.query('ROLLBACK');
    throw err;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seedPhase3().catch((err) => {
    console.error('Rewards seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seedPhase3, UNIFORGE_CHARACTERS, UNIFORGE_BADGES };
