// Importe les cas d'éval saisis dans data/eval-cases.csv (colonne « requete »
// remplie). Rejouable : un cas déjà présent (même cible, même requête) est ignoré.
//   node --env-file=.env.local --import tsx scripts/importCases.ts --user 2 [--file chemin.csv]
// N'affiche que des compteurs (jamais requêtes ni URL : données intimes).
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { parseCsv } from '../src/eval/csv.js';
import { splitFor } from '../src/eval/split.js';

const argv = process.argv.slice(2);
const opt = (n: string) => {
  const i = argv.indexOf(n);
  return i !== -1 ? argv[i + 1] : undefined;
};
const user = Number(opt('--user'));
const file = opt('--file') ?? 'data/eval-cases.csv';
if (!Number.isInteger(user)) {
  console.error('Usage : importCases.ts --user <users.id> [--file <csv>]');
  process.exit(1);
}

// fatal : un fichier réenregistré dans un autre encodage échoue ici au lieu
// d'importer des requêtes aux accents cassés.
let text: string;
try {
  text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
} catch {
  console.error(`${file} n'est pas en UTF-8. Dans Excel, enregistre au format « CSV UTF-8 ».`);
  process.exit(1);
}

const [header, ...lines] = parseCsv(text);
const col = (name: string) => header?.findIndex((h) => h.trim().toLowerCase() === name) ?? -1;
const iUrl = col('url');
const iQuery = col('requete');
if (iUrl === -1 || iQuery === -1) {
  console.error('en-tête attendu : colonnes « url » et « requete »');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL!);
const count = { added: 0, already: 0, notCaptured: 0, dev: 0, test: 0 };
for (const line of lines) {
  const url = line[iUrl]?.trim();
  const query = line[iQuery]?.trim();
  if (!url || !query) continue;
  const split = splitFor(url);
  try {
    const r = await sql.query(
      `INSERT INTO eval_cases (user_id, query_text, target_url, split)
       SELECT $1, $2, $3, $4
        WHERE NOT EXISTS (SELECT 1 FROM eval_cases
                           WHERE user_id = $1 AND target_url = $3 AND query_text = $2)
       RETURNING id`,
      [user, query, url, split],
    );
    if (r.length === 0) {
      count.already++;
    } else {
      count.added++;
      count[split]++;
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/foreign key|eval_cases_target_fkey/i.test(msg)) count.notCaptured++;
    else throw e;
  }
}
console.log(
  `ajoutés : ${count.added} (dev ${count.dev}, test ${count.test}) · déjà présents : ${count.already} · cible absente de l'historique : ${count.notCaptured}`,
);
