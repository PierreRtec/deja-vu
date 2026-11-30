// Garde-fou de coût : chaque appel à l'agent consomme des tokens payants.
// Plafond par utilisateur sur 24 h glissantes, réglable par ASK_DAILY_LIMIT.
import { neon } from '@neondatabase/serverless';

export const MAX_QUERY_LENGTH = 500;
const DEFAULT_DAILY_LIMIT = 100;

export function dailyLimit(): number {
  const n = Number(process.env.ASK_DAILY_LIMIT);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_DAILY_LIMIT;
}

/**
 * Réserve un appel pour l'utilisateur. Renvoie false si le plafond des 24
 * dernières heures est atteint (rien n'est alors enregistré).
 */
export async function reserveAsk(
  userId: number,
  databaseUrl = process.env.DATABASE_URL!,
): Promise<boolean> {
  const sql = neon(databaseUrl);
  // Insertion conditionnelle en une requête : pas de fenêtre entre le
  // comptage et l'écriture.
  const rows = (await sql.query(
    `INSERT INTO ask_usage (user_id)
     SELECT $1
     WHERE (SELECT count(*) FROM ask_usage
            WHERE user_id = $1 AND at > now() - interval '24 hours') < $2
     RETURNING id`,
    [userId, dailyLimit()],
  )) as { id: number }[];
  return rows.length > 0;
}
