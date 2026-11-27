// Essai live de l'agent. Nécessite ANTHROPIC_API_KEY dans .env.local.
//   node --env-file=.env.local --import tsx scripts/ask.ts "ma requête floue"
//   node --env-file=.env.local --import tsx scripts/ask.ts --model haiku "..."
import { askDejaVu, MODELS } from '../src/agent/dejaVu.js';

const argv = process.argv.slice(2);
let model: string = MODELS.sonnet;
const idx = argv.indexOf('--model');
if (idx !== -1) {
  const name = argv[idx + 1];
  model = (MODELS as Record<string, string>)[name ?? ''] ?? name ?? model;
  argv.splice(idx, 2);
}
const query = argv.join(' ').trim();
if (!query) {
  console.error('Usage : ask.ts [--model sonnet|haiku] "requête"');
  process.exit(1);
}

const t0 = Date.now();
const r = await askDejaVu({ query, model });
const ms = Date.now() - t0;

console.log('\n=== Réponse ===\n');
console.log(r.answer);
console.log('\n=== Trace ===');
console.log('modèle   ', r.model);
console.log('étapes   ', r.steps);
console.log('recherches', r.searchCalls.map((c) => `${c.terms}(${c.hits})`).join(' | '));
console.log('tokens   ', `in=${r.inputTokens} out=${r.outputTokens}`);
console.log('latence  ', `${ms} ms`);
