/**
 * Uniforge Starter Character Price Migration (0011):
 * Allows free starter characters (price >= 0) such as Byte (0 coins).
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE characters DROP CONSTRAINT IF EXISTS characters_price_check;
    ALTER TABLE characters
      ADD CONSTRAINT characters_price_check
      CHECK (price >= 0);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE characters DROP CONSTRAINT IF EXISTS characters_price_check;
    ALTER TABLE characters
      ADD CONSTRAINT characters_price_check
      CHECK (price > 0);
  `);
};
