// Client Google Drive minimal en REST (fetch), sans la dépendance googleapis.
//
// Dépôt Instagram (observé sur un vrai Drive le 29/11) : Meta crée un DOSSIER
// daté par transfert quotidien, "instagram-<compte>-<date>-<hash>", contenant
// les JSON en clair sous "ads_information/ads_and_topics/" (videos_watched.json,
// posts_viewed.json). Pas de .zip. On cible donc les JSON par nom, du plus
// récent au plus ancien (un jeu par transfert).

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';

export interface RefreshedToken {
  accessToken: string;
  /** Epoch en secondes (même unité que accounts.expires_at d'Auth.js). */
  expiresAt: number;
  /** Présent seulement si Google en émet un nouveau ; sinon conserver l'ancien. */
  refreshToken?: string;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size?: string;
}

/** Échange un refresh_token contre un nouvel access_token. */
export async function refreshAccessToken(refreshToken: string): Promise<RefreshedToken> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.AUTH_GOOGLE_ID!,
      client_secret: process.env.AUTH_GOOGLE_SECRET!,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });
  const body = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    error?: string;
  };
  if (!res.ok || !body.access_token || !body.expires_in) {
    // invalid_grant : refresh_token révoqué ou expiré, l'utilisateur doit se reconnecter.
    throw new Error(`refresh Google échoué : ${body.error ?? res.status}`);
  }
  return {
    accessToken: body.access_token,
    expiresAt: Math.floor(Date.now() / 1000 + body.expires_in),
    refreshToken: body.refresh_token,
  };
}

function quote(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Liste les .zip récents, du plus récent au plus ancien.
 * folderId : restreint au dossier donné (défaut : env DRIVE_FOLDER_ID).
 * nameContains : filtre sur le nom (défaut "instagram"), abandonné si aucun résultat.
 */
export async function listRecentZips(
  accessToken: string,
  opts: { folderId?: string; nameContains?: string; pageSize?: number } = {},
): Promise<DriveFile[]> {
  const folderId = opts.folderId ?? process.env.DRIVE_FOLDER_ID;
  const nameContains = opts.nameContains ?? 'instagram';
  const base = [
    'trashed = false',
    "(mimeType = 'application/zip' or mimeType = 'application/x-zip-compressed' or name contains '.zip')",
  ];
  if (folderId) base.push(`'${quote(folderId)}' in parents`);

  const run = async (extra: string[]): Promise<DriveFile[]> => {
    const params = new URLSearchParams({
      q: [...base, ...extra].join(' and '),
      orderBy: 'modifiedTime desc',
      pageSize: String(opts.pageSize ?? 10),
      fields: 'files(id,name,mimeType,modifiedTime,size)',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    const res = await fetch(`${FILES_URL}?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) throw new Error(`Drive files.list a répondu ${res.status}`);
    const json = (await res.json()) as { files?: DriveFile[] };
    return json.files ?? [];
  };

  const named = await run([`name contains '${quote(nameContains)}'`]);
  return named.length ? named : run([]);
}

/**
 * Liste les fichiers portant exactement ce nom (ex. "videos_watched.json"),
 * du plus récemment modifié au plus ancien. Chaque transfert quotidien dépose
 * son propre exemplaire dans son dossier daté ; on en prend les derniers.
 */
export async function listFilesByName(
  accessToken: string,
  name: string,
  limit = 3,
): Promise<DriveFile[]> {
  const folderId = process.env.DRIVE_FOLDER_ID;
  const q = [`name = '${quote(name)}'`, 'trashed = false'];
  if (folderId) q.push(`'${quote(folderId)}' in parents`);
  const params = new URLSearchParams({
    q: q.join(' and '),
    orderBy: 'modifiedTime desc',
    pageSize: String(limit),
    fields: 'files(id,name,mimeType,modifiedTime,size)',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const res = await fetch(`${FILES_URL}?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive files.list a répondu ${res.status}`);
  const json = (await res.json()) as { files?: DriveFile[] };
  return json.files ?? [];
}

/** Télécharge le contenu binaire d'un fichier (files.get?alt=media). */
export async function downloadFile(accessToken: string, fileId: string): Promise<ArrayBuffer> {
  const params = new URLSearchParams({ alt: 'media', supportsAllDrives: 'true' });
  const res = await fetch(`${FILES_URL}/${encodeURIComponent(fileId)}?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive files.get a répondu ${res.status}`);
  return res.arrayBuffer();
}

/** Télécharge le contenu texte (UTF-8) d'un fichier. */
export async function downloadText(accessToken: string, fileId: string): Promise<string> {
  const buf = await downloadFile(accessToken, fileId);
  return new TextDecoder('utf-8').decode(new Uint8Array(buf));
}
