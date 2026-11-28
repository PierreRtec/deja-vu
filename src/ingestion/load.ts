import { pathToFileURL } from 'node:url';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { parseExport } from './parseExport';
import { dedupeByUrl, type DedupedItem } from './dedupe';

const BATCH_SIZE = 100;

// seen_count = GREATEST : monotone, donc rejouer le même export ne gonfle pas le compteur.
// search_vector (colonne générée) n'est jamais touchée.
const UPSERT = `
INSERT INTO items (url, type, watched_at, title, caption, first_seen, last_seen, seen_count)
SELECT * FROM unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[], $5::text[], $6::timestamptz[], $7::timestamptz[], $8::int[])
ON CONFLICT (url) DO UPDATE SET
  type = EXCLUDED.type,
  watched_at = EXCLUDED.watched_at,
  title = COALESCE(EXCLUDED.title, items.title),
  caption = COALESCE(EXCLUDED.caption, items.caption),
  first_seen = LEAST(items.first_seen, EXCLUDED.first_seen),
  last_seen = GREATEST(items.last_seen, EXCLUDED.last_seen),
  seen_count = GREATEST(items.seen_count, EXCLUDED.seen_count)`;

export type Sql = NeonQueryFunction<false, false>;

/** Upsert idempotent par lots, partagé par loadZips (CLI) et ingestFromDrive (cron). */
export async function upsertItems(sql: Sql, items: DedupedItem[]): Promise<number> {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const b = items.slice(i, i + BATCH_SIZE);
    await sql.query(UPSERT, [
      b.map((x) => x.url),
      b.map((x) => x.type),
      b.map((x) => x.watchedAt.toISOString()),
      b.map((x) => x.title ?? null),
      b.map((x) => x.caption ?? null),
      b.map((x) => x.firstSeen.toISOString()),
      b.map((x) => x.lastSeen.toISOString()),
      b.map((x) => x.seenCount),
    ]);
  }
  return items.length;
}

export async function loadZips(zipPaths: string[], databaseUrl: string): Promise<number> {
  const sql = neon(databaseUrl);
  const items = dedupeByUrl(zipPaths.flatMap((p) => parseExport(p)));
  return upsertItems(sql, items);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const zips = process.argv.slice(2);
  if (!zips.length || !process.env.DATABASE_URL) {
    console.error('usage: node --env-file=.env.local --import tsx src/ingestion/load.ts <zip...>');
    process.exit(1);
  }
  const n = await loadZips(zips, process.env.DATABASE_URL);
  console.log(`upserted ${n} deduped items`);
}
