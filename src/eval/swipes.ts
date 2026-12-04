// Tri des items pour constituer les cas d'éval (page /eval).
// Chaque requête est scopée à user_id : on ne trie que son propre historique.
import type { NeonQueryFunction } from '@neondatabase/serverless';
import { splitFor } from './split';

type Sql = NeonQueryFunction<false, false>;

export type Verdict = 'keep' | 'skip';

export interface EvalCard {
  url: string;
  type: 'reel' | 'post';
  watchedAt: string | null;
}

export interface SwipeStats {
  keep: number;
  skip: number;
  left: number;
}

/** Code court Instagram (« DgdvhicT6uZ ») tiré de l'URL, ou null. */
export function shortcode(url: string): string | null {
  return /instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/.exec(url)?.[1] ?? null;
}

/**
 * Prochains items à trier, sans titre ni légende : on reconnaît la vidéo, on
 * n'en recopie pas le texte (sinon le recall du plein texte serait gonflé).
 * Ordre mélangé mais stable (md5 de l'URL) : toutes les dates se mêlent.
 */
export async function nextCards(sql: Sql, userId: number, limit = 10): Promise<EvalCard[]> {
  return (await sql.query(
    `SELECT url, type, to_char(watched_at, 'YYYY-MM-DD') AS "watchedAt"
       FROM items i
      WHERE user_id = $1
        AND NOT EXISTS (SELECT 1 FROM eval_swipes s WHERE s.user_id = i.user_id AND s.url = i.url)
        AND NOT EXISTS (SELECT 1 FROM eval_cases c WHERE c.user_id = i.user_id AND c.target_url = i.url)
      ORDER BY md5(url)
      LIMIT $2`,
    [userId, limit],
  )) as EvalCard[];
}

export async function swipeStats(sql: Sql, userId: number): Promise<SwipeStats> {
  const rows = (await sql.query(
    `SELECT
       (SELECT count(DISTINCT target_url)::int FROM eval_cases WHERE user_id = $1) AS keep,
       (SELECT count(*)::int FROM eval_swipes WHERE user_id = $1 AND verdict = 'skip') AS skip,
       (SELECT count(*)::int FROM items i WHERE user_id = $1
          AND NOT EXISTS (SELECT 1 FROM eval_swipes s WHERE s.user_id = i.user_id AND s.url = i.url)
          AND NOT EXISTS (SELECT 1 FROM eval_cases c WHERE c.user_id = i.user_id AND c.target_url = i.url)
       ) AS left`,
    [userId],
  )) as SwipeStats[];
  return rows[0] ?? { keep: 0, skip: 0, left: 0 };
}

/**
 * Enregistre un tri. « keep » ajoute aussi le cas d'éval (requête + cible) dans
 * son lot dev/test. Renvoie false si l'URL n'est pas dans l'historique de
 * l'utilisateur (la contrainte de clé étrangère le garantit côté base).
 */
export async function recordSwipe(
  sql: Sql,
  userId: number,
  url: string,
  verdict: Verdict,
  query?: string,
): Promise<boolean> {
  const owned = await sql.query('SELECT 1 FROM items WHERE user_id = $1 AND url = $2', [userId, url]);
  if (owned.length === 0) return false;
  await sql.query(
    `INSERT INTO eval_swipes (user_id, url, verdict) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, url) DO UPDATE SET verdict = EXCLUDED.verdict, at = now()`,
    [userId, url, verdict],
  );
  if (verdict === 'keep' && query) {
    await sql.query(
      `INSERT INTO eval_cases (user_id, query_text, target_url, split)
       SELECT $1, $2, $3, $4
        WHERE NOT EXISTS (SELECT 1 FROM eval_cases
                           WHERE user_id = $1 AND target_url = $3 AND query_text = $2)`,
      [userId, query, url, splitFor(url)],
    );
  }
  return true;
}

/** Annule le tri d'un item : le swipe et, s'il était gardé, ses cas d'éval. */
export async function undoSwipe(sql: Sql, userId: number, url: string): Promise<void> {
  await sql.query('DELETE FROM eval_cases WHERE user_id = $1 AND target_url = $2', [userId, url]);
  await sql.query('DELETE FROM eval_swipes WHERE user_id = $1 AND url = $2', [userId, url]);
}
