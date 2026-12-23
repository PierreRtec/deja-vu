import { neon } from '@neondatabase/serverless';
import { fetchMedia, type MediaLink } from '../instagram/publicPage';
import { upsertItems } from './load';

export interface SharedItem {
  /** known : déjà dans l'historique ; bare : ajouté, mais sans légende ni créateur. */
  status: 'added' | 'known' | 'bare';
  url: string;
  creator: string | null;
}

/**
 * Ajoute un contenu que l'utilisateur partage ou colle lui-même. Comble les
 * trous de l'export Meta, seule autre source de l'historique.
 */
export async function addShared(databaseUrl: string, userId: number, link: MediaLink): Promise<SharedItem> {
  const sql = neon(databaseUrl);
  // Le même contenu existe sous /p/ ou /reel/ : on compare le code, pas l'URL.
  const [known] = (await sql.query(
    `SELECT url, owner_username AS creator FROM items
      WHERE user_id = $1 AND split_part(url, '/', 5) = $2 LIMIT 1`,
    [userId, link.shortcode],
  )) as { url: string; creator: string | null }[];
  if (known) return { status: 'known', ...known };

  const media = await fetchMedia(link);
  const now = new Date();
  await upsertItems(sql, userId, [
    {
      url: link.url,
      type: link.type,
      watchedAt: now,
      firstSeen: now,
      lastSeen: now,
      seenCount: 1,
      caption: media?.caption,
      ownerUsername: media?.ownerUsername,
    },
  ]);
  return { status: media ? 'added' : 'bare', url: link.url, creator: media?.ownerUsername ?? null };
}
