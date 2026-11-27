// Preuve de recherche full-text (compteurs seulement, aucun contenu affiché :
// l'historique de visionnage est intime, cf. spec §11).
// node --env-file=.env.local --import tsx scripts/proveSearch.ts
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);
const total = await sql.query('SELECT count(*)::int AS n FROM items');
console.log('total', total[0]?.n);
const byType = await sql.query(
  'SELECT type, count(*)::int AS n FROM items GROUP BY type ORDER BY type',
);
for (const r of byType) console.log('type', r.type, r.n);

// Termes groupés : chaque ligne teste une racine/accents via des variantes.
// Avec fr_unaccent, les variantes d'une même ligne doivent converger.
const groups: Record<string, string[]> = {
  muscle: ['muscle', 'muscles', 'musculation', 'muscu'],
  sport: ['sport', 'sportif', 'sportive'],
  sante: ['sante', 'santé'],
  entrainement: ['entrainement', 'entraînement', 'entrainer'],
  finance: ['finance', 'finances', 'financier'],
};

for (const [label, terms] of Object.entries(groups)) {
  const counts: string[] = [];
  for (const term of terms) {
    const r = await sql.query(
      `SELECT count(*)::int AS n FROM items
         WHERE search_vector @@ websearch_to_tsquery('fr_unaccent', $1)`,
      [term],
    );
    counts.push(`${term}=${r[0]?.n ?? 0}`);
  }
  console.log(label.padEnd(14), counts.join('  '));
}
