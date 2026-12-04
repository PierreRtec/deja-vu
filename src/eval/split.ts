// Partage dev/test des cas d'éval. Le chiffre recall@k publié se mesure sur
// « test », jamais utilisé pour régler l'agent ; on ne règle que sur « dev ».
//
// Le partage dépend de la seule URL cible : deux requêtes vers le même reel
// tombent dans le même lot, sinon un réglage sur l'une fuirait sur l'autre.
// Déterministe : rejouer l'import ne déplace jamais un cas d'un lot à l'autre.
import { createHash } from 'node:crypto';
import { normalizeUrl } from './retrievers';

export type Split = 'dev' | 'test';

/** Environ un tiers des cibles en dev, deux tiers en test. */
export function splitFor(targetUrl: string): Split {
  const h = createHash('sha256').update(normalizeUrl(targetUrl)).digest();
  return h.readUInt32BE(0) % 3 === 0 ? 'dev' : 'test';
}
