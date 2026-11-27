import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);
const total = await sql.query('SELECT count(*)::int AS n FROM items');
console.log('total', total[0]?.n);
const byType = await sql.query('SELECT type, count(*)::int AS n FROM items GROUP BY type ORDER BY type');
for (const r of byType) console.log('type', r.type, r.n);
for (const term of ['muscle', 'sport', 'finance']) {
  const r = await sql.query(
    `SELECT count(*)::int AS n FROM items WHERE search_vector @@ websearch_to_tsquery('simple', $1)`,
    [term],
  );
  console.log('hits', term, r[0]?.n);
}
