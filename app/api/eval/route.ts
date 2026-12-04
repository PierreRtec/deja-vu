import { neon } from '@neondatabase/serverless';
import { currentUserId } from '../../../auth';
import { MAX_QUERY_LENGTH } from '../../../src/agent/usage';
import { nextCards, recordSwipe, swipeStats, undoSwipe } from '../../../src/eval/swipes';

// Tri des cas d'éval (page /eval). Chaque appel est scopé à l'utilisateur connecté.
export const runtime = 'nodejs';

const db = () => neon(process.env.DATABASE_URL!);

async function snapshot(userId: number) {
  const sql = db();
  const [cards, stats] = await Promise.all([nextCards(sql, userId), swipeStats(sql, userId)]);
  return { cards, stats };
}

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return Response.json({ error: 'Connecte-toi.' }, { status: 401 });
  return Response.json(await snapshot(userId));
}

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json();
    return b && typeof b === 'object' ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return Response.json({ error: 'Connecte-toi.' }, { status: 401 });
  const b = await readBody(req);
  const url = typeof b?.url === 'string' ? b.url : '';
  const verdict = b?.verdict === 'keep' || b?.verdict === 'skip' ? b.verdict : null;
  const query = typeof b?.query === 'string' ? b.query.trim() : '';
  if (!url || !verdict) return Response.json({ error: 'url et verdict requis.' }, { status: 400 });
  if (verdict === 'keep' && !query) {
    return Response.json({ error: 'Une requête est requise pour garder ce reel.' }, { status: 400 });
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return Response.json({ error: `Requête trop longue : ${MAX_QUERY_LENGTH} caractères au maximum.` }, { status: 400 });
  }
  if (!(await recordSwipe(db(), userId, url, verdict, query || undefined))) {
    return Response.json({ error: 'Contenu absent de ton historique.' }, { status: 404 });
  }
  return Response.json(await snapshot(userId));
}

export async function DELETE(req: Request) {
  const userId = await currentUserId();
  if (!userId) return Response.json({ error: 'Connecte-toi.' }, { status: 401 });
  const b = await readBody(req);
  const url = typeof b?.url === 'string' ? b.url : '';
  if (!url) return Response.json({ error: 'url requise.' }, { status: 400 });
  await undoSwipe(db(), userId, url);
  return Response.json(await snapshot(userId));
}
