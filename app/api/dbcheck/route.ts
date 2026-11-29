// Route de diagnostic temporaire : vérifie la connexion Neon au runtime Vercel
// et renvoie l'erreur exacte si elle échoue. À retirer une fois le souci réglé.
import { neon } from '@neondatabase/serverless';

export const runtime = 'nodejs';

export async function GET() {
  const url = process.env.DATABASE_URL ?? '';
  try {
    const sql = neon(url);
    const r = await sql.query('SELECT count(*)::int AS n FROM items');
    return Response.json({ ok: true, items: r[0]?.n ?? null, urlLen: url.length });
  } catch (e) {
    return Response.json(
      {
        ok: false,
        error: e instanceof Error ? e.message : String(e),
        name: e instanceof Error ? e.name : undefined,
        urlLen: url.length,
      },
      { status: 200 },
    );
  }
}
