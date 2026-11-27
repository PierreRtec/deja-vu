-- Déjà Vu : schéma V1.
-- NOTE : les tables Auth.js (adapter DB, pour persister le refresh_token Google
-- utilisé par le cron d'ingestion) seront ajoutées séparément.
-- applySchema.ts découpe ce fichier sur ';' : garder un statement par ';',
-- pas de bloc DO $$...$$ ni de corps de fonction (leurs ';' internes seraient coupés).

CREATE EXTENSION IF NOT EXISTS unaccent;

-- Config de recherche FR + accents : retrait des accents (unaccent) puis
-- racinisation française (french_stem). Utilisable dans une colonne générée
-- car to_tsvector('fr_unaccent', ...) reste IMMUTABLE (config en constante),
-- là où un appel direct à unaccent() (STABLE) ne le serait pas.
CREATE TEXT SEARCH CONFIGURATION fr_unaccent ( COPY = french );

ALTER TEXT SEARCH CONFIGURATION fr_unaccent
  ALTER MAPPING FOR hword, hword_part, word WITH unaccent, french_stem;

CREATE TABLE IF NOT EXISTS items (
  url          text PRIMARY KEY,
  type         text NOT NULL CHECK (type IN ('reel', 'post')),
  watched_at   timestamptz,
  title        text,
  caption      text,
  first_seen   timestamptz,
  last_seen    timestamptz,
  seen_count   int NOT NULL DEFAULT 1,
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('fr_unaccent', coalesce(title, '') || ' ' || coalesce(caption, ''))
  ) STORED
);

CREATE INDEX IF NOT EXISTS items_search_vector_idx ON items USING GIN (search_vector);
