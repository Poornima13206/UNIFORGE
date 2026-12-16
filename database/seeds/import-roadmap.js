/**
 * Idempotent CSV importer for Striver's SDE Sheet DSA Roadmap (OPEN-011).
 * Attribution: "Based on Striver's sheet (takeuforward)"
 */
const fs = require('node:fs');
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

function extractLeetCodeSlug(link) {
  const match = link.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : null;
}

async function importRoadmap(csvPath = path.resolve(__dirname, 'striver_sde_sheet.csv')) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');

  const content = fs.readFileSync(csvPath, 'utf8');
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const pool = new Pool({ connectionString: databaseUrl });
  let imported = 0;

  try {
    await pool.query('BEGIN');
    for (let i = 1; i < lines.length; i++) {
      const [topic, orderStr, title, link, difficulty, platform] = lines[i].split(',').map((s) => s.trim());
      const slug = platform === 'leetcode' ? extractLeetCodeSlug(link) : null;

      await pool.query(
        `INSERT INTO roadmap_items (track, topic, item_order, problem_title, problem_slug, link, difficulty, source_platform)
         VALUES ('dsa_sde', $1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (track, item_order, problem_title)
         DO UPDATE SET topic = EXCLUDED.topic,
                       problem_slug = EXCLUDED.problem_slug,
                       link = EXCLUDED.link,
                       difficulty = EXCLUDED.difficulty,
                       source_platform = EXCLUDED.source_platform`,
        [topic, Number(orderStr), title, slug, link, difficulty, platform],
      );
      imported += 1;
    }
    await pool.query('COMMIT');
    console.log(`Roadmap import complete: ${imported} items processed.`);
  } catch (err) {
    await pool.query('ROLLBACK');
    throw err;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  importRoadmap().catch((err) => {
    console.error('Roadmap import failed:', err);
    process.exit(1);
  });
}

module.exports = { importRoadmap };
