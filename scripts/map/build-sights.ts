/**
 * Places to see in Nepal, for the map's "Sights" layer and /sights: temples,
 * stupas, monasteries, palaces, forts, museums, lakes, waterfalls and caves,
 * and the World Heritage sites.
 *
 * From Wikidata (CC0): every item in Nepal of one of those kinds that has
 * coordinates AND an article in English Wikipedia. The article is the bar for
 * "worth a pin", and gives each place something to read. It is not a complete
 * list of anything, and the page says so.
 *
 * World Heritage: Nepal has four inscribed properties (UNESCO). The Kathmandu
 * Valley one (list no. 121) is seven monument zones, named below; each is
 * marked as part of it. The valley itself gets no pin: it is not a place to
 * stand.
 *
 * Writes src/lib/sights/index.json (committed). It drops anything outside
 * Nepal's outline and prints what it dropped. Read the result by eye before
 * committing: Wikidata is edited by anyone.
 *
 *   npx --yes tsx scripts/map/build-sights.ts
 */
import { writeFileSync } from 'node:fs';
import { pointInNepal } from '../../src/lib/open-data-extra';
import { NEPAL_CITIES, nepalTownCoords } from '../../src/lib/nepal-cities';
import { KINDS, type Sight, type SightKind } from '../../src/lib/sights/rules';

const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';
const OUT = new URL('../../src/lib/sights/index.json', import.meta.url);

/** Wikidata class → our kind. Where an item is several, the first in KINDS order wins. */
const CLASS_KIND: Record<string, SightKind> = {
  Q180987: 'stupa', Q44613: 'monastery', Q5393308: 'buddhist-temple', Q842402: 'temple',
  Q16560: 'palace', Q57821: 'fort', Q33506: 'museum',
  Q34038: 'waterfall', Q35509: 'cave', Q23397: 'lake',
};

/** The four World Heritage properties, and what each is here. */
const HERITAGE_SITES: Record<string, { kind: SightKind; pin: boolean }> = {
  Q9213: { kind: 'heritage', pin: true },        // Lumbini
  Q970717: { kind: 'heritage', pin: false },     // Kathmandu Valley
  Q1075023: { kind: 'park', pin: true },         // Chitwan National Park
  Q2211959: { kind: 'park', pin: true },         // Sagarmatha National Park
};

/** The seven monument zones of the Kathmandu Valley property (UNESCO list no. 121). */
const VALLEY_ZONES: Record<string, SightKind> = {
  Q6122177: 'square',   // Kathmandu (Hanuman Dhoka) Durbar Square
  Q7144236: 'square',   // Patan Durbar Square
  Q4900869: 'square',   // Bhaktapur Durbar Square
  Q12946982: 'stupa',   // Swayambhunath
  Q889902: 'stupa',     // Boudhanath
  Q380384: 'temple',    // Pashupatinath
  Q1062150: 'temple',   // Changu Narayan
};

