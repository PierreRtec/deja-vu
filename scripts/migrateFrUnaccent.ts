// Migration : passe la recherche full-text de 'simple' à 'fr_unaccent'
// (unaccent + french_stem). Idempotent, sûr à relancer.
// node --env-file=.env.local --import tsx scripts/migrateFrUnaccent.ts
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

await sql.query('CREATE EXTENSION IF NOT EXISTS unaccent');

const existing = await sql.query(
  `SELECT 1 FROM pg_ts_config WHERE cfgname = 'fr_unaccent'`,
);
if (existing.length === 0) {
  await sql.query(`CREATE TEXT SEARCH CONFIGURATION fr_unaccent ( COPY = french )`);
  await sql.query(
    `ALTER TEXT SEARCH CONFIGURATION fr_unaccent
       ALTER MAPPING FOR hword, hword_part, word WITH unaccent, french_stem`,
  );
  console.log('config fr_unaccent créée');
} else {
  console.log('config fr_unaccent déjà présente');
}

// On ne peut pas ALTER l'expression d'une colonne générée en place :
// on la supprime et on la recrée. first_seen / last_seen / title / caption
// restent intacts, le vecteur est recalculé au STORED.
await sql.query('DROP INDEX IF EXISTS items_search_vector_idx');
await sql.query('ALTER TABLE items DROP COLUMN IF EXISTS search_vector');
await sql.query(
  `ALTER TABLE items ADD COLUMN search_vector tsvector
     GENERATED ALWAYS AS (
       to_tsvector('fr_unaccent', coalesce(title, '') || ' ' || coalesce(caption, ''))
     ) STORED`,
);
await sql.query('CREATE INDEX items_search_vector_idx ON items USING GIN (search_vector)');
console.log('colonne search_vector régénérée avec fr_unaccent');
