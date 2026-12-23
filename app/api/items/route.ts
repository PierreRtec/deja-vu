import { currentUserId } from '../../../auth';
import { addShared } from '../../../src/ingestion/addShared';
import { findMediaLink } from '../../../src/instagram/publicPage';

// Ajout manuel d'un reel : menu « Partager » du téléphone ou lien collé.
export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) {
    return Response.json({ error: 'Connecte-toi pour ajouter un reel.' }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const link = typeof body?.text === 'string' ? findMediaLink(body.text.slice(0, 2000)) : null;
  if (!link) {
    return Response.json(
      { error: 'Aucun lien de reel ou de publication Instagram dans ce partage.' },
      { status: 400 },
    );
  }
  try {
    return Response.json(await addShared(process.env.DATABASE_URL!, userId, link));
  } catch {
    console.error('ajout manuel a échoué');
    return Response.json({ error: "L'ajout a échoué. Réessaie dans un instant." }, { status: 500 });
  }
}
