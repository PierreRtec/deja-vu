import { Fragment } from 'react';

const URL_RE = /(https?:\/\/(?:www\.)?instagram\.com\/[^\s)<>\]]+)/g;

/** Rend le texte en conservant les sauts de ligne, URL Instagram cliquables. */
export function Answer({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <div className="answer">
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a key={i} href={p.replace(/[.,;:!?]+$/, '')} target="_blank" rel="noopener noreferrer">
            {p}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </div>
  );
}
