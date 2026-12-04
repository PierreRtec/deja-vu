import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUserId } from '../../auth';
import { EvalDeck } from '../components/EvalDeck';

export const metadata = { title: 'Déjà Vu, cas d’éval' };

// Tri des reels pour constituer les cas recall@k : un reel à la fois, on garde
// (avec la requête qu'on aurait tapée de mémoire) ou on passe.
export default async function EvalPage() {
  if (!(await currentUserId())) redirect('/');
  return (
    <main className="shell eval-shell">
      <div className="eval-head">
        <Link href="/" className="eval-back">
          ← Recherche
        </Link>
        <h1>Tu voudrais le retrouver ?</h1>
      </div>
      <EvalDeck />
    </main>
  );
}
