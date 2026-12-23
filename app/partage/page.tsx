import { headers } from 'next/headers';
import Link from 'next/link';
import { currentUserId } from '../../auth';
import { SaveShared } from '../components/SaveShared';

export const metadata = { title: 'Déjà Vu, ajouter un reel' };

// Cible du menu « Partager » (share_target du manifeste). Android met le lien
// dans `text`, d'autres systèmes dans `url`.
export default async function SharePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const text = [params.url, params.text, params.title].flat().filter(Boolean).join(' ').slice(0, 2000);
  const signedIn = (await currentUserId()) !== null;
  // Un lien posé sur un autre site ne doit rien ajouter sans un appui.
  const auto = (await headers()).get('sec-fetch-site') === 'none';

  return (
    <main className="shell">
      <div className="brand">
        <h1>Ajouter à ta mémoire</h1>
      </div>
      <p className="tagline">Pour un reel que l&apos;export d&apos;Instagram n&apos;a pas livré.</p>
      {signedIn ? (
        <SaveShared text={text} auto={auto} />
      ) : (
        <p className="error">Connecte-toi à Déjà Vu, puis partage le reel à nouveau.</p>
      )}
      <footer className="foot">
        <Link href="/" className="sync-quiet">
          Aller à la recherche
        </Link>
      </footer>
    </main>
  );
}
