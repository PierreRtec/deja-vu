// Tests des fonctions pures : aucune base, aucun réseau, aucune donnée réelle.
//   npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonEntries } from '../src/ingestion/parseExport';
import { dedupeByUrl } from '../src/ingestion/dedupe';
import { openRouterId } from '../src/agent/model';
import { evalRecall } from '../src/eval/recall';
import { normalizeUrl } from '../src/eval/retrievers';

// Forme d'une entrée de videos_watched.json / posts_viewed.json (export Meta).
const entry = (url: string, ts: number, extra: Record<string, string> = {}) => ({
  timestamp: ts,
  label_values: [
    { label: 'URL', value: url },
    ...Object.entries(extra).map(([label, value]) => ({ label, value })),
  ],
});

test('parseJsonEntries lit URL, date, titre et légende', () => {
  const json = JSON.stringify([
    entry('https://www.instagram.com/reel/AAA/', 1_764_000_000, {
      Titre: 'Recette de pâtes',
      Légende: 'La sauce en 5 minutes',
    }),
  ]);
  const [item] = parseJsonEntries(json, 'reel');
  assert.equal(item?.url, 'https://www.instagram.com/reel/AAA/');
  assert.equal(item?.type, 'reel');
  assert.equal(item?.title, 'Recette de pâtes');
  assert.equal(item?.caption, 'La sauce en 5 minutes');
  assert.equal(item?.watchedAt.toISOString(), new Date(1_764_000_000 * 1000).toISOString());
});

test('parseJsonEntries lit le créateur et les hashtags des blocs imbriqués', () => {
  const raw = entry('https://www.instagram.com/reel/C/', 1) as { label_values: unknown[] };
  raw.label_values.push(
    {
      title: 'PropriÃ©taire',
      dict: [{ title: '', dict: [{ label: 'Nom', value: 'Jeanne Test' }, { label: 'Nom de profil', value: 'jeanne.test' }] }],
    },
    { title: 'Hashtags', dict: [{ dict: [{ label: 'Nom', value: 'marketing' }] }, { dict: [{ label: 'Nom', value: 'video' }] }] },
  );
  const [item] = parseJsonEntries(JSON.stringify([raw]), 'reel');
  assert.equal(item?.ownerName, 'Jeanne Test');
  assert.equal(item?.ownerUsername, 'jeanne.test');
  assert.equal(item?.hashtags, 'marketing video');
});

test('parseJsonEntries ignore les entrées sans URL ou sans date, et le JSON invalide', () => {
  const json = JSON.stringify([
    { timestamp: 1, label_values: [{ label: 'Titre', value: 'sans url' }] },
    { timestamp: 'pas une date', label_values: [{ label: 'URL', value: 'https://x/p/1' }] },
    entry('https://www.instagram.com/p/OK/', 2),
  ]);
  assert.equal(parseJsonEntries(json, 'post').length, 1);
  assert.deepEqual(parseJsonEntries('{pas du json', 'post'), []);
  assert.deepEqual(parseJsonEntries('{"objet":"pas un tableau"}', 'post'), []);
});

test('dedupeByUrl fusionne les vues : première, dernière et compteur', () => {
  const items = parseJsonEntries(
    JSON.stringify([
      entry('https://www.instagram.com/reel/A/', 200, { Titre: 'titre' }),
      entry('https://www.instagram.com/reel/A/', 100),
      entry('https://www.instagram.com/reel/A/', 300),
      entry('https://www.instagram.com/reel/B/', 150),
    ]),
    'reel',
  );
  const out = dedupeByUrl(items);
  assert.equal(out.length, 2);
  const a = out.find((x) => x.url.endsWith('/A/'))!;
  assert.equal(a.seenCount, 3);
  assert.equal(a.firstSeen.getTime(), 100_000);
  assert.equal(a.lastSeen.getTime(), 300_000);
  assert.equal(a.title, 'titre');
});

test('evalRecall calcule le rang et le recall@k', async () => {
  const cases = [
    { id: 1, queryText: 'q1', targetUrl: 'u1' },
    { id: 2, queryText: 'q2', targetUrl: 'u2' },
    { id: 3, queryText: 'q3', targetUrl: 'absent' },
  ];
  const ranked: Record<string, string[]> = { q1: ['u1', 'x'], q2: ['x', 'y', 'u2'], q3: ['x'] };
  const { results, reports } = await evalRecall(cases, async (q) => ranked[q] ?? [], [1, 3]);
  assert.deepEqual(
    results.map((r) => r.rank),
    [1, 3, null],
  );
  assert.deepEqual(
    reports.map((r) => [r.k, r.hits, r.total]),
    [
      [1, 1, 3],
      [3, 2, 3],
    ],
  );
});

test('evalRecall sans cas renvoie un recall de 0, pas NaN', async () => {
  const { reports } = await evalRecall([], async () => [], [1]);
  assert.equal(reports[0]?.recall, 0);
});

test('normalizeUrl ignore le slash final', () => {
  assert.equal(
    normalizeUrl('https://www.instagram.com/reel/A/'),
    normalizeUrl('https://www.instagram.com/reel/A'),
  );
});

test('dailyLimit : 100 par défaut, surchargeable, valeur invalide ignorée', async () => {
  const { dailyLimit } = await import('../src/agent/usage');
  const saved = process.env.ASK_DAILY_LIMIT;
  try {
    delete process.env.ASK_DAILY_LIMIT;
    assert.equal(dailyLimit(), 100);
    process.env.ASK_DAILY_LIMIT = '20';
    assert.equal(dailyLimit(), 20);
    process.env.ASK_DAILY_LIMIT = 'abc';
    assert.equal(dailyLimit(), 100);
    process.env.ASK_DAILY_LIMIT = '-5';
    assert.equal(dailyLimit(), 100);
  } finally {
    if (saved === undefined) delete process.env.ASK_DAILY_LIMIT;
    else process.env.ASK_DAILY_LIMIT = saved;
  }
});

