// Charge dans items des transcriptions locales (JSONL : { url, transcript }).
//   node --env-file=.env.local --import tsx scripts/loadTranscripts.ts --user 2 fichier.jsonl
// N'écrase jamais un transcript existant. N'affiche que des compteurs.
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const [flag, id, file] = process.argv.slice(2);
const user = Number(id);
if (flag !== '--user' || !Number.isInteger(user) || !file) {
  console.error('Usage : loadTranscripts.ts --user <users.id> <fichier.jsonl>');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL!);
const rows = readFileSync(file, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l) as { url: string; transcript: string });
for (const r of rows) {
  await sql.query(
    `UPDATE items SET transcript = COALESCE(transcript, NULLIF($3, '')), enriched_at = now()
      WHERE user_id = $1 AND url = $2`,
    [user, r.url, r.transcript],
  );
}
console.log(`lignes : ${rows.length} · avec paroles : ${rows.filter((r) => r.transcript).length}`);
