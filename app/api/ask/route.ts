import { askDejaVu } from '../../../src/agent/dejaVu';
import { currentUserId } from '../../../auth';
import { MAX_QUERY_LENGTH, reserveAsk } from '../../../src/agent/usage';

// L'agent utilise Neon et Anthropic : runtime Node uniquement, pas d'edge.
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  // L'historique est privé : une session connectée est requise.
  const userId = await currentUserId();
  if (!userId) {
    return Response.json({ error: 'Connecte-toi pour chercher.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Corps JSON invalide.' }, { status: 400 });
  }
  const query =
    typeof (body as { query?: unknown })?.query === 'string'
      ? (body as { query: string }).query.trim()
      : '';
  if (!query) {
    return Response.json({ error: 'Le champ « query » est requis.' }, { status: 400 });
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return Response.json(
      { error: `Requête trop longue : ${MAX_QUERY_LENGTH} caractères au maximum.` },
      { status: 400 },
    );
  }
  if (!(await reserveAsk(userId))) {
    return Response.json(
      { error: 'Limite de recherches atteinte pour aujourd’hui. Réessaie demain.' },
      { status: 429 },
    );
  }
  try {
    const r = await askDejaVu({ query, userId });
    return Response.json({
      answer: r.answer,
      model: r.model,
      steps: r.steps,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      searchCalls: r.searchCalls,
    });
  } catch (e) {
    console.error('askDejaVu a échoué', e);
    return Response.json(
      { error: 'La recherche a échoué. Réessaie dans un instant.' },
      { status: 500 },
    );
  }
}
