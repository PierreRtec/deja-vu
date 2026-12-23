'use client';

import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { findMediaLink } from '../../src/instagram/publicPage';
import { Answer } from './Answer';
import { SaveShared } from './SaveShared';

type Result = {
  answer: string;
  model: string;
  steps: number;
  inputTokens: number;
  outputTokens: number;
  searchCalls: { terms: string; hits: number }[];
  latencyMs: number;
};

const EXAMPLES = [
  'la recette de pâtes avec le chef qui crie',
  'exercice pour le dos sans matériel',
  "l'astuce pour épargner automatiquement",
];

export function Search() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState<string | null>(null);

  async function run(q: string) {
    const text = q.trim();
    if (!text || loading) return;
    // Un lien collé s'ajoute à la mémoire : ce n'est pas une recherche.
    const link = findMediaLink(text);
    setShared(link?.url ?? null);
    if (link) {
      setError(null);
      setResult(null);
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: text }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error ?? 'Réponse inattendue du serveur.');
      setResult({ ...data, latencyMs: Math.round(performance.now() - t0) });
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Connexion impossible. Vérifie ton réseau et réessaie.'
          : err instanceof Error
            ? err.message
            : 'Erreur inconnue.',
      );
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void run(query);
  }
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void run(query);
    }
  }
  function pick(example: string) {
    setQuery(example);
    void run(example);
  }

  return (
    <>
      <form className="search" onSubmit={onSubmit}>
        <textarea
          className="field"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Ex. : la vidéo sur les étirements du matin en 5 minutes…"
          rows={2}
          enterKeyHint="search"
          aria-label="Décris la vidéo recherchée"
        />
        <button className="submit" type="submit" disabled={loading || !query.trim()} aria-label="Retrouver">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 19V5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M6 11l6-6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>

      {shared && <SaveShared key={shared} text={shared} auto />}

      {!result && !loading && !error && !shared && (
        <>
          <div className="chips">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="chip" onClick={() => pick(ex)}>
                {ex}
              </button>
            ))}
          </div>
          <p className="hint">
            Déjà Vu capte ce que tu regardes à partir de maintenant. Plus tu l&apos;utilises, plus ta
            mémoire s&apos;étoffe. Un reel manque ? Colle son lien ici, ou partage-le vers Déjà Vu
            depuis Instagram.
          </p>
        </>
      )}

      {loading && (
        <p className="status" role="status">
          <span className="pulse" aria-hidden="true" />
          L&apos;agent fouille ton historique…
        </p>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {result && (
        <section className="result">
          <Answer text={result.answer} />
          <details className="trace">
            <summary>Détails de la recherche</summary>
            <dl>
              <dt>Modèle</dt>
              <dd>{result.model}</dd>
              <dt>Étapes</dt>
              <dd>{result.steps}</dd>
              <dt>Tokens</dt>
              <dd>
                {result.inputTokens} / {result.outputTokens}
              </dd>
              <dt>Latence</dt>
              <dd>{(result.latencyMs / 1000).toFixed(1)} s</dd>
            </dl>
          </details>
        </section>
      )}
    </>
  );
}
