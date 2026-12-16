import type { Item } from './parseExport';

export interface DedupedItem extends Item {
  firstSeen: Date;
  lastSeen: Date;
  seenCount: number;
}

export function dedupeByUrl(items: Item[]): DedupedItem[] {
  const map = new Map<string, DedupedItem>();
  for (const it of items) {
    const cur = map.get(it.url);
    if (!cur) {
      map.set(it.url, { ...it, firstSeen: it.watchedAt, lastSeen: it.watchedAt, seenCount: 1 });
      continue;
    }
    cur.seenCount++;
    if (it.watchedAt < cur.firstSeen) cur.firstSeen = it.watchedAt;
    if (it.watchedAt > cur.lastSeen) {
      cur.lastSeen = it.watchedAt;
      cur.watchedAt = it.watchedAt;
    }
    cur.title ??= it.title;
    cur.caption ??= it.caption;
    cur.ownerUsername ??= it.ownerUsername;
    cur.ownerName ??= it.ownerName;
    cur.hashtags ??= it.hashtags;
  }
  return [...map.values()];
}
