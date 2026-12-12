/**
 * Writes src/lib/gorkha/index.json: the 2015 Gorkha earthquake sequence from
 * the USGS catalogue (public domain). The rules are in src/lib/gorkha/rules.ts.
 *
 *   npx --yes tsx scripts/data/build-gorkha.ts
 *
 * Fails rather than write a list that looks wrong: no main shock, or fewer
 * than 200 events (the catalogue held 293 when this was written).
 */
import { writeFileSync } from 'node:fs';
import { GORKHA_MAIN, gorkhaUrl, parseGorkha } from '../../src/lib/gorkha/rules';

async function main() {
  const res = await fetch(gorkhaUrl(), { headers: { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`usgs ${res.status}`);
  const quakes = parseGorkha(await res.json());
  if (!quakes.some((q) => q.id === GORKHA_MAIN)) throw new Error('the main shock is not in the answer');
  if (!quakes.some((q) => q.id === 'us20002ejl')) throw new Error('the 12 May 2015 shock is not in the answer');
  if (quakes.length < 200) throw new Error(`only ${quakes.length} events: the catalogue changed, or the answer is partial`);
  writeFileSync(new URL('../../src/lib/gorkha/index.json', import.meta.url), `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), quakes }, null, 1)}\n`);
  console.log(`${quakes.length} events; largest ${Math.max(...quakes.map((q) => q.mag))}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
