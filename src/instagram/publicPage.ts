// Lecture des pages d'intégration publiques d'Instagram (/embed/), celles que
// Meta fournit pour afficher un reel ou un profil sur un autre site : ni
// compte, ni cookie, ni clé. Meta peut les couper à tout moment : chaque
// fonction renvoie null plutôt que d'échouer.

const TIMEOUT_MS = 8000;
const USER_AGENT = 'DejaVu/1.2 (link preview)';
const HANDLE = /^[A-Za-z0-9._]{1,30}$/;

export interface MediaLink {
  url: string;
  shortcode: string;
  type: 'reel' | 'post';
}

export interface PublicMedia {
  ownerUsername?: string;
  caption?: string;
}

export interface PublicProfile {
  username: string;
  name: string | null;
  followers: number | null;
  url: string;
  recent: { url: string; caption: string }[];
}

/** Premier lien de reel ou de publication trouvé dans un texte partagé ou collé. */
export function findMediaLink(text: string): MediaLink | null {
  const m = text.match(
    /https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[A-Za-z0-9._]+\/)?(reels?|p|tv)\/([A-Za-z0-9_-]{5,})/,
  );
  if (!m) return null;
  const type = m[1] === 'p' ? 'post' : 'reel';
  const shortcode = m[2]!;
  // Même forme que les URL de l'export Meta, pour ne pas créer de doublon.
  return { url: `https://www.instagram.com/${type === 'post' ? 'p' : 'reel'}/${shortcode}/`, shortcode, type };
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'fr' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

function decodeHtml(s: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => {
    if (name) return named[name.toLowerCase()] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
}

/** Créateur et légende dans le HTML de /reel/<code>/embed/captioned/. */
export function parseMediaEmbed(html: string): PublicMedia | null {
  const block = html.match(
    /<div class="Caption"><a class="CaptionUsername"[^>]*>([^<]*)<\/a>([\s\S]*?)(?:<div class="CaptionComments"|<\/div>)/,
  );
  const owner = block?.[1] ?? html.match(/class="UsernameText"[^>]*>([^<]*)</)?.[1];
  if (!owner) return null;
  const caption = decodeHtml((block?.[2] ?? '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')).trim();
  return { ownerUsername: decodeHtml(owner).trim(), caption: caption || undefined };
}

/** Nom, abonnés et derniers contenus dans le HTML de /<compte>/embed/. */
export function parseProfileEmbed(html: string): PublicProfile | null {
  // Les données sont une chaîne JSON elle-même rangée dans du JSON.
  const literal = html.match(/"contextJSON":("(?:[^"\\]|\\.)*")/)?.[1];
  if (!literal) return null;
  try {
    const { context } = JSON.parse(JSON.parse(literal)) as {
      context?: {
        username?: string;
        full_name?: string;
        followers_count?: number;
        graphql_media?: {
          shortcode_media?: {
            shortcode?: string;
            is_video?: boolean;
            edge_media_to_caption?: { edges?: { node?: { text?: string } }[] };
          };
        }[];
      };
    };
    if (!context?.username) return null;
    return {
      username: context.username,
      name: context.full_name || null,
      followers: context.followers_count ?? null,
      url: `https://www.instagram.com/${context.username}/`,
      recent: (context.graphql_media ?? []).flatMap(({ shortcode_media: m }) =>
        m?.shortcode
          ? [{
              url: `https://www.instagram.com/${m.is_video ? 'reel' : 'p'}/${m.shortcode}/`,
              caption: (m.edge_media_to_caption?.edges?.[0]?.node?.text ?? '').slice(0, 220),
            }]
          : [],
      ),
    };
  } catch {
    return null;
  }
}

export async function fetchMedia(link: MediaLink): Promise<PublicMedia | null> {
  const html = await fetchText(`${link.url}embed/captioned/`);
  return html ? parseMediaEmbed(html) : null;
}

/** Comptes publics qui existent parmi des identifiants supposés (8 au plus). */
export async function lookupProfiles(handles: string[]): Promise<PublicProfile[]> {
  const valid = [...new Set(handles.map((h) => h.trim().replace(/^@/, '').toLowerCase()))]
    .filter((h) => HANDLE.test(h))
    .slice(0, 8);
  const found = await Promise.all(
    valid.map(async (h) => {
      const html = await fetchText(`https://www.instagram.com/${h}/embed/`);
      return html ? parseProfileEmbed(html) : null;
    }),
  );
  return found.filter((p) => p !== null).sort((a, b) => (b.followers ?? 0) - (a.followers ?? 0));
}
