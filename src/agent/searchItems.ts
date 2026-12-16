// Brique de recherche pure (sans LLM) : full-text fr_unaccent + ranking.
// Isolée volontairement : réutilisée telle quelle par l'agent ET par le
// script d'éval recall@k (phase 4), testable seule.
import type { NeonQueryFunction } from '@neondatabase/serverless';

export interface SearchHit {
  url: string;
  type: 'reel' | 'post';
  title: string | null;
  caption: string | null;
  ownerUsername: string | null;
  ownerName: string | null;
  onScreenText: string | null;
  transcript: string | null;
  watchedAt: string | null;
  seenCount: number;
  rank: number;
}

/**
 * Cherche les items dont le titre/légende matchent `terms`.
 * `terms` suit la syntaxe websearch : espaces = ET, "a or b" = OU,
 * guillemets = phrase, "-mot" = exclusion. Normalisé par fr_unaccent
 * (accents retirés, racinisation française) des deux côtés.
 */
export async function searchItems(
  sql: NeonQueryFunction<false, false>,
  userId: number,
  terms: string,
  limit = 8,
): Promise<SearchHit[]> {
  // user_id en premier filtre : un utilisateur ne voit jamais l'historique d'un autre.
  const rows = await sql.query(
    `SELECT url,
            type,
            title,
            caption,
            owner_username                    AS "ownerUsername",
            owner_name                        AS "ownerName",
            on_screen_text                    AS "onScreenText",
            transcript,
            to_char(watched_at, 'YYYY-MM-DD') AS "watchedAt",
            seen_count                        AS "seenCount",
            ts_rank(search_vector, q)         AS rank
       FROM items, websearch_to_tsquery('fr_unaccent', $1) q
      WHERE user_id = $3 AND search_vector @@ q
      ORDER BY rank DESC, last_seen DESC NULLS LAST
      LIMIT $2`,
    [terms, limit, userId],
  );
  return rows as SearchHit[];
}
