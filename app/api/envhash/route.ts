// Diagnostic SANS fuite : ne renvoie que la longueur, un préfixe de hash et la
// classe d'erreur de connexion. Aucune valeur de secret. À retirer ensuite.
import { createHash } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

export const runtime = 'nodejs';

export async function GET() {
  const u = process.env.DATABASE_URL ?? '';
  const sha12 = createHash('sha256').update(u).digest('hex').slice(0, 12);
  let db = '?';
  try {
    const sql = neon(u);
    const r = await sql.query('select 1 as x');
    db = 'ok:' + (r[0]?.x ?? '');
  } catch (e) {
    db = 'err:' + (e instanceof Error ? e.name : 'unknown');
  }
  return Response.json({
    len: u.length,
    sha12,
    startsWithPostgres: u.startsWith('postgres'),
    endsChars: u.length ? u.slice(-6).replace(/./g, (c) => (/[a-z]/.test(c) ? 'a' : /[A-Z]/.test(c) ? 'A' : /[0-9]/.test(c) ? '9' : c)) : '',
    db,
  });
}
