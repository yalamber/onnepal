/**
 * Writes src/lib/districts/news-names.json: for each of the 77 districts, the names headlines use for
 * it (English and Nepali) and a point inside it, for the map's "News" layer.
 *
 *   npx --yes tsx scripts/data/build-district-names.ts
 *
 * Nepali names are Wikidata's labels (CC0), with the item id; other spellings are added by hand below.
 * The point is worked out from the district outlines in map-build/districts.geojson (run
 * scripts/map/fetch-overlays.ts first): the centre of the outline, or, where that falls outside (a
 * crescent-shaped district), the middle of the widest stretch of the district on that line of latitude.
 * Fails unless all 77 districts are matched.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import { districtSlug, ALSO_WRITTEN } from '../../src/lib/districts/rules';

const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)', Accept: 'application/sparql-results+json' };
const QUERY = `SELECT ?d ?en ?ne WHERE { ?d wdt:P31 wd:Q2537537; wdt:P17 wd:Q837. FILTER NOT EXISTS { ?d wdt:P576 ?end }
  ?d rdfs:label ?en FILTER(lang(?en)="en") ?d rdfs:label ?ne FILTER(lang(?ne)="ne") }`;

/** Wikidata's English label → our slug, where the boundary files spell it otherwise. */
const WIKIDATA_SLUG: Record<string, string> = {
  Chitwan: 'chitawan', Kavrepalanchok: 'kabhrepalanchok', Kapilvastu: 'kapilbastu', Makwanpur: 'makawanpur',
  Sindhupalchowk: 'sindhupalchok', Tanahun: 'tanahu', Tehrathum: 'terhathum', Nawalpur: 'nawalparasi-east',
  Parasi: 'nawalparasi-west', 'Eastern Rukum': 'rukum-east', 'Western Rukum': 'rukum-west',
};

/**
 * Nepali names, by slug, used in place of Wikidata's label (the two halves of Nawalparasi and Rukum, whose
 * bare names would be either) or beside it (spellings with ं for ँ or ङ्, and short names in common use).
 */
const NE_INSTEAD: Record<string, string[]> = {
  'nawalparasi-east': ['नवलपरासी पूर्व', 'नवलपुर'],
  'nawalparasi-west': ['नवलपरासी पश्चिम', 'परासी'],
  'rukum-east': ['पूर्वी रुकुम', 'रुकुम पूर्व'],
  'rukum-west': ['पश्चिमी रुकुम', 'रुकुम पश्चिम'],
};
const NE_ALSO: Record<string, string[]> = {
  kabhrepalanchok: ['काभ्रे'], okhaldhunga: ['ओखलढुंगा'], syangja: ['स्याङजा', 'स्यांजा'], sankhuwasabha: ['संखुवासभा'],
  tanahu: ['तनहूँ'], kathmandu: ['काठमाडौँ', 'काठमाण्डौ'], panchthar: ['पांचथर'], arghakhanchi: ['अर्घाखांची'],
  banke: ['बांके'], chitawan: [], sindhupalchok: ['सिन्धुपाल्चोक'], makawanpur: ['मकवानपुर'], kapilbastu: ['कपिलबस्तु'],
};
/** Nepali names that are usually another word: पर्वत is "mountain". */
const NE_SKIP = new Set(['पर्वत']);
/** English names for the two halves of Nawalparasi and Rukum: the bare name would be either. */
const EN_EXTRA: Record<string, string[]> = {
  'nawalparasi-east': ['Nawalparasi East', 'East Nawalparasi'], 'nawalparasi-west': ['Nawalparasi West', 'West Nawalparasi'],
  'rukum-east': ['Rukum East', 'East Rukum'], 'rukum-west': ['Rukum West', 'West Rukum'],
};

type Ring = Position[];

function inRing([x, y]: Position, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inside(p: Position, poly: Ring[]): boolean {
  return inRing(p, poly[0]) && !poly.slice(1).some((h) => inRing(p, h));
}

function area(ring: Ring): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return a / 2;
}

function centroid(ring: Ring): Position {
  let cx = 0; let cy = 0; const a = area(ring);
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    cx += (ring[j][0] + ring[i][0]) * f; cy += (ring[j][1] + ring[i][1]) * f;
  }
  return [cx / (6 * a), cy / (6 * a)];
}

/** A point inside the largest piece of the district. */
function pointInside(g: Polygon | MultiPolygon): Position {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const poly = polys.reduce((a, b) => (Math.abs(area(b[0])) > Math.abs(area(a[0])) ? b : a));
  const c = centroid(poly[0]);
  if (inside(c, poly)) return c;
  // On the centre's line of latitude, the middle of the widest stretch inside the district.
  const xs: number[] = [];
  for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
      if ((yi > c[1]) !== (yj > c[1])) xs.push(((xj - xi) * (c[1] - yi)) / (yj - yi) + xi);
    }
  }
  xs.sort((a, b) => a - b);
  let best: Position | null = null; let width = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] - xs[i] > width) { width = xs[i + 1] - xs[i]; best = [(xs[i] + xs[i + 1]) / 2, c[1]]; }
  }
  if (!best || !inside(best, poly)) throw new Error('no point inside');
  return best;
}

async function main() {
  const res = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(QUERY)}`, { headers: UA, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Wikidata: HTTP ${res.status}`);
  const rows = ((await res.json()) as { results: { bindings: Array<Record<string, { value: string }>> } }).results.bindings;
  const wd = new Map<string, { qid: string; en: string; ne: string }>();
  for (const r of rows) {
    const en = r.en.value.replace(/ District$/, '');
    const slug = WIKIDATA_SLUG[en] ?? districtSlug(en);
    wd.set(slug, { qid: r.d.value.split('/').pop()!, en, ne: r.ne.value.replace(/ जिल्ला$/, '') });
  }

  const shapes = (JSON.parse(readFileSync('map-build/districts.geojson', 'utf8')) as FeatureCollection<Polygon | MultiPolygon>).features;
  const out = shapes.map((f) => {
    const name = String(f.properties!.name);
    const slug = districtSlug(name);
    const w = wd.get(slug);
    if (!w) throw new Error(`No Wikidata item for ${name} (${slug})`);
    const [lon, lat] = pointInside(f.geometry);
    const ne = (NE_INSTEAD[slug] ?? [w.ne, ...(NE_ALSO[slug] ?? [])]).filter((n) => !NE_SKIP.has(n));
    const en = [...new Set([...(EN_EXTRA[slug] ?? [name, w.en]), ...(ALSO_WRITTEN[slug] ?? [])])];
    return { slug, name, qid: w.qid, en, ne: [...new Set(ne)], lat: +lat.toFixed(4), lon: +lon.toFixed(4) };
  }).sort((a, b) => a.slug.localeCompare(b.slug));
  if (out.length !== 77) throw new Error(`Expected 77 districts, found ${out.length}`);
  writeFileSync('src/lib/districts/news-names.json', `${JSON.stringify({ source: 'Nepali names: Wikidata (CC0), by item id; points: OnNepal, from the district outlines', districts: out }, null, 1)}\n`);
  console.log(`Wrote ${out.length} districts`);
  for (const d of out) console.log(d.slug.padEnd(18), d.en.join(' / ').padEnd(40), d.ne.join(' / '));
}

main().catch((e) => { console.error(e); process.exit(1); });
