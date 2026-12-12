/**
 * Places to see in Nepal, for the map's "Sights" layer and /sights: temples,
 * stupas, monasteries, palaces, forts, museums, lakes, waterfalls and caves,
 * a few landmarks, and the World Heritage sites.
 *
 * From Wikidata (CC0): every item in Nepal that Wikidata classes as one of
 * those kinds and that has coordinates AND an article in English Wikipedia.
 * The article is the bar for "worth a pin", and gives each place something to
 * read. It is not a complete list of anything, and the page says so.
 *
 * Wikidata is edited by anyone, and a wrong point inside Nepal looks like any
 * other. So:
 *  - every position is compared with the one its Wikipedia article gives;
 *    where the two differ by more than 2 km the place is left out until
 *    someone decides (sights-curation.json);
 *  - an item with two positions more than 1 km apart is left out the same way;
 *  - anything outside Nepal's outline is left out;
 *  - a position Wikidata holds only to about a kilometre is marked `rough`;
 *  - sights-curation.json holds the hand decisions (drop, corrected position
 *    with its source, name, kind, extra places), so they survive a rebuild.
 * The script prints what it left out and what changed since the last build.
 * Read that, and look at the pins on the map, before committing.
 *
 * World Heritage: Nepal has four inscribed properties (UNESCO). The Kathmandu
 * Valley one (list no. 121) is seven monument zones, named below; each is
 * marked as part of it. The valley itself gets no pin: it is not a place to
 * stand.
 *
 *   npx --yes tsx scripts/map/build-sights.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pointInNepal } from '../../src/lib/open-data-extra';
import { NEPAL_CITIES, nepalTownCoords } from '../../src/lib/nepal-cities';
import { KINDS, KIND_LABEL, type Sight, type SightKind } from '../../src/lib/sights/rules';
import { normalizeName } from '../../src/lib/map/search';

const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';
const OUT = new URL('../../src/lib/sights/index.json', import.meta.url);
const CURATION = new URL('./sights-curation.json', import.meta.url);

/** Wikidata class → our kind. Where an item is several, the first in KINDS order wins. */
const CLASS_KIND: Record<string, SightKind> = {
  Q180987: 'stupa', Q44613: 'monastery', Q5393308: 'buddhist-temple',
  Q842402: 'temple',   // Hindu temple
  Q44539: 'temple',    // temple (the general class: Pashupatinath and Muktinath are only this)
  Q16560: 'palace', Q57821: 'fort', Q33506: 'museum',
  Q34038: 'waterfall', Q35509: 'cave',
  Q23397: 'lake',
  Q5926864: 'lake',    // group of lakes (Gosaikunda, Gokyo)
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

interface Curation {
  include: Record<string, { kind: SightKind; why: string }>;
  /**
   * `alt`: names to add to what search finds it by. `dropAlt`: names Wikidata gives that are not names
   * of this place. `ne`: its Nepali name, or null where Wikidata's is wrong and we have no better.
   */
  fix: Record<string, { lat?: number; lon?: number; name?: string; kind?: SightKind; alt?: string[]; dropAlt?: string[]; ne?: string | null; why: string }>;
  drop: Record<string, string>;
}
const curation = JSON.parse(readFileSync(CURATION, 'utf8')) as Curation;

/** Wikidata's query service has bad minutes: a 5xx or 429 is tried again, three times in all. */
async function getJson<T>(url: string): Promise<T> {
  let last = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(90_000) });
      if (res.ok) return (await res.json()) as T; // a cut-off body throws here and is tried again
      last = `${new URL(url).host} answered ${res.status}`;
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      last = `${new URL(url).host}: ${err instanceof Error ? err.message : String(err)}`;
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 10_000));
  }
  throw new Error(last);
}

type Row = {
  item: { value: string }; lat: { value: string }; lon: { value: string }; prec?: { value: string };
  kind?: { value: string }; article: { value: string }; whs?: { value: string };
};
type NameRow = { item: { value: string }; en?: { value: string }; ne?: { value: string }; alt?: { value: string }; altNe?: { value: string } };
const qid = (uri: string) => uri.split('/').pop()!;

/** Words that say what a place is, not which: never a name to find one place by. */
const GENERIC = new Set([...Object.values(KIND_LABEL), 'Hindu temple', 'Shiva Temple', 'Binayak', 'Mandir', 'Pokhari', 'Tal', 'Taal', 'Gumba', 'Gompa', 'Durbar', 'Park', 'Falls'].map(normalizeName));

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

