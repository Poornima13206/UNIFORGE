/**
 * Repeatable Phase 3 seed script:
 * - 10 starter characters (common 100, rare 300, epic 600, legendary 1000; placeholder artwork)
 * - 6 starter badges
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

async function seedPhase3() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');

  const pool = new Pool({ connectionString: databaseUrl });

  const characters = [
    { name: 'Syntax Fox', rarity: 'common', price: 100, assetKey: 'placeholder-fox' },
    { name: 'Loop Owl', rarity: 'common', price: 100, assetKey: 'placeholder-owl' },
    { name: 'Bitwise Cat', rarity: 'common', price: 100, assetKey: 'placeholder-cat' },
    { name: 'Stack Panda', rarity: 'rare', price: 300, assetKey: 'placeholder-panda' },
    { name: 'Graph Falcon', rarity: 'rare', price: 300, assetKey: 'placeholder-falcon' },
    { name: 'Binary Badger', rarity: 'rare', price: 300, assetKey: 'placeholder-badger' },
    { name: 'Heap Wolf', rarity: 'epic', price: 600, assetKey: 'placeholder-wolf' },
    { name: 'Dynamic Stag', rarity: 'epic', price: 600, assetKey: 'placeholder-stag' },
    { name: 'Kernel Phoenix', rarity: 'legendary', price: 1000, assetKey: 'placeholder-phoenix' },
    { name: 'Lambda Dragon', rarity: 'legendary', price: 1000, assetKey: 'placeholder-dragon' },
  ];

  const badges = [
    { code: 'FIRST_SOLVE', name: 'First Blood', description: 'Solved your first coding problem', criteriaType: 'total_solved', threshold: 1 },
    { code: 'STREAK_7', name: 'Week Warrior', description: 'Maintained a 7-day coding streak', criteriaType: 'longest_streak', threshold: 7 },
    { code: 'STREAK_30', name: 'Monthly Ironman', description: 'Maintained a 30-day coding streak', criteriaType: 'longest_streak', threshold: 30 },
    { code: 'SOLVER_50', name: 'Half Century', description: 'Solved 50 coding problems', criteriaType: 'total_solved', threshold: 50 },
    { code: 'ROADMAP_10', name: 'Pathfinder', description: 'Completed 10 DSA roadmap items', criteriaType: 'roadmap_completed', threshold: 10 },
    { code: 'VERIFIED_CERT', name: 'Verified Achiever', description: 'Earned an approved certificate', criteriaType: 'approved_certs', threshold: 1 },
  ];

  try {
    await pool.query('BEGIN');

    for (const c of characters) {
      const exists = await pool.query(`SELECT id FROM characters WHERE name = $1`, [c.name]);
      if (exists.rows.length === 0) {
        await pool.query(
          `INSERT INTO characters (name, rarity, price, asset_key, is_placeholder)
           VALUES ($1, $2, $3, $4, TRUE)`,
          [c.name, c.rarity, c.price, c.assetKey],
        );
      }
    }

    for (const b of badges) {
      await pool.query(
        `INSERT INTO badges (code, name, description, criteria_type, threshold)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description`,
        [b.code, b.name, b.description, b.criteriaType, b.threshold],
      );
    }

    await pool.query('COMMIT');
    console.log('Phase 3 seed completed: 10 starter characters (placeholder) and 6 badges.');
  } catch (err) {
    await pool.query('ROLLBACK');
    throw err;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seedPhase3().catch((err) => {
    console.error('Phase 3 seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seedPhase3 };
