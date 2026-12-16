import { pathToFileURL } from 'node:url';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { parseExport } from './parseExport';
import { dedupeByUrl, type DedupedItem } from './dedupe';

const BATCH_SIZE = 100;

// seen_count = GREATEST : monotone, donc rejouer le même export ne gonfle pas le compteur.
// search_vector (colonne générée) n'est jamais touchée.
// Chaque item appartient à un utilisateur : PK (user_id, url).
const UPSERT = `
INSERT INTO items (user_id, url, type, watched_at, title, caption, first_seen, last_seen, seen_count, owner_username, owner_name, hashtags)
SELECT $12::int, * FROM unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[], $5::text[], $6::timestamptz[], $7::timestamptz[], $8::int[], $9::text[], $10::text[], $11::text[])
ON CONFLICT (user_id, url) DO UPDATE SET
  type = EXCLUDED.type,
  watched_at = EXCLUDED.watched_at,
  title = COALESCE(EXCLUDED.title, items.title),
  caption = COALESCE(EXCLUDED.caption, items.caption),
  owner_username = COALESCE(EXCLUDED.owner_username, items.owner_username),
  owner_name = COALESCE(EXCLUDED.owner_name, items.owner_name),
  hashtags = COALESCE(EXCLUDED.hashtags, items.hashtags),
  first_seen = LEAST(items.first_seen, EXCLUDED.first_seen),
  last_seen = GREATEST(items.last_seen, EXCLUDED.last_seen),
  seen_count = GREATEST(items.seen_count, EXCLUDED.seen_count)`;

export type Sql = NeonQueryFunction<false, false>;

/** Upsert idempotent par lots, partagé par loadZips (CLI) et ingestFromDrive (cron). */
export async function upsertItems(
  sql: Sql,
  userId: number,
  items: DedupedItem[],
): Promise<number> {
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
      b.map((x) => x.ownerUsername ?? null),
      b.map((x) => x.ownerName ?? null),
      b.map((x) => x.hashtags ?? null),
      userId,
    ]);
  }
  return items.length;
}

export async function loadZips(
  zipPaths: string[],
  databaseUrl: string,
  userId: number,
): Promise<number> {
  const sql = neon(databaseUrl);
  const items = dedupeByUrl(zipPaths.flatMap((p) => parseExport(p)));
  return upsertItems(sql, userId, items);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const u = args.indexOf('--user');
  const userId = u !== -1 ? Number(args[u + 1]) : NaN;
  if (u !== -1) args.splice(u, 2);
  if (!args.length || !Number.isInteger(userId) || !process.env.DATABASE_URL) {
    console.error(
      'usage: node --env-file=.env.local --import tsx src/ingestion/load.ts --user <users.id> <zip...>',
    );
    process.exit(1);
  }
  const n = await loadZips(args, process.env.DATABASE_URL, userId);
  console.log(`upserted ${n} deduped items`);
}
