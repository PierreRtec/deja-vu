import Link from 'next/link';
import { auth, signIn } from '../auth';
import { countItems } from '../src/agent/countItems';
import { Onboarding } from './components/Onboarding';
import { Search } from './components/Search';
import { SyncButton } from './components/SyncButton';

function BrandMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6.02" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <path d="M5.5 2.5v3.5H9" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
    </svg>
  );
}

export default async function Home() {
  const session = await auth();
  const userId = Number(session?.user?.id);
  const signedIn = Number.isInteger(userId) && userId > 0;
  // 0 item capté = nouvel utilisateur : on l'aide à brancher son export.
  const itemCount = signedIn ? await countItems(userId) : 0;

  return (
    <main className="shell">
      <div className="brand">
        <BrandMark />
        <h1>Déjà Vu</h1>
      </div>

      {signedIn && itemCount === 0 ? (
        <Onboarding email={session?.user?.email ?? null} />
      ) : signedIn ? (
        <>
          <p className="tagline">
            Décris une vidéo ou un post Instagram que tu as déjà vu. L&apos;agent le retrouve dans ton
            historique, sans que tu re-scrolles.
          </p>
          <Search />
          <footer className="foot">
            <span className="tabular">{itemCount.toLocaleString('fr-FR')}</span> contenus dans ta
            mémoire
            <SyncButton variant="quiet" />
            <Link href="/eval" className="sync-quiet">
              Trier pour l&apos;éval
            </Link>
          </footer>
        </>
      ) : (
        <>
          <p className="tagline">
            Ta mémoire cherchable de ce que tu as vu sur Instagram. Ton historique reste privé :
            connecte-toi pour y accéder.
          </p>
          <form
            action={async () => {
              'use server';
              await signIn('google', { redirectTo: '/' });
            }}
          >
            <button className="connect" type="submit">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1 .7-2.4 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1A12 12 0 0 0 12 24z"
                />
                <path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.2a12 12 0 0 0 0 10.8l4-3.1z" />
                <path
                  fill="#EA4335"
                  d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 12 0 12 12 0 0 0 1.2 6.6l4 3.1C6.2 6.9 8.9 4.8 12 4.8z"
                />
              </svg>
              Connecter mon compte Google
            </button>
          </form>
          <p className="gate-note">
            Lecture seule de l&apos;export Instagram déposé sur ton Drive. Rien n&apos;est partagé.
          </p>
        </>
      )}
    </main>
  );
}
