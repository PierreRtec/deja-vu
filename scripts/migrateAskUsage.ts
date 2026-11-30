// Crée la table du plafond d'appels à l'agent (idempotent).
//   node --env-file=.env.local --import tsx scripts/migrateAskUsage.ts
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);
await sql.query(`CREATE TABLE IF NOT EXISTS ask_usage (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL,
  at      timestamptz NOT NULL DEFAULT now()
)`);
await sql.query('CREATE INDEX IF NOT EXISTS ask_usage_user_at_idx ON ask_usage (user_id, at)');
console.log('ask_usage prête');
