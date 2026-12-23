'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { reconnectGoogle } from '../actions';

const AUTO_SYNC_KEY = 'dejavu:last-sync';
const AUTO_SYNC_EVERY = 60 * 60 * 1000;

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'done'; added: number; total: number }
  | { kind: 'error'; message: string; reconnect?: boolean };

/** Ingestion à la demande : relit le Drive sans attendre le passage de la nuit. */
export function SyncButton({ variant = 'primary' }: { variant?: 'primary' | 'quiet' }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'idle' });

  async function sync() {
    setState({ kind: 'loading' });
    let reconnect = false;
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const data = await res.json().catch(() => null);
      reconnect = data?.reconnect === true;
      if (!res.ok || !data) throw new Error(data?.error ?? 'Réponse inattendue du serveur.');
      if (data.status === 'no_file') {
        setState({ kind: 'empty' });
        return;
      }
      setState({ kind: 'done', added: data.added, total: data.total });
      // Le serveur recompte les items : l'onboarding laisse place à la recherche.
      router.refresh();
    } catch (err) {
      setState({
        kind: 'error',
        reconnect,
        message:
          err instanceof TypeError
            ? 'Connexion impossible. Vérifie ton réseau et réessaie.'
            : err instanceof Error
              ? err.message
              : 'Erreur inconnue.',
      });
    }
  }

  // Synchro à l'ouverture et au retour sur la PWA, une fois par heure au plus.
  useEffect(() => {
    if (variant !== 'quiet') return;
    function auto() {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - Number(localStorage.getItem(AUTO_SYNC_KEY)) < AUTO_SYNC_EVERY) return;
      localStorage.setItem(AUTO_SYNC_KEY, String(Date.now()));
      void sync();
    }
    auto();
    document.addEventListener('visibilitychange', auto);
    return () => document.removeEventListener('visibilitychange', auto);
    // sync ne dépend que de setState et router, stables d'un rendu à l'autre.
  }, [variant]);

  const loading = state.kind === 'loading';

  return (
    <div className="sync">
      <button
        type="button"
        className={variant === 'primary' ? 'sync-btn' : 'sync-quiet'}
        onClick={sync}
        disabled={loading}
      >
        {loading ? (
          <>
            <span className="pulse" aria-hidden="true" />
            Je regarde ton Drive…
          </>
        ) : variant === 'primary' ? (
          "J'ai activé l'export, vérifier mon Drive"
        ) : (
          'Vérifier mon Drive maintenant'
        )}
      </button>
      <p className="sync-msg" role="status" aria-live="polite">
        {state.kind === 'empty' &&
          "Pas encore d'export sur ton Drive. Le premier arrive en général en quelques heures : reviens plus tard, Déjà Vu vérifie aussi tout seul chaque nuit."}
        {state.kind === 'done' &&
          (state.added > 0
            ? `${state.added.toLocaleString('fr-FR')} nouveaux contenus ajoutés.`
            : `Déjà à jour : ${state.total.toLocaleString('fr-FR')} contenus dans ta mémoire.`)}
        {state.kind === 'error' && <span className="sync-err">{state.message}</span>}
      </p>
      {state.kind === 'error' && state.reconnect && (
        <form action={reconnectGoogle}>
          <button type="submit" className="sync-btn">
            Reconnecter mon Drive
          </button>
        </form>
      )}
    </div>
  );
}
