import { parseExportWithStats, type Item } from '../src/ingestion/parseExport.js';
import { dedupeByUrl } from '../src/ingestion/dedupe.js';

// Affiche UNIQUEMENT des compteurs agrégés (aucune url, titre ou légende).
const pct = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(1) : '0.0') + ' %';
const day = (d: Date) => d.toISOString().slice(0, 10);

function stats(label: string, raw: Item[], rawCount: number) {
  const u = dedupeByUrl(raw);
  const ts = raw.map((i) => i.watchedAt.getTime());
  const min = ts.length ? new Date(Math.min(...ts)) : null;
  const max = ts.length ? new Date(Math.max(...ts)) : null;
  const reels = raw.filter((i) => i.type === 'reel').length;
  console.log(`\n== ${label} ==`);
  console.log(`entrées brutes (total)    : ${rawCount}
entrées avec url          : ${raw.length} (reels ${reels}, posts ${raw.length - reels})`);
  console.log(`uniques après dedupe      : ${u.length}`);
  console.log(`doublons                  : ${raw.length - u.length}`);
  console.log(`période                   : ${min ? day(min) : '-'} -> ${max ? day(max) : '-'}`);
  console.log(`% avec url                : ${pct(raw.length, rawCount)}`);
  console.log(`avec caption (uniques)    : ${pct(u.filter((i) => i.caption).length, u.length)}`);
  console.log(`avec title (uniques)      : ${pct(u.filter((i) => i.title).length, u.length)}`);
}

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error('Usage : tsx scripts/testParse.ts <zip1> <zip2> ...');
  process.exit(1);
}
const all: Item[] = [];
let allRaw = 0;
paths.forEach((p, i) => {
  const { items, rawCount } = parseExportWithStats(p);
  all.push(...items);
  allRaw += rawCount;
  stats(`ZIP ${i + 1}`, items, rawCount);
});
stats('TOTAL (3 ZIP fusionnés)', all, allRaw);
