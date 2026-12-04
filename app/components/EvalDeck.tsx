'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface Card {
  url: string;
  type: 'reel' | 'post';
  watchedAt: string | null;
}
interface Stats {
  keep: number;
  skip: number;
  left: number;
}
interface Snapshot {
  cards: Card[];
  stats: Stats;
}

const TARGET = 30;

function embedUrl(url: string): string | null {
  const code = /instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/.exec(url)?.[1];
  return code ? `https://www.instagram.com/p/${code}/embed/` : null;
}

function seenOn(d: string | null): string {
  if (!d) return 'date inconnue';
  return (
    'vu le ' +
    new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  );
}

/** Pile de tri : player Instagram, puis « passer » ou « à retrouver » + requête. */
export function EvalDeck() {
  const [queue, setQueue] = useState<Card[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [mode, setMode] = useState<'card' | 'query'>('card');
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<Card[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dx, setDx] = useState(0);
  const drag = useRef<{ x0: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const call = useCallback(async (method: 'GET' | 'POST' | 'DELETE', body?: object): Promise<Snapshot | null> => {
    try {
      const res = await fetch('/api/eval', {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error ?? `Le serveur a répondu ${res.status}. Réessaie dans un instant.`);
      }
      setError(null);
      return data as Snapshot;
    } catch (e) {
      setError(e instanceof TypeError ? 'Connexion impossible, réessaie.' : e instanceof Error ? e.message : 'Erreur.');
      return null;
    }
  }, []);

  useEffect(() => {
    void call('GET').then((s) => {
      if (s) {
        setQueue(s.cards);
        setStats(s.stats);
      }
    });
  }, [call]);

  useEffect(() => {
    if (mode === 'query') inputRef.current?.focus();
  }, [mode]);

  const current = queue[0];

  async function decide(verdict: 'keep' | 'skip', q?: string) {
    if (!current || busy) return;
    setBusy(true);
    const card = current;
    // Optimiste : la carte suivante s'affiche tout de suite.
    setQueue((qs) => qs.slice(1));
    setMode('card');
    setQuery('');
    setDx(0);
    const s = await call('POST', { url: card.url, verdict, query: q });
    if (s) {
      setHistory((h) => [...h, card]);
      setStats(s.stats);
      setQueue((qs) => {
        const known = new Set(qs.map((c) => c.url));
        return [...qs, ...s.cards.filter((c) => !known.has(c.url) && c.url !== card.url)];
      });
    } else {
      setQueue((qs) => [card, ...qs]);
    }
    setBusy(false);
  }

  async function undo() {
    const card = history[history.length - 1];
    if (!card || busy) return;
    setBusy(true);
    const s = await call('DELETE', { url: card.url });
    if (s) {
      setHistory((h) => h.slice(0, -1));
      setStats(s.stats);
      setQueue((qs) => [card, ...qs.filter((c) => c.url !== card.url)]);
      setMode('card');
    }
    setBusy(false);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (mode !== 'card' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') void decide('skip');
      if (e.key === 'ArrowRight') setMode('query');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Le geste se fait sur la poignée sous le player : l'iframe Instagram
  // capte ses propres événements tactiles.
  const onDown = (e: React.PointerEvent) => {
    drag.current = { x0: e.clientX };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (drag.current) setDx(e.clientX - drag.current.x0);
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    if (dx > 90) {
      setDx(0);
      setMode('query');
    } else if (dx < -90) {
      void decide('skip');
    } else {
      setDx(0);
    }
  };

  const embed = current ? embedUrl(current.url) : null;

  return (
    <div className="eval">
      {stats && (
        <div className="eval-stats">
          <span>
            <b className="tabular">{stats.keep}</b> / {TARGET} cas
          </span>
          <span>
            <b className="tabular">{stats.skip}</b> passés
          </span>
          <span>
            <b className="tabular">{stats.left}</b> restants
          </span>
          <div className="eval-bar" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (stats.keep / TARGET) * 100)}%` }} />
          </div>
        </div>
      )}

      {error && <p className="error">{error}</p>}

      {!stats && !error && <p className="status">Chargement…</p>}

      {stats && !current && (
        <div className="eval-done">
          <h2>Pile terminée</h2>
          <p>Tout ton historique est trié.</p>
        </div>
      )}

      {current && (
        <div
          className="eval-card"
          style={{ transform: dx ? `translateX(${dx}px) rotate(${dx / 25}deg)` : undefined }}
          data-lean={dx > 40 ? 'keep' : dx < -40 ? 'skip' : undefined}
        >
          <div className="eval-meta">
            <span>{current.type === 'reel' ? 'Reel' : 'Post'}</span>
            <span>{seenOn(current.watchedAt)}</span>
          </div>
          {embed ? (
            <iframe
              key={current.url}
              className="eval-player"
              src={embed}
              title="Reel Instagram"
              allow="autoplay; encrypted-media; picture-in-picture"
              loading="eager"
            />
          ) : (
            <p className="hint">Aperçu indisponible.</p>
          )}
          <a className="eval-open" href={current.url} target="_blank" rel="noopener noreferrer">
            Ouvrir dans Instagram
          </a>
          {mode === 'card' && (
            <div
              className="eval-handle"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              ← glisse ici →
            </div>
          )}
        </div>
      )}

      {current && mode === 'card' && (
        <div className="eval-actions">
          <button type="button" className="eval-no" onClick={() => void decide('skip')} disabled={busy}>
            ✕ Passer
          </button>
          <button type="button" className="eval-yes" onClick={() => setMode('query')} disabled={busy}>
            ♥ À retrouver
          </button>
        </div>
      )}

      {current && mode === 'query' && (
        <form
          className="eval-form"
          onSubmit={(e) => {
            e.preventDefault();
            const q = query.trim();
            if (q) void decide('keep', q);
          }}
        >
          <label htmlFor="eval-q">Tu l&apos;aurais cherché comment ?</label>
          <input
            id="eval-q"
            ref={inputRef}
            className="field"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ta requête, de mémoire"
            autoComplete="off"
            maxLength={500}
          />
          <div className="eval-actions">
            <button type="button" className="eval-ghost" onClick={() => setMode('card')}>
              Retour
            </button>
            <button className="eval-submit" disabled={!query.trim() || busy}>
              Valider
            </button>
          </div>
        </form>
      )}

      <button type="button" className="eval-undo" onClick={() => void undo()} disabled={!history.length || busy}>
        Annuler le dernier
      </button>
    </div>
  );
}
