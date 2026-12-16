// Charge dans items le résultat d'un run Apify tubetext/instagram-reels-transcript
// (créateur, texte à l'écran, transcript ou paroles), par code court du reel.
//   node --env-file=.env.local --import tsx scripts/loadEnrichment.ts --user 2 --dataset <datasetId>
// Lecture du dataset par son ID (accès public du run). N'affiche que des compteurs.
import { neon } from '@neondatabase/serverless';
import { shortcode } from '../src/eval/swipes.js';

const argv = process.argv.slice(2);
const opt = (n: string) => {
  const i = argv.indexOf(n);
  return i !== -1 ? argv[i + 1] : undefined;
};
const user = Number(opt('--user'));
const dataset = opt('--dataset');
if (!Number.isInteger(user) || !dataset || !/^[A-Za-z0-9]+$/.test(dataset)) {
  console.error('Usage : loadEnrichment.ts --user <users.id> --dataset <datasetId>');
  process.exit(1);
}

interface Row {
  input?: string;
  shortcode?: string | null;
  status?: string;
  ownerUsername?: string | null;
  onScreenText?: string | null;
  transcript?: string | null;
  lyrics?: string | null;
}

const rows: Row[] = [];
for (let offset = 0; ; offset += 500) {
  const res = await fetch(
    `https://api.apify.com/v2/datasets/${dataset}/items?clean=true&format=json&limit=500&offset=${offset}`,
  );
  if (!res.ok) throw new Error(`Apify a répondu ${res.status}`);
  const page = (await res.json()) as Row[];
  rows.push(...page);
  if (page.length < 500) break;
}

const sql = neon(process.env.DATABASE_URL!);
const items = (await sql.query('SELECT url FROM items WHERE user_id = $1', [user])) as { url: string }[];
const byCode = new Map<string, string>();
for (const { url } of items) {
  const code = shortcode(url);
  if (code) byCode.set(code, url);
}

const count = { updated: 0, noData: 0, unmatched: 0 };
for (const r of rows) {
  const code = r.shortcode ?? (r.input ? shortcode(r.input) : null);
  const url = code ? byCode.get(code) : undefined;
  if (!url) {
    count.unmatched++;
    continue;
  }
  // Les paroles d'une chanson ne décrivent pas le reel : seule la parole compte.
  const transcript = r.transcript?.trim() || null;
  const onScreen = r.onScreenText?.trim() || null;
  const owner = r.ownerUsername?.trim() || null;
  if (!transcript && !onScreen && !owner) {
    count.noData++;
    continue;
  }
  await sql.query(
    `UPDATE items SET owner_username = COALESCE($3, owner_username), on_screen_text = $4, transcript = $5, enriched_at = now()
      WHERE user_id = $1 AND url = $2`,
    [user, url, owner, onScreen, transcript],
  );
  count.updated++;
}
console.log(
  `lignes Apify : ${rows.length} · items enrichis : ${count.updated} · sans données : ${count.noData} · non rattachées : ${count.unmatched}`,
);
