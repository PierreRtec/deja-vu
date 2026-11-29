// Migration multi-utilisateur : chaque item appartient à un utilisateur.
// Avant : PK items(url), donc tout compte connecté voyait l'historique de tous.
// Après : PK items(user_id, url), recherche et ingestion filtrées par user_id.
//   node --env-file=.env.local --import tsx scripts/migrateUserScope.ts --owner 2
// --owner : id (table users) du propriétaire des items existants.
// Idempotent : ne refait rien si la colonne user_id existe déjà.
import { neon } from '@neondatabase/serverless';

const argv = process.argv.slice(2);
const i = argv.indexOf('--owner');
const owner = i !== -1 ? Number(argv[i + 1]) : NaN;
if (!Number.isInteger(owner)) {
  console.error('Usage : migrateUserScope.ts --owner <users.id des items existants>');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL!);

const has = await sql.query(
  `SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'user_id'`,
);
if (has.length) {
  console.log('déjà migré (items.user_id existe), rien à faire');
  process.exit(0);
}

const user = await sql.query('SELECT 1 FROM users WHERE id = $1', [owner]);
if (!user.length) {
  console.error(`aucun utilisateur ${owner} dans users`);
  process.exit(1);
}

const count = async (q: string, p: unknown[] = []) =>
  ((await sql.query(q, p))[0]?.n as number | undefined) ?? 0;

const casesCount = await count('SELECT count(*)::int AS n FROM eval_cases');

// Une seule transaction : soit tout passe, soit rien ne change.
// Les DDL n'acceptent pas de paramètres liés : `owner` (entier validé plus haut)
// est inliné en littéral.
await sql.transaction([
  sql.query('CREATE TABLE IF NOT EXISTS items_backup_2911 AS TABLE items'),
  sql.query('ALTER TABLE eval_cases DROP CONSTRAINT IF EXISTS eval_cases_target_url_fkey'),
  sql.query('ALTER TABLE items ADD COLUMN user_id integer'),
  sql.query('UPDATE items SET user_id = $1', [owner]),
  sql.query('ALTER TABLE items ALTER COLUMN user_id SET NOT NULL'),
  sql.query('ALTER TABLE items DROP CONSTRAINT items_pkey'),
  sql.query('ALTER TABLE items ADD PRIMARY KEY (user_id, url)'),
  // eval_cases.user_id passe de text à integer (users.id). Les anciens cas
  // éventuels (user_id texte, ex. "pierre") sont rattachés au propriétaire.
  sql.query(
    `ALTER TABLE eval_cases ALTER COLUMN user_id TYPE integer
       USING (CASE WHEN user_id ~ '^[0-9]+$' THEN user_id::integer ELSE ${owner} END)`,
  ),
  sql.query(
    `ALTER TABLE eval_cases ADD CONSTRAINT eval_cases_target_fkey
       FOREIGN KEY (user_id, target_url) REFERENCES items (user_id, url) ON DELETE CASCADE`,
  ),
]);

const n = await count('SELECT count(*)::int AS n FROM items WHERE user_id = $1', [owner]);
const b = await count('SELECT count(*)::int AS n FROM items_backup_2911');
console.log(`migré : ${n} items rattachés à l'utilisateur ${owner} (sauvegarde : ${b} lignes), ${casesCount} cas d'éval`);
