// Deux retrievers pour le harness recall@k.
import type { NeonQueryFunction } from '@neondatabase/serverless';
import type { Retriever } from './recall';
import { searchItems } from '../agent/searchItems';
import { askDejaVu, MODELS } from '../agent/dejaVu';

/** Normalise une URL Instagram pour la comparaison (slash final ignoré). */
export const normalizeUrl = (u: string): string => u.replace(/\/+$/, '');

/** Baseline : full-text nu fr_unaccent, sans LLM. Plancher du recall@k. */
export function rawRetriever(sql: NeonQueryFunction<false, false>, userId: number): Retriever {
  return async (query, k) => {
    const hits = await searchItems(sql, userId, query, k);
    return hits.map((h) => normalizeUrl(h.url));
  };
}

const IG_URL = /https?:\/\/(?:www\.)?instagram\.com\/(?:reel|p)\/[A-Za-z0-9_-]+\/?/g;

/**
 * Agent : on lance l'agent et on extrait les URL Instagram de sa réponse,
 * dans l'ordre d'apparition (l'agent est prié de lister du plus probable au
 * moins probable), dédoublonnées. Nécessite ANTHROPIC_API_KEY.
 */
export function agentRetriever(userId: number, model: string = MODELS.sonnet): Retriever {
  return async (query, k) => {
    const r = await askDejaVu({ query, userId, model });
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const m of r.answer.matchAll(IG_URL)) {
      const url = normalizeUrl(m[0]);
      if (!seen.has(url)) {
        seen.add(url);
        ordered.push(url);
      }
    }
    return ordered.slice(0, k);
  };
}
