// Agent Déjà Vu : prend une requête floue en français, interroge l'historique
// via l'outil searchItems (full-text fr_unaccent), et répond avec les reels
// candidats et leurs liens. Le LLM porte la couche sémantique que le full-text
// nu n'a pas (synonymes, reformulations).
import { generateText, tool, isStepCount } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';
import { neon } from '@neondatabase/serverless';
import { searchItems } from './searchItems';

// Modèles du bench (spec §9) : Sonnet 5.5 d'abord, Haiku 5.5 en comparaison.
export const MODELS = {
  sonnet: 'claude-sonnet-5-5',
  haiku: 'claude-haiku-5-5',
} as const;

export interface AskResult {
  answer: string;
  model: string;
  steps: number;
  searchCalls: { terms: string; hits: number }[];
  inputTokens: number;
  outputTokens: number;
}

const SYSTEM = `Tu es Déjà Vu, un assistant qui aide l'utilisateur à retrouver une
vidéo (reel) ou une publication Instagram qu'il a déjà vue mais ne retrouve plus.

Tu disposes de l'outil searchItems, qui fait une recherche plein texte sur le
titre, la légende, le compte du créateur, le texte affiché à l'écran et les
paroles des contenus que l'utilisateur a réellement vus (ces trois derniers
seulement quand ils sont connus). Cette
recherche gère les accents et les racines de mots (français), mais PAS les
synonymes ni le sens. C'est à toi d'apporter cette couche.

Méthode :
1. Transforme la description floue en mots-clés concrets.
2. Appelle searchItems. Si peu ou pas de résultats pertinents, RELANCE-le avec
   d'autres formulations : synonymes, terme plus général, terme plus précis,
   nom de concept, nom de personne. Utilise "a or b" pour élargir en un seul appel.
3. Juge la pertinence d'après la légende, le créateur, le texte à l'écran et
   les paroles renvoyés, pas d'après l'ordre seul.

Réponse (en français, concise, en tutoyant l'utilisateur, en texte brut sans
markdown : ni astérisques, ni titres, ni gras ; l'interface affiche le texte tel quel) :
- Liste les meilleurs candidats, du plus probable au moins probable, chacun avec
  son URL exacte (uniquement des URL renvoyées par l'outil, n'en invente JAMAIS)
  et une courte raison.
- Si rien ne correspond, dis-le franchement et propose une reformulation.`;

export async function askDejaVu(opts: {
  query: string;
  /** users.id : la recherche ne porte que sur l'historique de cet utilisateur. */
  userId: number;
  model?: string;
  databaseUrl?: string;
}): Promise<AskResult> {
  const sql = neon(opts.databaseUrl ?? process.env.DATABASE_URL!);
  const modelId = opts.model ?? MODELS.sonnet;
  const searchCalls: { terms: string; hits: number }[] = [];

  const result = await generateText({
    model: anthropic(modelId),
    system: SYSTEM,
    prompt: opts.query,
    stopWhen: isStepCount(6), // ~5 recherches max + réponse finale
    tools: {
      searchItems: tool({
        description:
          "Recherche plein texte dans l'historique Instagram vu par l'utilisateur. " +
          "Renvoie les items correspondants (url, légende, créateur, texte à l'écran, " +
          'début des paroles, date, nombre de vues).',
        inputSchema: z.object({
          terms: z
            .string()
            .describe(
              'Mots-clés de recherche en français. Espaces = ET, "a or b" = OU, ' +
                'guillemets = expression exacte, "-mot" = exclure.',
            ),
          limit: z.number().int().min(1).max(20).optional(),
        }),
        execute: async ({ terms, limit }) => {
          const hits = await searchItems(sql, opts.userId, terms, limit ?? 8);
          searchCalls.push({ terms, hits: hits.length });
          // On tronque la légende pour maîtriser les tokens renvoyés au modèle.
          return hits.map((h) => ({
            url: h.url,
            type: h.type,
            caption: (h.caption ?? '').slice(0, 220),
            creator: h.ownerUsername ?? undefined,
            creatorName: h.ownerName ?? undefined,
            onScreenText: h.onScreenText?.slice(0, 220) || undefined,
            speech: h.transcript?.slice(0, 220) || undefined,
            watchedAt: h.watchedAt,
            seenCount: h.seenCount,
          }));
        },
      }),
    },
  });

  return {
    answer: result.text,
    model: modelId,
    steps: result.steps.length,
    searchCalls,
    inputTokens: result.totalUsage.inputTokens ?? 0,
    outputTokens: result.totalUsage.outputTokens ?? 0,
  };
}
