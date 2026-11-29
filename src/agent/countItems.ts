import { neon } from '@neondatabase/serverless';

/** Nombre d'items captés pour un utilisateur : 0 = onboarding, sinon recherche. */
export async function countItems(userId: number, databaseUrl = process.env.DATABASE_URL!) {
  const sql = neon(databaseUrl);
  const rows = (await sql.query('SELECT count(*)::int AS n FROM items WHERE user_id = $1', [
    userId,
  ])) as { n: number }[];
  return rows[0]?.n ?? 0;
}