async function sparql<T>(query: string): Promise<T[]> {
  const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Wikidata answered ${res.status}`);
  return ((await res.json()) as { results: { bindings: T[] } }).results.bindings;
}

type Row = { item: { value: string }; itemLabel: { value: string }; coord: { value: string }; kind?: { value: string }; article: { value: string }; whs?: { value: string } };
const qid = (uri: string) => uri.split('/').pop()!;

/** A point, and whether it was typed to two decimals or fewer (about a kilometre): too coarse to be "the spot". */
function parsePoint(wkt: string): { lat: number; lon: number; rough: boolean } | null {
  const m = /^Point\(([-\d.]+) ([-\d.]+)\)$/.exec(wkt);
  if (!m) return null;
  const decimals = (t: string) => (t.split('.')[1] ?? '').length;
  return { lon: Number(m[1]), lat: Number(m[2]), rough: decimals(m[1]) <= 2 && decimals(m[2]) <= 2 };
}

function nearestTown(lat: number, lon: number): { name: string; km: number } | null {
  let best: { name: string; km: number } | null = null;
  for (const c of NEPAL_CITIES) {
    const at = nepalTownCoords(c.name); // towns only: not the district-named entries
    if (!at || c.slug === 'thamel') continue; // Thamel is a neighbourhood of Kathmandu
    const rad = Math.PI / 180;
    const x = (at.lon - lon) * rad * Math.cos(((at.lat + lat) / 2) * rad);
    const y = (at.lat - lat) * rad;
    const km = Math.sqrt(x * x + y * y) * 6371;
    if (!best || km < best.km) best = { name: at.name, km };
  }
  return best;
}

async function main() {
  const classes = Object.keys(CLASS_KIND).map((c) => `wd:${c}`).join(' ');
  const named = [...Object.keys(VALLEY_ZONES), ...Object.keys(HERITAGE_SITES)].map((c) => `wd:${c}`).join(' ');
  const rows = await sparql<Row>(`
    SELECT ?item ?itemLabel ?coord ?kind ?article ?whs WHERE {
      ?item wdt:P17 wd:Q837; wdt:P625 ?coord.
      { ?item wdt:P31/wdt:P279* ?kind. VALUES ?kind { ${classes} } }
      UNION { ?item wdt:P1435 wd:Q9259. }
      UNION { VALUES ?item { ${named} } }
      ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>.
      OPTIONAL { ?item wdt:P1435 wd:Q9259. BIND(true AS ?whs) }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }`);

  interface Found { id: string; name: string; lat: number; lon: number; rough: boolean; wiki: string; kinds: Set<SightKind>; whs: boolean }
  const found = new Map<string, Found>();
  const dropped: string[] = [];
  for (const r of rows) {
    const id = qid(r.item.value);
    const at = parsePoint(r.coord.value);
    const name = r.itemLabel.value.trim();
    if (!at || !name || /^Q\d+$/.test(name)) { dropped.push(`${id} ${name}: no usable name or point`); continue; }
    const e = found.get(id) ?? { id, name, ...at, wiki: decodeURIComponent(r.article.value.split('/wiki/')[1]), kinds: new Set<SightKind>(), whs: false };
    const k = r.kind ? CLASS_KIND[qid(r.kind.value)] : undefined;
    if (k) e.kinds.add(k);
    if (r.whs) e.whs = true;
    found.set(id, e);
  }

  const whs = [...found.values()].filter((e) => e.whs);
  if (whs.length !== 4) throw new Error(`Expected Nepal's 4 World Heritage properties, Wikidata gives ${whs.length}: ${whs.map((e) => `${e.id} ${e.name}`).join(', ')}`);
  for (const zone of Object.keys(VALLEY_ZONES)) if (!found.has(zone)) throw new Error(`Kathmandu Valley zone ${zone} was not returned: check its id`);
  for (const site of whs) if (!Object.hasOwn(HERITAGE_SITES, site.id)) throw new Error(`World Heritage item ${site.id} ${site.name} is not in HERITAGE_SITES: add it`);

  const sights: Sight[] = [];
  for (const e of found.values()) {
    const site = e.whs ? HERITAGE_SITES[e.id] : undefined;
    const zone = Object.hasOwn(VALLEY_ZONES, e.id) ? VALLEY_ZONES[e.id] : undefined;
    const kind = site?.kind ?? zone ?? KINDS.find((k) => e.kinds.has(k));
    if (!kind) { dropped.push(`${e.id} ${e.name}: no kind`); continue; }
    if (!pointInNepal(e.lon, e.lat)) { dropped.push(`${e.id} ${e.name}: ${e.lat}, ${e.lon} is outside Nepal's outline`); continue; }
    const near = nearestTown(e.lat, e.lon);
    sights.push({
      id: e.id, name: e.name, kind,
      lat: Math.round(e.lat * 1e5) / 1e5, lon: Math.round(e.lon * 1e5) / 1e5,
      wiki: e.wiki,
      ...(site ? { heritage: 'site' as const } : zone ? { heritage: 'zone' as const } : {}),
      ...(site && !site.pin ? { noPin: true } : {}),
      ...(e.rough ? { rough: true } : {}),
      ...(near && near.km <= 30 ? { near: near.name, km: Math.round(near.km) } : {}),
    });
  }
  sights.sort((a, b) => a.name.localeCompare(b.name, 'en'));

  writeFileSync(OUT, `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), sights }, null, 1)}\n`);
  const count: Record<string, number> = {};
  for (const s of sights) count[s.kind] = (count[s.kind] ?? 0) + 1;
  console.log(`${sights.length} sights`, count);
  if (dropped.length) console.log(`Dropped ${dropped.length}:\n  ${dropped.join('\n  ')}`);
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
