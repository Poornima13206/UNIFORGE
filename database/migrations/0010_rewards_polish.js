/**
 * Uniforge Rewards Polish Migration (0010):
 * - Allows 'hackathon', 'workshop', 'department_contribution' certificate categories cleanly
 * - Adds leaderboard equipped-character lookup index
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE certificates DROP CONSTRAINT IF EXISTS certificates_category_check;
    ALTER TABLE certificates
      ADD CONSTRAINT certificates_category_check
      CHECK (category IN (
        'technical', 'sports', 'cultural', 'research', 'internship',
        'hackathon', 'workshop', 'department_contribution'
      ));

    CREATE INDEX IF NOT EXISTS idx_student_characters_equipped
      ON student_characters (student_id, is_equipped)
      WHERE is_equipped = TRUE;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_student_characters_equipped;
    ALTER TABLE certificates DROP CONSTRAINT IF EXISTS certificates_category_check;
    ALTER TABLE certificates
      ADD CONSTRAINT certificates_category_check
      CHECK (category IN ('technical', 'sports', 'cultural', 'research', 'internship'));
  `);
};
