import { currentUserId } from '../../../auth';
import { countItems } from '../../../src/agent/countItems';
import { ingestForUser } from '../../../src/ingestion/ingestFromDrive';

// Bouton « Vérifier mon Drive » : ingestion à la demande, sans attendre le cron.
export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST() {
  const userId = await currentUserId();
  if (!userId) {
    return Response.json({ error: 'Connecte-toi pour synchroniser.' }, { status: 401 });
  }
  try {
    // L'upsert réécrit aussi les items déjà connus : le vrai « nouveau » est le delta.
    const before = await countItems(userId);
    const r = await ingestForUser(process.env.DATABASE_URL!, userId);
    const total = await countItems(userId);
    return Response.json({ status: r.status, added: total - before, total });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    // Refresh token révoqué : il faut se reconnecter (accès Drive retiré côté Google).
    if (/invalid_grant/.test(msg)) {
      return Response.json(
        { error: "L'accès à ton Drive a expiré. Déconnecte-toi puis reconnecte-toi." },
        { status: 409 },
      );
    }
    console.error('sync a échoué');
    return Response.json(
      { error: 'La vérification du Drive a échoué. Réessaie dans un instant.' },
      { status: 500 },
    );
  }
}
