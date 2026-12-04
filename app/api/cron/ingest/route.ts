import { NextResponse } from 'next/server';
import { ingestFromDrive, listOnboardedAccounts } from '../../../../src/ingestion/ingestFromDrive';

export const runtime = 'nodejs';
export const maxDuration = 300;

// Appelé par Vercel Cron (GET) avec Authorization: Bearer ${CRON_SECRET}.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return NextResponse.json({ error: 'config' }, { status: 500 });

  const summary = { users: 0, ok: 0, noFile: 0, errors: 0, parsed: 0, upserted: 0 };
  for (const id of await listOnboardedAccounts(databaseUrl)) {
    summary.users++;
    try {
      const r = await ingestFromDrive(databaseUrl, id);
      if (r.status === 'ok') summary.ok++;
      else summary.noFile++;
      summary.parsed += r.parsed;
      summary.upserted += r.upserted;
    } catch {
      // Compteur seulement : aucun détail (URL, contenu, tokens) dans la réponse ni les logs.
      summary.errors++;
    }
  }
  // Compteurs seulement, jamais d'identifiant ni de contenu.
  console.log('cron ingest', JSON.stringify(summary));
  return NextResponse.json(summary);
}
