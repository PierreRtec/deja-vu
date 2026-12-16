import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';

export type ItemType = 'reel' | 'post';

export interface Item {
  url: string;
  type: ItemType;
  watchedAt: Date;
  title?: string;
  caption?: string;
  /** Créateur : nom de profil (@) et nom affiché. */
  ownerUsername?: string;
  ownerName?: string;
  hashtags?: string;
}

interface LabelValue {
  label?: unknown;
  value?: unknown;
}
interface RawEntry {
  timestamp?: unknown;
  label_values?: unknown;
}

const SOURCES: { base: string; type: ItemType }[] = [
  { base: 'videos_watched', type: 'reel' },
  { base: 'posts_viewed', type: 'post' },
];

/**
 * Vrai si le fichier est l'une des sources. On matche sur le BASENAME, avec un
 * éventuel suffixe `(n)`, pour couvrir à la fois l'export imbriqué
 * (`ads_information/ads_and_topics/videos_watched.json`), le dépôt Drive à plat
 * (`videos_watched.json`) et les copies fusionnées (`videos_watched(1).json`).
 */
function matchSource(name: string): ItemType | null {
  const basename = name.split('/').pop() ?? name;
  for (const { base, type } of SOURCES) {
    if (new RegExp(`^${base}(\\(\\d+\\))?\\.json$`).test(basename)) return type;
  }
  return null;
}

/** Instagram exporte parfois l'UTF-8 lu comme du latin-1 (mojibake). On le répare si nécessaire. */
function fixMojibake(s: string): string {
  if (!/[\u00c2-\u00f4][\u0080-\u00bf]/.test(s)) return s;
  const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0));
  if (bytes.some((b, i) => s.charCodeAt(i) > 255)) return s;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return s;
  }
}

function clean(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = fixMojibake(v).trim();
  return t === '' ? undefined : t;
}

/** Valeurs portant ce libellé dans un bloc imbriqué de Meta (`dict` dans `dict`). */
function nested(node: unknown, label: string): string[] {
  if (Array.isArray(node)) return node.flatMap((n) => nested(n, label));
  if (!node || typeof node !== 'object') return [];
  const { label: l, value, dict } = node as { label?: unknown; value?: unknown; dict?: unknown };
  const own = typeof l === 'string' && fixMojibake(l) === label ? clean(value) : undefined;
  return [...(own ? [own] : []), ...nested(dict, label)];
}

function mapEntry(raw: RawEntry, type: ItemType): Item | null {
  const labels = Array.isArray(raw.label_values) ? (raw.label_values as LabelValue[]) : [];
  let url: string | undefined;
  let title: string | undefined;
  let caption: string | undefined;
  let ownerUsername: string | undefined;
  let ownerName: string | undefined;
  let hashtags: string | undefined;
  // Les blocs imbriqués ont un `title` à la place du `label`.
  for (const block of labels as { title?: unknown; dict?: unknown }[]) {
    if (!block || typeof block.title !== 'string') continue;
    const title_ = fixMojibake(block.title);
    if (title_ === 'Propriétaire') {
      ownerUsername = nested(block.dict, 'Nom de profil')[0];
      ownerName = nested(block.dict, 'Nom')[0];
    } else if (title_ === 'Hashtags') {
      hashtags = nested(block.dict, 'Nom').join(' ') || undefined;
    }
  }
  for (const lv of labels) {
    if (!lv || typeof lv.label !== 'string') continue;
    const label = fixMojibake(lv.label);
    if (label === 'URL') url = clean(lv.value);
    else if (label === 'Titre') title = clean(lv.value);
    else if (label.includes('gende')) caption = clean(lv.value);
  }
  if (!url) return null;
  const ts = typeof raw.timestamp === 'number' ? raw.timestamp : Number(raw.timestamp);
  if (!Number.isFinite(ts)) return null;
  return {
    url,
    type,
    watchedAt: new Date(ts * 1000),
    title,
    caption,
    ownerUsername,
    ownerName,
    hashtags,
  };
}

export function parseExport(zipPath: string): Item[] {
  return parseExportWithStats(zipPath).items;
}

/**
 * Parse le texte JSON d'un fichier d'export (videos_watched.json ou
 * posts_viewed.json) déposé en clair, sans passer par un ZIP. Utilisé par
 * l'ingestion Drive, où Meta dépose les JSON dans des dossiers datés.
 */
export function parseJsonEntries(jsonText: string, type: ItemType): Item[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const items: Item[] = [];
  for (const raw of parsed as RawEntry[]) {
    const item = mapEntry(raw ?? {}, type);
    if (item) items.push(item);
  }
  return items;
}

export function parseExportWithStats(zipPath: string): { items: Item[]; rawCount: number } {
  const files = unzipSync(new Uint8Array(readFileSync(zipPath)), {
    filter: (f) => matchSource(f.name) !== null,
  });
  const items: Item[] = [];
  let rawCount = 0;
  // On parcourt TOUS les fichiers correspondants (y compris les variantes (1),
  // (2)...), pas seulement le premier : chaque fenêtre d'export s'ajoute.
  for (const [name, bytes] of Object.entries(files)) {
    const type = matchSource(name);
    if (!type) continue;
    const parsed: unknown = JSON.parse(strFromU8(bytes));
    if (!Array.isArray(parsed)) continue;
    for (const raw of parsed as RawEntry[]) {
      rawCount++;
      const item = mapEntry(raw ?? {}, type);
      if (item) items.push(item);
    }
  }
  return { items, rawCount };
}