/** The nearest town; one named in the place's own name wins when it is close ("Aircraft Museum Kathmandu"). */
function nearestTown(at: { lat: number; lon: number }, placeName: string): { name: string; km: number } | null {
  let best: { name: string; km: number } | null = null;
  let named: { name: string; km: number } | null = null;
  for (const c of NEPAL_CITIES) {
    // Towns only (not the district-named entries). Thamel is a neighbourhood of Kathmandu, and
    // Lalitpur and Patan are one city: Patan is the name a visitor uses.
    if (c.slug === 'thamel' || c.slug === 'lalitpur') continue;
    const town = nepalTownCoords(c.name);
    if (!town) continue;
    const d = km(at, town);
    if (!best || d < best.km) best = { name: town.name, km: d };
    if (d <= 20 && new RegExp(`\\b${town.name}\\b`).test(placeName) && (!named || d < named.km)) named = { name: town.name, km: d };
  }
  return named ?? best;
}

/** The position each article gives in English Wikipedia, by title. */
async function wikipediaPoints(titles: string[]): Promise<Map<string, { lat: number; lon: number }>> {
  const out = new Map<string, { lat: number; lon: number }>();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const json = await getJson<{ query?: { normalized?: Array<{ from: string; to: string }>; pages?: Record<string, { title: string; coordinates?: Array<{ lat: number; lon: number; primary?: string }> }> } }>(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=coordinates&coprimary=primary&colimit=max&titles=${encodeURIComponent(batch.join('|'))}`,
    );
    const back = new Map((json.query?.normalized ?? []).map((n) => [n.to, n.from]));
    for (const page of Object.values(json.query?.pages ?? {})) {
      const c = page.coordinates?.[0];
      if (c) out.set(back.get(page.title) ?? page.title, { lat: c.lat, lon: c.lon });
    }
  }
  return out;
}

async function main() {
  const classes = Object.keys(CLASS_KIND).map((c) => `wd:${c}`).join(' ');
  const named = [...Object.keys(VALLEY_ZONES), ...Object.keys(HERITAGE_SITES), ...Object.keys(curation.include)].map((c) => `wd:${c}`).join(' ');
  const { results } = await getJson<{ results: { bindings: Row[] } }>(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(`
    SELECT ?item ?lat ?lon ?prec ?kind ?article ?whs WHERE {
      ?item wdt:P17 wd:Q837.
      { ?item wdt:P31/wdt:P279* ?kind. VALUES ?kind { ${classes} } }
      UNION { ?item wdt:P1435 wd:Q9259. }
      UNION { VALUES ?item { ${named} } }
      ?item p:P625/psv:P625 ?node.
      ?node wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon.
      OPTIONAL { ?node wikibase:geoPrecision ?prec. }
      ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>.
      OPTIONAL { ?item wdt:P1435 wd:Q9259. BIND(true AS ?whs) }
    }`)}`);
  const rows = results.bindings;

  interface Found { id: string; wiki: string; points: Array<{ lat: number; lon: number; rough: boolean }>; kinds: Set<SightKind>; whs: boolean }
  const found = new Map<string, Found>();
  for (const r of rows) {
    const id = qid(r.item.value);
    const e = found.get(id) ?? { id, wiki: decodeURIComponent(r.article.value.split('/wiki/')[1]), points: [], kinds: new Set<SightKind>(), whs: false };
    const lat = Number(r.lat.value), lon = Number(r.lon.value);
    // Wikidata's own statement of how fine the position is, in degrees: a hundredth is about a kilometre.
    const rough = r.prec ? Number(r.prec.value) >= 0.01 : false;
    if (Number.isFinite(lat) && Number.isFinite(lon) && !e.points.some((p) => p.lat === lat && p.lon === lon)) e.points.push({ lat, lon, rough });
    const k = r.kind ? CLASS_KIND[qid(r.kind.value)] : undefined;
    if (k) e.kinds.add(k);
    if (r.whs) e.whs = true;
    found.set(id, e);
  }

  const whs = [...found.values()].filter((e) => e.whs);
  if (whs.length !== 4) throw new Error(`Expected Nepal's 4 World Heritage properties, Wikidata gives ${whs.length}: ${whs.map((e) => e.id).join(', ')}`);
  for (const id of [...Object.keys(VALLEY_ZONES), ...Object.keys(curation.include)]) if (!found.has(id)) throw new Error(`${id} was named but not returned: check its id, coordinates and article`);
  for (const site of whs) if (!Object.hasOwn(HERITAGE_SITES, site.id)) throw new Error(`World Heritage item ${site.id} is not in HERITAGE_SITES: add it`);

  const articlePoint = await wikipediaPoints([...found.values()].map((e) => e.wiki));

  // Other names for search ("Boudhanath" for the article "Boudha Stupa"), and the Nepali name.
  const names = new Map<string, { ne?: string; label?: string; alt: Set<string>; altNe: Set<string> }>();
  const idList = [...found.keys()];
  for (let i = 0; i < idList.length; i += 100) {
    const values = idList.slice(i, i + 100).map((id) => `wd:${id}`).join(' ');
    const { results: nr } = await getJson<{ results: { bindings: NameRow[] } }>(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(`
      SELECT ?item ?en ?ne ?alt ?altNe WHERE {
        VALUES ?item { ${values} }
        { OPTIONAL { ?item rdfs:label ?en. FILTER(LANG(?en) = "en") } OPTIONAL { ?item rdfs:label ?ne. FILTER(LANG(?ne) = "ne") } }
        UNION { ?item skos:altLabel ?alt. FILTER(LANG(?alt) = "en") }
        UNION { ?item skos:altLabel ?altNe. FILTER(LANG(?altNe) = "ne") }
      }`)}`);
    for (const r of nr.bindings) {
      const id = qid(r.item.value);
      const n = names.get(id) ?? { alt: new Set<string>(), altNe: new Set<string>() };
      if (r.ne?.value) n.ne = r.ne.value.trim();
      if (r.en?.value) n.label = r.en.value.trim();
      if (r.alt?.value) n.alt.add(r.alt.value.trim());
      if (r.altNe?.value) n.altNe.add(r.altNe.value.trim());
      names.set(id, n);
    }
  }

  const sights: Sight[] = [];
  const dropped: string[] = [];
  const ids = [...found.keys()].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  for (const id of ids) {
    const e = found.get(id)!;
    const name0 = e.wiki.replace(/_/g, ' ');
    if (Object.hasOwn(curation.drop, id)) { dropped.push(`${id} ${name0}: by hand. ${curation.drop[id]}`); continue; }
    const fix = Object.hasOwn(curation.fix, id) ? curation.fix[id] : undefined;
    const site = e.whs ? HERITAGE_SITES[id] : undefined;
    const zone = Object.hasOwn(VALLEY_ZONES, id) ? VALLEY_ZONES[id] : undefined;
    const included = Object.hasOwn(curation.include, id) ? curation.include[id].kind : undefined;
    const kind = fix?.kind ?? site?.kind ?? zone ?? included ?? KINDS.find((k) => e.kinds.has(k));
    if (!kind) { dropped.push(`${id} ${name0}: no kind`); continue; }

    let at: { lat: number; lon: number; rough: boolean };
    if (fix?.lat != null && fix.lon != null) {
      at = { lat: fix.lat, lon: fix.lon, rough: false };
    } else {
      const points = [...e.points].sort((a, b) => a.lat - b.lat || a.lon - b.lon);
      if (!points.length) { dropped.push(`${id} ${name0}: no position`); continue; }
      const spread = Math.max(...points.map((p) => km(p, points[0])));
      if (spread > 1) { dropped.push(`${id} ${name0}: Wikidata gives ${points.length} positions ${spread.toFixed(1)} km apart (${points.map((p) => `${p.lat},${p.lon}`).join(' / ')}). Pick one in sights-curation.json`); continue; }
      at = points[0];
      // Parks and whole sites are areas: any point within them will do, and the two sources pick different ones.
      const second = articlePoint.get(e.wiki);
      if (second && kind !== 'park' && kind !== 'heritage' && km(at, second) > 2) {
        dropped.push(`${id} ${name0}: Wikidata ${at.lat.toFixed(5)},${at.lon.toFixed(5)} and its Wikipedia article ${second.lat.toFixed(5)},${second.lon.toFixed(5)} are ${km(at, second).toFixed(1)} km apart. Decide in sights-curation.json`);
        continue;
      }
    }
    if (!pointInNepal(at.lon, at.lat)) { dropped.push(`${id} ${name0}: ${at.lat}, ${at.lon} is outside Nepal's outline`); continue; }

    const town = kind === 'park' || kind === 'heritage' ? null : nearestTown(at, fix?.name ?? name0);
    const name = fix?.name ?? name0;
    const known = names.get(id);
    // Other names, for search. Wikidata's label first (it is the one most typed), then its aliases
    // in a fixed order, then ours. Kept only if it adds something: not the name again in other
    // case or accents, not a bare kind word ("Temple"), Latin letters only, a handful at most.
    const dropAlt = new Set((fix?.dropAlt ?? []).map(normalizeName));
    const seen = new Set([normalizeName(name)]);
    const alt: string[] = [];
    for (const a of [known?.label, ...[...(known?.alt ?? [])].sort((x, y) => x.localeCompare(y, 'en')), ...(fix?.alt ?? [])]) {
      if (!a) continue;
      const key = normalizeName(a);
      if (a.length < 3 || a.length > 60 || seen.has(key) || dropAlt.has(key) || GENERIC.has(key) || !/^[\u0020-\u024F]+$/.test(a)) continue;
      seen.add(key);
      alt.push(a);
    }
    const hand = new Set((fix?.alt ?? []).map(normalizeName));
    // At most six from Wikidata; ours are always kept.
    const altKept = [...alt.filter((a) => !hand.has(normalizeName(a))).slice(0, 6), ...alt.filter((a) => hand.has(normalizeName(a)))];

    // The Nepali name: Wikidata's label without an article-title disambiguator ("…, काठमाडौं", "… (दाङ)"),
    // unless we have said otherwise. Other Nepali names and spellings are kept for search.
    const neRaw = fix && 'ne' in fix ? fix.ne : known?.ne;
    const ne = neRaw && /[\u0900-\u097F]/.test(neRaw) ? neRaw.replace(/\s*\(.*\)\s*$/, '').replace(/,\s*[^,]+$/, '').trim() : undefined;
    const altNe = [...(known?.altNe ?? [])].filter((a) => /[\u0900-\u097F]/.test(a) && a.length <= 60 && a !== ne && !dropAlt.has(normalizeName(a))).sort((x, y) => x.localeCompare(y, 'ne')).slice(0, 4);
    sights.push({
      id,
      name,
      kind,
      lat: Math.round(at.lat * 1e5) / 1e5, lon: Math.round(at.lon * 1e5) / 1e5,
      wiki: e.wiki,
      ...(ne ? { ne } : {}),
      ...(altKept.length ? { alt: altKept } : {}),
      ...(altNe.length ? { altNe } : {}),
      ...(site ? { heritage: 'site' as const } : zone ? { heritage: 'zone' as const } : {}),
      ...(site && !site.pin ? { noPin: true } : {}),
      ...(at.rough ? { rough: true } : {}),
      ...(town && town.km <= 20 ? { near: town.name, km: Math.round(town.km) } : {}),
    });
  }
  for (const id of [...Object.keys(curation.fix), ...Object.keys(curation.drop)]) if (!found.has(id)) console.warn(`Note: ${id} is in sights-curation.json but Wikidata no longer returns it.`);
  // By name, then by id: two places can share a name, and the order must not change between runs.
  sights.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));

  const before = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as { sights: Sight[] }).sights : [];
  const was = new Map(before.map((s) => [s.id, s]));
  const now = new Map(sights.map((s) => [s.id, s]));
  const added = sights.filter((s) => !was.has(s.id));
  const removed = before.filter((s) => !now.has(s.id));
  const moved = sights.filter((s) => was.has(s.id) && km(s, was.get(s.id)!) > 0.2);
  // Names are edited on Wikidata too: show what changed, so a bad one is seen before it is committed.
  const renamed = sights.filter((s) => {
    const o = was.get(s.id);
    return o && (o.ne !== s.ne || JSON.stringify(o.alt ?? []) !== JSON.stringify(s.alt ?? []) || JSON.stringify(o.altNe ?? []) !== JSON.stringify(s.altNe ?? []));
  });

  writeFileSync(OUT, `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), sights }, null, 1)}\n`);
  const count: Record<string, number> = {};
  for (const s of sights) count[s.kind] = (count[s.kind] ?? 0) + 1;
  console.log(`${sights.length} sights`, count);
  console.log(`Compared with their Wikipedia articles: ${sights.filter((s) => articlePoint.has(s.wiki)).length} have a position there too.`);
  if (added.length) console.log(`\nNew since the last build (${added.length}):\n  ${added.map((s) => `${s.id} ${s.name} [${s.kind}] ${s.lat},${s.lon}`).join('\n  ')}`);
  if (removed.length) console.log(`\nGone since the last build (${removed.length}):\n  ${removed.map((s) => `${s.id} ${s.name}`).join('\n  ')}`);
  if (moved.length) console.log(`\nMoved more than 200 m (${moved.length}):\n  ${moved.map((s) => `${s.id} ${s.name}: ${km(s, was.get(s.id)!).toFixed(1)} km`).join('\n  ')}`);
  if (renamed.length) console.log(`\nNames changed (${renamed.length}):\n  ${renamed.map((s) => `${s.id} ${s.name}: ${s.ne ?? '-'} | ${(s.alt ?? []).join('; ') || '-'} | ${(s.altNe ?? []).join('; ') || '-'}`).join('\n  ')}`);
  if (dropped.length) console.log(`\nLeft out (${dropped.length}):\n  ${dropped.join('\n  ')}`);
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
