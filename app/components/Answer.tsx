import { Fragment } from 'react';
import { plainText } from '../../src/agent/plainText';

// Les URL Instagram renvoyées par l'agent deviennent des liens cliquables ;
// le reste est rendu tel quel (les sauts de ligne sont préservés par le CSS
// `white-space: pre-wrap` de .answer).
const URL_RE = /https?:\/\/(?:www\.)?instagram\.com\/(?:(?:reel|p)\/[A-Za-z0-9_-]+|[A-Za-z0-9_.]+)\/?/g;

export function Answer({ text: raw }: { text: string }) {
  const text = plainText(raw);
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const url = m[0].replace(/[.,;)]+$/, ''); // pas de ponctuation finale dans le lien
    nodes.push(
      <a key={m.index} href={url} target="_blank" rel="noopener noreferrer">
        {url}
      </a>,
    );
    last = m.index + url.length;
  }
  if (last < text.length) nodes.push(text.slice(last));

  return (
    <div className="answer">
      {nodes.map((n, i) => (
        <Fragment key={i}>{n}</Fragment>
      ))}
    </div>
  );
}
