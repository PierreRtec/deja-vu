// Écrit ta liste de reels et posts vus dans data/eval-cases.csv (dossier ignoré
// par git : l'historique est intime) pour saisir des cas d'éval.
//   node --env-file=.env.local --import tsx scripts/exportReels.ts --user 2
//
// Volontairement SANS titre ni légende : tu ouvres le lien, tu reconnais la
// vidéo, puis tu écris la requête que tu aurais tapée de mémoire. Voir la
// légende te ferait reprendre ses mots et gonflerait le recall du plein texte.
// Remplis la colonne « requete » des lignes choisies, puis lance importCases.ts.
// Les cibles déjà enregistrées comme cas sont exclues.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { toCsv } from '../src/eval/csv.js';

const argv = process.argv.slice(2);
const i = argv.indexOf('--user');
const user = Number(i !== -1 ? argv[i + 1] : undefined);
const out = 'data/eval-cases.csv';
if (!Number.isInteger(user)) {
  console.error('Usage : exportReels.ts --user <users.id>');
  process.exit(1);
}
if (existsSync(out) && !argv.includes('--force')) {
  console.error(`${out} existe déjà (tes requêtes y sont peut-être). Importe-le, ou relance avec --force.`);
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL!);
const rows = (await sql.query(
  `SELECT to_char(watched_at AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS date, type, url
     FROM items i
    WHERE user_id = $1
      AND NOT EXISTS (SELECT 1 FROM eval_cases c WHERE c.user_id = i.user_id AND c.target_url = i.url)
    ORDER BY watched_at DESC NULLS LAST`,
  [user],
)) as { date: string | null; type: string; url: string }[];

mkdirSync('data', { recursive: true });
writeFileSync(
  out,
  toCsv([['date', 'type', 'url', 'requete'], ...rows.map((r) => [r.date ?? '', r.type, r.url, ''])]),
);
console.log(`${rows.length} lignes écrites dans ${out}`);
