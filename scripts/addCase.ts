// Enregistre un cas d'éval recall@k AU MOMENT où tu perds un reel (spec §9) :
// la requête spontanée + l'URL de la cible, avant de savoir si l'outil la retrouve.
//   node --env-file=.env.local --import tsx scripts/addCase.ts \
//     --user 2 --target https://www.instagram.com/reel/XXXX/ "le reel sport sur ..."
// --user = users.id. La cible DOIT déjà être dans SON historique (FK
// (user_id, target_url) -> items) : sinon elle n'a pas été captée pour lui.
import { neon } from '@neondatabase/serverless';
import { splitFor } from '../src/eval/split.js';

const argv = process.argv.slice(2);
const take = (n: string) => {
  const i = argv.indexOf(n);
  if (i === -1) return undefined;
  const v = argv[i + 1];
  argv.splice(i, 2);
  return v;
};
const user = Number(take('--user'));
const target = take('--target');
const query = argv.join(' ').trim();

if (!Number.isInteger(user) || !target || !query) {
  console.error('Usage : addCase.ts --user <id> --target <url> "<requête floue>"');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL!);
try {
  const r = await sql.query(
    'INSERT INTO eval_cases (user_id, query_text, target_url, split) VALUES ($1, $2, $3, $4) RETURNING id',
    [user, query, target, splitFor(target)],
  );
  console.log(`cas enregistré (id ${r[0]?.id}, lot ${splitFor(target)}) pour ${user}`);
} catch (e) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/foreign key|eval_cases_target_fkey/i.test(msg)) {
    console.error(
      "cible absente de la base : ce reel n'a pas (encore) été capté, impossible d'en faire un cas.",
    );
    process.exit(2);
  }
  throw e;
}
