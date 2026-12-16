/**
 * Add external_user_id on external_accounts and enforce per-platform uniqueness
 * so one GitHub account (ID) cannot be linked by two different students.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE external_accounts
      ADD COLUMN IF NOT EXISTS external_user_id TEXT;

    CREATE UNIQUE INDEX IF NOT EXISTS uq_external_accounts_platform_external_user_id
      ON external_accounts (platform, external_user_id)
      WHERE external_user_id IS NOT NULL;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS uq_external_accounts_platform_external_user_id;
    ALTER TABLE external_accounts DROP COLUMN IF EXISTS external_user_id;
  `);
};
