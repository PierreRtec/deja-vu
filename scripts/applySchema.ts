// Applique db/schema.sql. Idempotent : peut tourner à chaque déploiement.
//   node --env-file=.env.local --import tsx scripts/applySchema.ts
// Lancé aussi par `npm run vercel-build` : sur Vercel, la base est prête dès le
// premier déploiement. Sans DATABASE_URL (CI, build local), il ne fait rien.
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

// Erreurs « l'objet existe déjà » : attendues quand le schéma est réappliqué.
const ALREADY_EXISTS = new Set(['42710', '42P07', '42P06', '42723']);

if (!process.env.DATABASE_URL) {
  console.log('schema: DATABASE_URL absent, rien à appliquer');
  process.exit(0);
}

const sql = neon(process.env.DATABASE_URL);
const ddl = readFileSync('db/schema.sql', 'utf8')
  .split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join('\n');
const statements = ddl
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean);

// CREATE TEXT SEARCH CONFIGURATION n'a pas de IF NOT EXISTS, et un doublon
// remonte en violation d'unicité du catalogue (23505), pas en « existe déjà ».
// On vérifie donc l'existence avant, plutôt que d'ignorer tous les 23505.
async function tsConfigExists(name: string): Promise<boolean> {
  const rows = await sql.query('SELECT 1 FROM pg_ts_config WHERE cfgname = $1', [name]);
  return rows.length > 0;
}

let applied = 0;
let skipped = 0;
for (const s of statements) {
  const ts = /^CREATE TEXT SEARCH CONFIGURATION\s+(\w+)/i.exec(s);
  if (ts?.[1] && (await tsConfigExists(ts[1]))) {
    skipped++;
    continue;
  }
  try {
    await sql.query(s);
    applied++;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code && ALREADY_EXISTS.has(code)) {
      skipped++;
      continue;
    }
    throw e;
  }
}
console.log(`schema: ${applied} instructions exécutées, ${skipped} ignorées (déjà en place)`);
