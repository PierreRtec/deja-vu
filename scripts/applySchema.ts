import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);
const ddl = readFileSync('db/schema.sql', 'utf8')
  .split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join('\n');
const statements = ddl.split(';').map((s) => s.trim()).filter(Boolean);
for (const s of statements) await sql.query(s);
console.log(`schema applied: ${statements.length} statements`);
