import { neon } from '@neondatabase/serverless';
import { downloadText, listFilesByName, refreshAccessToken } from '../drive/driveClient';
import { parseJsonEntries, type Item } from './parseExport';
import { dedupeByUrl } from './dedupe';
import { upsertItems } from './load';

// Nombre de transferts quotidiens récents à relire à chaque passe. Les
// recouvrements entre fenêtres sont écrasés par le dédoublonnage URL ; relire
// quelques jours protège d'un cron manqué (la rétention Instagram est de 6 j).
const RECENT_TRANSFERS = 3;

interface GoogleAccountRow {
  userId: number;
  providerAccountId: string;
  refresh_token: string | null;
  access_token: string | null;
  expires_at: string | number | null;
}

export interface IngestResult {
  status: 'ok' | 'no_file';
  parsed: number;
  upserted: number;
}

/** Comptes Google "onboardés" : ceux pour lesquels un refresh_token est stocké. */
export async function listOnboardedAccounts(databaseUrl: string): Promise<string[]> {
  const sql = neon(databaseUrl);
  const rows = (await sql.query(
    `SELECT "providerAccountId" FROM accounts
     WHERE provider = 'google' AND refresh_token IS NOT NULL
     ORDER BY id`,
  )) as { providerAccountId: string }[];
  return rows.map((r) => r.providerAccountId);
}

/**
 * Ingestion à la demande pour l'utilisateur connecté (bouton « Vérifier mon
 * Drive »). Résout son compte Google puis délègue à ingestFromDrive.
 */
export async function ingestForUser(databaseUrl: string, userId: number): Promise<IngestResult> {
  const sql = neon(databaseUrl);
  const rows = (await sql.query(
    `SELECT "providerAccountId" FROM accounts
     WHERE provider = 'google' AND "userId" = $1 AND refresh_token IS NOT NULL
     ORDER BY id DESC LIMIT 1`,
    [userId],
  )) as { providerAccountId: string }[];
  if (!rows[0]) throw new Error('aucun compte Google relié pour cet utilisateur');
  return ingestFromDrive(databaseUrl, rows[0].providerAccountId);
}

/**
 * Ingère le dernier export Instagram du Drive d'un utilisateur.
 * Idempotent : rejouer sur le même export ne change pas les données.
 */
export async function ingestFromDrive(
  databaseUrl: string,
  providerAccountId: string,
): Promise<IngestResult> {
  const sql = neon(databaseUrl);
  const rows = (await sql.query(
    `SELECT "userId", "providerAccountId", refresh_token, access_token, expires_at
     FROM accounts WHERE provider = 'google' AND "providerAccountId" = $1`,
    [providerAccountId],
  )) as GoogleAccountRow[];
  const acc = rows[0];
  if (!acc?.refresh_token) throw new Error('aucun refresh_token pour ce compte');

  // expires_at est un BIGINT (renvoyé en texte par le driver), en secondes epoch.
  // Marge de 60 s avant l'expiration réelle.
  let accessToken = acc.access_token;
  const expiresAt = acc.expires_at == null ? 0 : Number(acc.expires_at);
  if (!accessToken || expiresAt * 1000 < Date.now() + 60_000) {
    const t = await refreshAccessToken(acc.refresh_token);
    accessToken = t.accessToken;
    await sql.query(
      `UPDATE accounts SET access_token = $1, expires_at = $2, refresh_token = $3
       WHERE provider = 'google' AND "providerAccountId" = $4`,
      [t.accessToken, t.expiresAt, t.refreshToken ?? acc.refresh_token, providerAccountId],
    );
  }

  // Meta dépose les JSON en clair dans des dossiers datés : on prend les
  // derniers videos_watched.json et posts_viewed.json et on les parse en direct.
  const [vids, posts] = await Promise.all([
    listFilesByName(accessToken, 'videos_watched.json', RECENT_TRANSFERS),
    listFilesByName(accessToken, 'posts_viewed.json', RECENT_TRANSFERS),
  ]);
  if (vids.length === 0 && posts.length === 0) {
    return { status: 'no_file', parsed: 0, upserted: 0 };
  }

  const items: Item[] = [];
  for (const f of vids) items.push(...parseJsonEntries(await downloadText(accessToken, f.id), 'reel'));
  for (const f of posts) items.push(...parseJsonEntries(await downloadText(accessToken, f.id), 'post'));

  // Les items vont à l'utilisateur propriétaire du Drive, jamais à un autre.
  const upserted = await upsertItems(sql, Number(acc.userId), dedupeByUrl(items));
  return { status: 'ok', parsed: items.length, upserted };
}
