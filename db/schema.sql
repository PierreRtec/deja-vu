-- Déjà Vu : schéma V1.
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

-- Un item appartient à un utilisateur (users.id) : le même reel vu par deux
-- personnes donne deux lignes. Toute recherche filtre sur user_id.
CREATE TABLE IF NOT EXISTS items (
  user_id      integer NOT NULL,
  url          text NOT NULL,
  type         text NOT NULL CHECK (type IN ('reel', 'post')),
  watched_at   timestamptz,
  title        text,
  caption      text,
  first_seen   timestamptz,
  last_seen    timestamptz,
  seen_count   int NOT NULL DEFAULT 1,
  -- Enrichissement (scripts/loadEnrichment.ts) : absent de l'export Meta.
  owner_username text,
  owner_name     text,
  hashtags       text,
  on_screen_text text,
  transcript     text,
  enriched_at    timestamptz,
  -- Poids : légende et créateur (A) > texte à l'écran (B) > paroles (C).
  -- Une base créée avant l'enrichissement passe par scripts/migrateEnrichment.ts.
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('fr_unaccent', coalesce(title, '') || ' ' || coalesce(caption, '')), 'A') ||
    setweight(to_tsvector('fr_unaccent', coalesce(translate(owner_username, '._', '  '), '') || ' ' || coalesce(owner_username, '')), 'A') ||
    setweight(to_tsvector('fr_unaccent', coalesce(owner_name, '') || ' ' || coalesce(hashtags, '')), 'A') ||
    setweight(to_tsvector('fr_unaccent', coalesce(on_screen_text, '')), 'B') ||
    setweight(to_tsvector('fr_unaccent', coalesce(transcript, '')), 'C')
  ) STORED,
  PRIMARY KEY (user_id, url)
);

CREATE INDEX IF NOT EXISTS items_search_vector_idx ON items USING GIN (search_vector);

-- Bases créées avant l'enrichissement : la recherche lit ces colonnes, elles
-- doivent exister même avant scripts/migrateEnrichment.ts.
ALTER TABLE items ADD COLUMN IF NOT EXISTS owner_username text;
ALTER TABLE items ADD COLUMN IF NOT EXISTS owner_name text;
ALTER TABLE items ADD COLUMN IF NOT EXISTS hashtags text;
ALTER TABLE items ADD COLUMN IF NOT EXISTS on_screen_text text;
ALTER TABLE items ADD COLUMN IF NOT EXISTS transcript text;
ALTER TABLE items ADD COLUMN IF NOT EXISTS enriched_at timestamptz;

-- Fiche d'un créateur vu par l'utilisateur (src/agent/creators.ts).
CREATE TABLE IF NOT EXISTS creator_profiles (
  user_id     integer NOT NULL,
  username    text NOT NULL,
  name        text,
  summary     text,
  keywords    text,
  items_count int NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('fr_unaccent', coalesce(translate(username, '._', '  '), '') || ' ' || username || ' ' || coalesce(name, '')), 'A') ||
    setweight(to_tsvector('fr_unaccent', coalesce(summary, '') || ' ' || coalesce(keywords, '')), 'B')
  ) STORED,
  PRIMARY KEY (user_id, username)
);

-- Cas d'éval recall@k (spec §9). (user_id, target_url) référence items : on ne
-- peut enregistrer un cas que si la cible est réellement captée POUR CET
-- utilisateur (intégrité du KPI).
-- found_rank : position 1-indexée de la cible au dernier run, NULL si non trouvée.
CREATE TABLE IF NOT EXISTS eval_cases (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    integer NOT NULL,
  query_text text NOT NULL,
  target_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  found_rank int,
  CONSTRAINT eval_cases_target_fkey FOREIGN KEY (user_id, target_url)
    REFERENCES items (user_id, url) ON DELETE CASCADE
);

-- Lot du cas (src/eval/split.ts) : on règle l'agent sur « dev », le recall@k
-- publié se mesure sur « test ». Ajouté après coup, d'où l'ALTER.
ALTER TABLE eval_cases
  ADD COLUMN IF NOT EXISTS split text NOT NULL DEFAULT 'test' CHECK (split IN ('dev', 'test'));

-- Tri de /eval : chaque item présenté reçoit « keep » (devient un cas, la
-- requête va dans eval_cases) ou « skip » (pas intéressant). Sert à ne plus
-- reproposer un item déjà trié.
CREATE TABLE IF NOT EXISTS eval_swipes (
  user_id integer NOT NULL,
  url     text NOT NULL,
  verdict text NOT NULL CHECK (verdict IN ('keep', 'skip')),
  at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, url),
  CONSTRAINT eval_swipes_item_fkey FOREIGN KEY (user_id, url)
    REFERENCES items (user_id, url) ON DELETE CASCADE
);

-- Tables Auth.js (adapter @auth/neon-adapter). Schéma officiel de la doc Auth.js.
-- accounts porte le refresh_token Google utilisé par le cron d'ingestion Drive.
CREATE TABLE IF NOT EXISTS verification_token (
  identifier TEXT NOT NULL,
  expires TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL,
  PRIMARY KEY (identifier, token)
);

CREATE TABLE IF NOT EXISTS accounts (
  id SERIAL,
  "userId" INTEGER NOT NULL,
  type VARCHAR(255) NOT NULL,
  provider VARCHAR(255) NOT NULL,
  "providerAccountId" VARCHAR(255) NOT NULL,
  refresh_token TEXT,
  access_token TEXT,
  expires_at BIGINT,
  id_token TEXT,
  scope TEXT,
  session_state TEXT,
  token_type TEXT,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id SERIAL,
  "userId" INTEGER NOT NULL,
  expires TIMESTAMPTZ NOT NULL,
  "sessionToken" VARCHAR(255) NOT NULL,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL,
  name VARCHAR(255),
  email VARCHAR(255),
  "emailVerified" TIMESTAMPTZ,
  image TEXT,
  PRIMARY KEY (id)
);

-- Plafond d'appels à l'agent par utilisateur (24 h glissantes, voir src/agent/usage.ts).
CREATE TABLE IF NOT EXISTS ask_usage (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL,
  at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ask_usage_user_at_idx ON ask_usage (user_id, at);
