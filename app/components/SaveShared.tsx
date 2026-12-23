'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; status: 'added' | 'known' | 'bare'; url: string; creator: string | null }
  | { kind: 'error'; message: string };

/** Enregistre un lien partagé. `auto` : sans attendre d'appui. */
export function SaveShared({ text, auto }: { text: string; auto: boolean }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const started = useRef(false);

  const save = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error ?? 'Réponse inattendue du serveur.');
      setState({ kind: 'done', ...data });
    } catch (err) {
      setState({
        kind: 'error',
        message:
          err instanceof TypeError
            ? 'Connexion impossible. Vérifie ton réseau et réessaie.'
            : err instanceof Error
              ? err.message
              : 'Erreur inconnue.',
      });
    }
  }, [text]);

  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    void save();
  }, [auto, save]);

  if (state.kind === 'loading') {
    return (
      <p className="status" role="status">
        <span className="pulse" aria-hidden="true" />
        J&apos;ajoute ce contenu à ta mémoire…
      </p>
    );
  }
  if (state.kind === 'done') {
    const who = state.creator ? ` de ${state.creator}` : '';
    return (
      <p className="answer" role="status">
        {state.status === 'known' && `Ce contenu${who} est déjà dans ta mémoire.`}
        {state.status === 'added' && `C'est noté : ce contenu${who} est dans ta mémoire.`}
        {state.status === 'bare' &&
          "Lien enregistré, mais Instagram n'a pas donné la légende ni le créateur : une recherche par mots ne le retrouvera pas encore."}{' '}
        <a href={state.url} target="_blank" rel="noopener noreferrer">
          Ouvrir
        </a>
      </p>
    );
  }
  return (
    <>
      {state.kind === 'error' && (
        <p className="error" role="alert">
          {state.message}
        </p>
      )}
      <button type="button" className="sync-btn" onClick={save}>
        {state.kind === 'error' ? 'Réessayer' : 'Ajouter à ma mémoire'}
      </button>
    </>
  );
}
