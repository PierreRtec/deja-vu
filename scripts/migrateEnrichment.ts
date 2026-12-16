// Migration : ajoute l'enrichissement des reels (créateur, texte à l'écran,
// transcript) et les fait entrer dans la recherche plein texte, avec un poids :
// légende et créateur (A) > texte à l'écran (B) > paroles (C).
// Idempotent, sûr à relancer.
//   node --env-file=.env.local --import tsx scripts/migrateEnrichment.ts
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

await sql.query('ALTER TABLE items ADD COLUMN IF NOT EXISTS owner_username text');
await sql.query('ALTER TABLE items ADD COLUMN IF NOT EXISTS owner_name text');
await sql.query('ALTER TABLE items ADD COLUMN IF NOT EXISTS hashtags text');
await sql.query('ALTER TABLE items ADD COLUMN IF NOT EXISTS on_screen_text text');
await sql.query('ALTER TABLE items ADD COLUMN IF NOT EXISTS transcript text');
await sql.query('ALTER TABLE items ADD COLUMN IF NOT EXISTS enriched_at timestamptz');

// Une colonne générée ne se modifie pas en place : on la recrée.
await sql.query('DROP INDEX IF EXISTS items_search_vector_idx');
await sql.query('ALTER TABLE items DROP COLUMN IF EXISTS search_vector');
await sql.query(
  `ALTER TABLE items ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (
     setweight(to_tsvector('fr_unaccent', coalesce(title, '') || ' ' || coalesce(caption, '')), 'A') ||
     setweight(to_tsvector('fr_unaccent', coalesce(translate(owner_username, '._', '  '), '') || ' ' || coalesce(owner_username, '')), 'A') ||
     setweight(to_tsvector('fr_unaccent', coalesce(owner_name, '') || ' ' || coalesce(hashtags, '')), 'A') ||
     setweight(to_tsvector('fr_unaccent', coalesce(on_screen_text, '')), 'B') ||
     setweight(to_tsvector('fr_unaccent', coalesce(transcript, '')), 'C')
   ) STORED`,
);
await sql.query('CREATE INDEX items_search_vector_idx ON items USING GIN (search_vector)');
console.log('colonnes d’enrichissement en place, search_vector régénéré');
