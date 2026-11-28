'use client';

import { useState, type FormEvent } from 'react';
import { Answer } from './components/Answer';

type Result = {
  answer: string;
  model: string;
  steps: number;
  inputTokens: number;
  outputTokens: number;
  searchCalls: { terms: string; hits: number }[];
  latencyMs: number;
};

export default function Home() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error ?? 'Réponse inattendue du serveur.');
      }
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

  return (
    <main className="wrap">
      <h1>Déjà Vu</h1>
      <p className="lead">Décris la vidéo ou le post Instagram que tu cherches, même flou.</p>
      <form className="search" onSubmit={onSubmit}>
        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ex. : une recette de pâtes avec un chef italien qui crie…"
          rows={3}
          aria-label="Description de la vidéo recherchée"
        />
        <button type="submit" disabled={loading || !query.trim()}>
          {loading ? 'Recherche en cours…' : 'Retrouver'}
        </button>
      </form>

      {loading && (
        <p className="status" role="status">
          L&apos;agent fouille ta base, cela peut prendre quelques secondes…
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <section className="card">
          <Answer text={result.answer} />
          <details className="trace">
            <summary>Trace</summary>
            <ul>
              <li>Modèle : {result.model}</li>
              <li>Étapes : {result.steps}</li>
              <li>
                Tokens : {result.inputTokens} en entrée, {result.outputTokens} en sortie
              </li>
              <li>Latence : {(result.latencyMs / 1000).toFixed(1)} s</li>
              {result.searchCalls.map((c, i) => (
                <li key={i}>
                  Recherche « {c.terms} » : {c.hits} résultat{c.hits > 1 ? 's' : ''}
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </main>
  );
}
