import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';

export type ItemType = 'reel' | 'post';

export interface Item {
  url: string;
  type: ItemType;
  watchedAt: Date;
  title?: string;
  caption?: string;
}

interface LabelValue {
  label?: unknown;
  value?: unknown;
}
interface RawEntry {
  timestamp?: unknown;
  label_values?: unknown;
}

const SOURCES: { suffix: string; type: ItemType }[] = [
  { suffix: 'ads_information/ads_and_topics/videos_watched.json', type: 'reel' },
  { suffix: 'ads_information/ads_and_topics/posts_viewed.json', type: 'post' },
];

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

function mapEntry(raw: RawEntry, type: ItemType): Item | null {
  const labels = Array.isArray(raw.label_values) ? (raw.label_values as LabelValue[]) : [];
  let url: string | undefined;
  let title: string | undefined;
  let caption: string | undefined;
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
  return { url, type, watchedAt: new Date(ts * 1000), title, caption };
}

export function parseExport(zipPath: string): Item[] {
  return parseExportWithStats(zipPath).items;
}

export function parseExportWithStats(zipPath: string): { items: Item[]; rawCount: number } {
  const files = unzipSync(new Uint8Array(readFileSync(zipPath)), {
    filter: (f) => SOURCES.some((s) => f.name.endsWith(s.suffix)),
  });
  const items: Item[] = [];
  let rawCount = 0;
  for (const { suffix, type } of SOURCES) {
    const name = Object.keys(files).find((n) => n.endsWith(suffix));
    if (!name) continue;
    const parsed: unknown = JSON.parse(strFromU8(files[name]!));
    if (!Array.isArray(parsed)) continue;
    for (const raw of parsed as RawEntry[]) {
      rawCount++;
      const item = mapEntry(raw ?? {}, type);
      if (item) items.push(item);
    }
  }
  return { items, rawCount };
}