test('plainText retire le markdown sans toucher aux URL', async () => {
  const { plainText } = await import('../src/agent/plainText');
  assert.equal(
    plainText('1. **https://www.instagram.com/reel/A_b-1/**. Un reel sur le `squat`'),
    '1. https://www.instagram.com/reel/A_b-1/. Un reel sur le squat',
  );
  assert.equal(plainText('## Résultats\nrien'), 'Résultats\nrien');
  assert.equal(plainText('texte simple'), 'texte simple');
});

test('toCsv puis parseCsv rend les mêmes cellules (« ; », guillemets, retours à la ligne)', async () => {
  const { toCsv, parseCsv } = await import('../src/eval/csv');
  const rows = [
    ['url', 'requete'],
    ['https://www.instagram.com/reel/AAA/', 'le "truc" sport; RPE 8'],
    ['https://www.instagram.com/p/BBB/', 'ligne\nsur deux'],
    ['https://www.instagram.com/reel/CCC/', ''],
  ];
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
});

test('parseCsv accepte la virgule et ignore les lignes vides', async () => {
  const { parseCsv } = await import('../src/eval/csv');
  assert.deepEqual(parseCsv('url,requete\r\n\r\nhttps://x/,pâtes\r\n'), [
    ['url', 'requete'],
    ['https://x/', 'pâtes'],
  ]);
});

test('splitFor est déterministe, ignore le slash final et produit les deux lots', async () => {
  const { splitFor } = await import('../src/eval/split');
  const url = 'https://www.instagram.com/reel/AAA/';
  assert.equal(splitFor(url), splitFor(url.slice(0, -1)));
  const lots = new Set(Array.from({ length: 30 }, (_, i) => splitFor(`https://www.instagram.com/reel/${i}/`)));
  assert.deepEqual([...lots].sort(), ['dev', 'test']);
});

test('shortcode extrait le code des URL reel, reels et p', async () => {
  const { shortcode } = await import('../src/eval/swipes');
  assert.equal(shortcode('https://www.instagram.com/reel/DgdvhicT6uZ/'), 'DgdvhicT6uZ');
  assert.equal(shortcode('https://www.instagram.com/p/DePj0IpgGh_/'), 'DePj0IpgGh_');
  assert.equal(shortcode('https://www.instagram.com/reels/Ab-1/'), 'Ab-1');
  assert.equal(shortcode('https://example.com/x'), null);
});

test('openRouterId traduit les identifiants Anthropic', () => {
  assert.equal(openRouterId('claude-sonnet-5-5'), 'anthropic/claude-sonnet-5.5');
  assert.equal(openRouterId('claude-haiku-5-5'), 'anthropic/claude-haiku-5.5');
});

test('findMediaLink normalise les liens partagés et ignore le reste', async () => {
  const { findMediaLink } = await import('../src/instagram/publicPage');
  const reel = 'https://www.instagram.com/reel/Ab_-123/';
  assert.equal(findMediaLink('Regarde ! https://www.instagram.com/reel/Ab_-123/?igsh=xyz')?.url, reel);
  assert.equal(findMediaLink('https://instagram.com/reels/Ab_-123')?.url, reel);
  assert.equal(findMediaLink('https://www.instagram.com/jeanne.test/reel/Ab_-123/')?.url, reel);
  assert.deepEqual(findMediaLink('https://www.instagram.com/p/Ab_-123/'), {
    url: 'https://www.instagram.com/p/Ab_-123/',
    shortcode: 'Ab_-123',
    type: 'post',
  });
  assert.equal(findMediaLink('https://www.instagram.com/jeanne.test/'), null);
  assert.equal(findMediaLink('https://evil.example/reel/Ab_-123/'), null);
  assert.equal(findMediaLink('https://instagram.com.evil.example/reel/Ab_-123/'), null);
});

test('parseMediaEmbed lit le créateur et la légende', async () => {
  const { parseMediaEmbed } = await import('../src/instagram/publicPage');
  const html =
    '<div class="Caption"><a class="CaptionUsername" href="x">jeanne.test</a><br /><br />Le vrai marketing<br />' +
    '&amp; <a href="y">#video</a> d&#039;été<div class="CaptionComments">';
  assert.deepEqual(parseMediaEmbed(html), {
    ownerUsername: 'jeanne.test',
    caption: "Le vrai marketing\n& #video d'été",
  });
  assert.equal(parseMediaEmbed('<html>connexion</html>'), null);
});

test('parseProfileEmbed lit le compte et ses contenus récents', async () => {
  const { parseProfileEmbed } = await import('../src/instagram/publicPage');
  const context = {
    username: 'jeanne.test',
    full_name: 'Jeanne "J" Test',
    followers_count: 12,
    graphql_media: [
      { shortcode_media: { shortcode: 'AAAAA', is_video: true, edge_media_to_caption: { edges: [{ node: { text: 'été' } }] } } },
    ],
  };
  const html = `[{"x":1,"contextJSON":${JSON.stringify(JSON.stringify({ context }))}}]`;
  assert.deepEqual(parseProfileEmbed(html), {
    username: 'jeanne.test',
    name: 'Jeanne "J" Test',
    followers: 12,
    url: 'https://www.instagram.com/jeanne.test/',
    recent: [{ url: 'https://www.instagram.com/reel/AAAAA/', caption: 'été' }],
  });
  assert.equal(parseProfileEmbed('<html></html>'), null);
});
