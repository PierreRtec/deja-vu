// Mesure recall@k sur les cas d'éval stockés.
//   node --env-file=.env.local --import tsx scripts/evalRecall.ts                 # baseline full-text
//   node --env-file=.env.local --import tsx scripts/evalRecall.ts --agent         # agent (Sonnet)
//   node --env-file=.env.local --import tsx scripts/evalRecall.ts --agent --model haiku
//   --user <users.id> obligatoire   ... --write   (persiste found_rank)
//   --split dev (défaut) | test | all. On règle l'agent sur dev ; le chiffre
//   publié se mesure sur test, sans avoir rien réglé dessus.
// N'affiche que des agrégats et des ids (jamais requêtes ni URL : données intimes).
import { neon } from '@neondatabase/serverless';
import { evalRecall, type EvalCase } from '../src/eval/recall.js';
import { rawRetriever, agentRetriever, normalizeUrl } from '../src/eval/retrievers.js';
import { MODELS } from '../src/agent/dejaVu.js';

const argv = process.argv.slice(2);
const opt = (n: string) => {
  const i = argv.indexOf(n);
  return i !== -1 ? argv[i + 1] : undefined;
};
const useAgent = argv.includes('--agent');
const write = argv.includes('--write');
// Le recall se mesure par utilisateur : la recherche est scopée à son historique.
const user = Number(opt('--user'));
if (!Number.isInteger(user)) {
  console.error('Usage : evalRecall.ts --user <users.id> [--agent] [--model haiku] [--write]');
  process.exit(1);
}
const split = opt('--split') ?? 'dev';
if (!['dev', 'test', 'all'].includes(split)) {
  console.error('--split attend dev, test ou all');
  process.exit(1);
}
const modelName = opt('--model') ?? 'sonnet';
const model = (MODELS as Record<string, string>)[modelName] ?? modelName;

const sql = neon(process.env.DATABASE_URL!);
const rows = await sql.query(
  `SELECT id, query_text, target_url FROM eval_cases
    WHERE user_id = $1 AND ($2 = 'all' OR split = $2) ORDER BY id`,
  [user, split],
);

const cases: EvalCase[] = rows.map((r) => ({
  id: r.id as number,
  queryText: r.query_text as string,
  targetUrl: normalizeUrl(r.target_url as string),
}));

if (cases.length === 0) {
  console.log(`aucun cas d'éval dans le lot ${split}. Saisis-en avec exportReels.ts puis importCases.ts.`);
  process.exit(0);
}

const ks = [1, 3, 5, 10];
const retriever = useAgent ? agentRetriever(user, model) : rawRetriever(sql, user);
const { results, reports } = await evalRecall(cases, retriever, ks, useAgent ? 5 : 1);

console.log(`retriever : ${useAgent ? `agent (${model})` : 'full-text nu (baseline)'}`);
console.log(`lot       : ${split}`);
console.log(`cas       : ${cases.length}`);
for (const rep of reports) {
  console.log(`recall@${rep.k}`.padEnd(11), `${(rep.recall * 100).toFixed(0)}%`.padStart(4), `(${rep.hits}/${rep.total})`);
}
console.log(`hors top-${Math.max(...ks)} :`, results.filter((r) => r.rank === null).length);

if (write) {
  for (const r of results) {
    await sql.query('UPDATE eval_cases SET found_rank = $1 WHERE id = $2', [r.rank, r.id]);
  }
  console.log('found_rank persisté');
}
