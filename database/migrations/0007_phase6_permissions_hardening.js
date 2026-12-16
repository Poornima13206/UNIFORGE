/**
 * Phase 6 Launch Migration:
 * - Admin-assignable extra permissions on users (e.g. placement_cell, achievers_committee) without a new portal.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE users
      DROP COLUMN IF EXISTS permissions;
  `);
};
