import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { neon } from '@neondatabase/serverless';
import { downloadFile, listRecentZips, refreshAccessToken } from '../drive/driveClient';
import { parseExport } from './parseExport';
import { dedupeByUrl } from './dedupe';
import { upsertItems } from './load';

interface GoogleAccountRow {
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
 * Ingère le dernier export Instagram du Drive d'un utilisateur.
 * Idempotent : rejouer sur le même export ne change pas les données.
 */
export async function ingestFromDrive(
  databaseUrl: string,
  providerAccountId: string,
): Promise<IngestResult> {
  const sql = neon(databaseUrl);
  const rows = (await sql.query(
    `SELECT "providerAccountId", refresh_token, access_token, expires_at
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

  const [latest] = await listRecentZips(accessToken);
  if (!latest) return { status: 'no_file', parsed: 0, upserted: 0 };

  const bytes = await downloadFile(accessToken, latest.id);
  const dir = await mkdtemp(join(tmpdir(), 'dejavu-'));
  try {
    const tmpPath = join(dir, 'export.zip');
    await writeFile(tmpPath, new Uint8Array(bytes));
    const parsed = parseExport(tmpPath);
    const upserted = await upsertItems(sql, dedupeByUrl(parsed));
    return { status: 'ok', parsed: parsed.length, upserted };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
