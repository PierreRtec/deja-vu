import { askDejaVu } from '../../../src/agent/dejaVu';

// L'agent utilise Neon et Anthropic : runtime Node uniquement, pas d'edge.
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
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
  try {
    const r = await askDejaVu({ query });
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
    // Détail temporaire (assaini : aucune URL ni clé) pour diagnostiquer en prod.
    const raw = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    const detail = raw
      .replace(/postgres(ql)?:\/\/[^\s"']+/gi, '[db-url]')
      .replace(/sk-ant[^\s"']+/gi, '[key]')
      .slice(0, 300);
    return Response.json(
      { error: 'La recherche a échoué. Réessaie dans un instant.', detail },
      { status: 500 },
    );
  }
}
