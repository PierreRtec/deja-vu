// Construit les fiches créateurs manquantes ou périmées.
//   node --env-file=.env.local --import tsx scripts/buildProfiles.ts --user 2 [--max 20]
import { neon } from '@neondatabase/serverless';
import { refreshProfiles } from '../src/agent/creators.js';

const argv = process.argv.slice(2);
const opt = (n: string) => {
  const i = argv.indexOf(n);
  return i !== -1 ? argv[i + 1] : undefined;
};
const user = Number(opt('--user'));
if (!Number.isInteger(user)) {
  console.error('Usage : buildProfiles.ts --user <users.id> [--max n]');
  process.exit(1);
}
console.log(await refreshProfiles(neon(process.env.DATABASE_URL!), user, Number(opt('--max') ?? 1000)));
