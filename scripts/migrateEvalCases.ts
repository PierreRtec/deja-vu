// Crée la table eval_cases sur une base existante. Idempotent.
//   node --env-file=.env.local --import tsx scripts/migrateEvalCases.ts
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);
await sql.query(`
  CREATE TABLE IF NOT EXISTS eval_cases (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    text NOT NULL,
    query_text text NOT NULL,
    target_url text NOT NULL REFERENCES items(url) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    found_rank int
  )
`);
console.log('table eval_cases prête');
