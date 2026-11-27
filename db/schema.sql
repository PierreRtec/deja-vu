-- Déjà Vu : schéma V1.
-- NOTE : les tables Auth.js (adapter DB, pour persister le refresh_token Google
-- utilisé par le cron d'ingestion) seront ajoutées séparément.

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
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(caption, ''))
  ) STORED
);

CREATE INDEX IF NOT EXISTS items_search_vector_idx ON items USING GIN (search_vector);
