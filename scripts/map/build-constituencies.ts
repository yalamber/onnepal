/**
 * Writes public/map-assets/constituencies.json: the outlines of the 165 House of Representatives
 * constituencies (the Constituency Delimitation Commission's 2074 BS description), as a GeoJSON
 * FeatureCollection with each one's slug, name, district, province and number.
 *
 *   npx --yes tsx scripts/map/build-constituencies.ts
 *
 * No openly licensed outline exists, so they are built here from what each constituency is made of:
 * - scripts/data/constituencies/wards.csv: the local levels (and, where a local level is split, the wards)
 *   of each constituency, transcribed from the Election Commission's notice (README.md beside it);
 * - the local-level outlines of Open Knowledge Nepal's Local Boundaries (MIT; map-build/local-level.topojson,
 *   the file scripts/map/fetch-overlays.ts reads, fetched here if missing): a whole local level is its outline;
 * - OpenStreetMap's ward boundaries (ODbL; map-build/osm-wards.json, one Overpass query, fetched here if
 *   missing): a split local level is cut along them. Each piece is the local level's own outline clipped to
 *   the wards' union, so the pieces tile the local level exactly, whatever small gaps the ward data has.
 * Protected areas that the boundary files keep outside every local level (national parks, reserves, the
 * Lumbini Development Area) are drawn with the constituency of their district that they border along the
 * longest line: the notice lists local levels only, so this is OnNepal's choice for the map (`notes`).
 *
 * Shared boundaries are simplified once, so neighbours stay joined. Fails unless there are exactly the 165
 * constituencies of src/lib/elections/hor2026.json, every one of the 753 local levels is assigned (a whole
 * level once, each ward of a split level once, ward counts as src/lib/elections/local2022.json has them),
 * every split level's OpenStreetMap wards are all found and tile it to within `TILE_TOLERANCE`, and the
 * constituencies cover the country without overlapping, before and after simplification.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import ClipperLib from 'clipper-lib';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { polygonAreaSqMeters, type LngLat } from '../../src/lib/map/geo';
import { simplify } from '../../src/lib/map/simplify';
import { MIT_NOTICE } from '../../src/lib/map-downloads';
import hor from '../../src/lib/elections/hor2026.json';
import local from '../../src/lib/elections/local2022.json';


const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' };
const LOCAL_LEVELS_URL = 'https://raw.githubusercontent.com/openknowledgenp/localboundaries/HEAD/public/data/local-level/nepal.topojson';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const WARDS_QUERY = '[out:json][timeout:600];area["ISO3166-1"="NP"][admin_level=2]->.np;relation["boundary"="administrative"]["admin_level"="9"](area.np);out geom;';
const OUT = 'public/map-assets/constituencies.json';
/** Douglas–Peucker tolerance in degrees (about 55 m): fine for a constituency map, and keeps the file under 1.5 MB. */
const TOLERANCE = 0.0005;
/** A split local level's OpenStreetMap wards must cover its outline to within this share of its area. */
const TILE_TOLERANCE = 0.05;
const LOCAL_TYPES = new Set(['Gaunpalika', 'Nagarpalika', 'Upamahanagarpalika', 'Mahanagarpalika']);

const problems: string[] = [];
const T0 = Date.now();
const step = (what: string) => console.log(`  [${((Date.now() - T0) / 1000).toFixed(1)} s] ${what}`);
const fail = (msg: string) => problems.push(msg);
const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
/** As scripts/map/fetch-overlays.ts names districts: "NAWALPARASI_E" → "Nawalparasi East". */
const districtName = (raw: string) => titleCase(raw.replace(/_E$/i, ' East').replace(/_W$/i, ' West'));

// ---- Geometry helpers ------------------------------------------------------------------------------------

type Ring = LngLat[];
type Poly = Ring[]; // outer ring, then holes
type Multi = Poly[];

const ringArea = (r: Ring) => polygonAreaSqMeters(r);
const multiArea = (m: Multi) => m.reduce((s, p) => s + ringArea(p[0]) - p.slice(1).reduce((h, r) => h + ringArea(r), 0), 0);
const km2 = (m2: number) => Math.round(m2 / 1e4) / 100;

// Boolean operations with Clipper (integer coordinates, a tenth of a micro-degree: about 1 cm), which does not
// trip over points a rounding error apart the way floating-point clippers do.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const CL = ClipperLib as any;
const SCALE = 1e7;
type Path = Array<{ X: number; Y: number }>;
function toPaths(m: Multi): Path[] {
  const out: Path[] = [];
  for (const p of m) p.forEach((r, k) => {
    const path: Path = r.slice(0, r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? -1 : undefined)
      .map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }));
    if (path.length < 3) return;
    // Outer rings one way round, holes the other, for the non-zero rule.
    if (CL.Clipper.Orientation(path) !== (k === 0)) path.reverse();
    out.push(path);
  });
  return out;
}
function run(type: number, subject: Multi[], clip: Multi[]): Multi {
  const c = new CL.Clipper();
  for (const m of subject) c.AddPaths(toPaths(m), CL.PolyType.ptSubject, true);
  for (const m of clip) c.AddPaths(toPaths(m), CL.PolyType.ptClip, true);
  const tree = new CL.PolyTree();
  if (!c.Execute(type, tree, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero)) throw new Error('Clipper failed');
  const ring = (path: Path): Ring => {
    const r = path.map((pt) => [pt.X / SCALE, pt.Y / SCALE] as LngLat);
    return [...r, r[0]];
  };
  return (CL.JS.PolyTreeToExPolygons(tree) as Array<{ outer: Path; holes: Path[] }>).map((e) => [ring(e.outer), ...e.holes.map(ring)]);
}
const union = (parts: Multi[]): Multi => run(CL.ClipType.ctUnion, parts.filter((p) => p.length), []);
const intersect = (a: Multi, b: Multi): Multi => (a.length && b.length ? run(CL.ClipType.ctIntersection, [a], [b]) : []);
const subtract = (a: Multi, ...b: Multi[]): Multi => {
  const clip = b.filter((x) => x.length);
  return a.length && clip.length ? run(CL.ClipType.ctDifference, [a], clip) : a;
};

function bboxOf(m: Multi): [number, number, number, number] {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of m) for (const [x, y] of p[0]) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return [w, s, e, n];
}
const bboxesMeet = (a: number[], b: number[]) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

function inRing(pt: LngLat, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inMulti = (pt: LngLat, m: Multi) => m.some((p) => inRing(pt, p[0]) && !p.slice(1).some((h) => inRing(pt, h)));

/** A point inside a polygon: the middle of the widest stretch of the line across its centre. */
function interiorPoint(m: Multi): LngLat {
  const biggest = [...m].sort((a, b) => ringArea(b[0]) - ringArea(a[0]))[0];
  const [w, s, e, n] = bboxOf([biggest]);
  for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const y = s + (n - s) * f;
    const xs: number[] = [];
    for (const ring of biggest) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if ((yi > y) !== (yj > y)) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
      }
    }
    xs.sort((a, b) => a - b);
    let best: LngLat | null = null;
    let width = 0;
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > width) { width = xs[i + 1] - xs[i]; best = [(xs[i] + xs[i + 1]) / 2, y]; }
    if (best) return best;
  }
  return [(w + e) / 2, (s + n) / 2];
}

const latinKey = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/** "tilottama" and "tillotama", "pokhara" and "pokharalekhnath", "illam" and "ilam". */
const sameName = (a: string, b: string) => a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a) || editDistance(a, b) <= Math.max(1, Math.floor(Math.min(a.length, b.length) / 4)));

/** Area-weighted centre, in degrees. */
function centre(m: Multi): LngLat {
  let ax = 0; let ay = 0; let aa = 0;
  for (const p of m) p.forEach((r, k) => {
    let a = 0; let cx = 0; let cy = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
      a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f;
    }
    const sign = (k === 0 ? 1 : -1) * Math.sign(a || 1);
    ax += sign * cx; ay += sign * cy; aa += sign * a;
  });
  return [ax / (3 * aa), ay / (3 * aa)];
}
const r7 = (v: number) => Math.round(v * 1e7) / 1e7;
/** Moved, and on a 1 cm grid: polygon-clipping can fail on points a rounding error apart. */
const shift = (m: Multi, dx: number, dy: number): Multi => m.map((p) => p.map((r) => r.map(([x, y]) => [r7(x + dx), r7(y + dy)] as LngLat)));

// ---- Inputs ----------------------------------------------------------------------------------------------

async function cached(path: string, fetchIt: () => Promise<string>): Promise<string> {
  if (!existsSync(path)) {
    console.log(`fetching ${path}…`);
    writeFileSync(path, await fetchIt());
  }
  return readFileSync(path, 'utf8');
}

async function overpass(query: string): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 6; attempt++) {
    for (const url of OVERPASS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(900_000),
        });
        const text = await res.text();
        if (!res.ok || !text.startsWith('{')) throw new Error(`overpass ${res.status}`);
        JSON.parse(text); // a cut-off answer is retried, not cached
        return text;
      } catch (err) {
        lastErr = err;
      }
    }
    await new Promise((r) => setTimeout(r, 30_000 * 2 ** attempt));
  }
  throw lastErr;
}

interface OsmRelation { id: number; tags: Record<string, string>; members: Array<{ type: string; role: string; geometry?: Array<{ lat: number; lon: number }> }> }

/** Joins a relation's ways into closed rings (ways share end nodes, so their coordinates are equal). */
function assembleRings(ways: LngLat[][]): { rings: Ring[]; gap: number } {
  const left = ways.filter((w) => w.length >= 2).map((w) => [...w]);
  const rings: Ring[] = [];
  const chains: Ring[] = [];
  const same = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1];
  while (left.length) {
    const ring = left.shift()!;
    for (;;) {
      if (ring.length > 3 && same(ring[0], ring[ring.length - 1])) break;
      const end = ring[ring.length - 1];
      const i = left.findIndex((w) => same(w[0], end) || same(w[w.length - 1], end));
      if (i < 0) break;
      const w = left.splice(i, 1)[0];
      ring.push(...(same(w[0], end) ? w : [...w].reverse()).slice(1));
    }
    if (ring.length > 3 && same(ring[0], ring[ring.length - 1])) rings.push(ring);
    else chains.push(ring);
  }
  // A relation with a way missing (it happens in OpenStreetMap) leaves chains that do not close: they are
  // joined end to nearest end and closed with straight lines, and the widest gap bridged is reported.
  let gap = 0;
  if (chains.length) {
    const dist = (a: LngLat, b: LngLat) => Math.hypot((a[0] - b[0]) * 111_320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110_574);
    const ring = chains.shift()!;
    while (chains.length) {
      const end = ring[ring.length - 1];
      let best = 0; let flip = false; let d = Infinity;
      chains.forEach((c, i) => {
        if (dist(end, c[0]) < d) { d = dist(end, c[0]); best = i; flip = false; }
        if (dist(end, c[c.length - 1]) < d) { d = dist(end, c[c.length - 1]); best = i; flip = true; }
      });
      gap = Math.max(gap, d);
      const c = chains.splice(best, 1)[0];
      ring.push(...(flip ? [...c].reverse() : c));
    }
    gap = Math.max(gap, dist(ring[ring.length - 1], ring[0]));
    ring.push(ring[0]);
    if (ring.length > 3) rings.push(ring);
  }
  return { rings, gap };
}

function wardNumber(tags: Record<string, string>): number | null {
  for (const v of [tags.ward, tags['ward:number'], tags.ref]) if (v && /^\d{1,2}$/.test(v.trim())) return Number(v);
  const m = (tags.name ?? tags['name:en'] ?? '').match(/(?:^|[\s-])0*(\d{1,2})\s*$/);
  return m ? Number(m[1]) : null;
}

async function main() {
  const topo = JSON.parse(await cached('map-build/local-level.topojson', async () => {
    const res = await fetch(LOCAL_LEVELS_URL, { headers: UA });
    if (!res.ok) throw new Error(`local-level boundaries: ${res.status}`);
    return res.text();
  })) as Topology;
  const osm = JSON.parse(await cached('map-build/osm-wards.json', () => overpass(WARDS_QUERY))) as { elements: OsmRelation[] };

  // Local levels (whole ones as the boundary files draw them) and the protected areas kept outside them.
  const obj = Object.values(topo.objects)[0] as GeometryCollection;
  const levelShape = new Map<string, Multi>();
  const parks: Array<{ name: string; district: string; shape: Multi }> = [];
  for (const f of (feature(topo, obj) as unknown as { features: Feature<Polygon | MultiPolygon>[] }).features) {
    const p = f.properties as { GaPa_NaPa: string; DISTRICT: string; Type_GN: string };
    const shape = shift((f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as Multi, 0, 0);
    const district = districtName(p.DISTRICT);
    if (LOCAL_TYPES.has(p.Type_GN)) {
      const key = `${district}|${p.GaPa_NaPa.trim()}`;
      levelShape.set(key, [...(levelShape.get(key) ?? []), ...shape]);
    } else parks.push({ name: p.GaPa_NaPa.trim(), district, shape });
  }
  const nationArea = multiArea([...levelShape.values()].flat()) + parks.reduce((s, p) => s + multiArea(p.shape), 0);

  // Ward counts (the Commission's 2022 results) under the boundary files' names.
  const wardCount = new Map<string, number>();
  for (const l of local.levels as Array<{ name: string; boundaryName?: string; district: string; wards: number }>) {
    wardCount.set(`${l.district}|${l.boundaryName ?? l.name}`, l.wards);
  }
  if (wardCount.size !== 753) fail(`Expected 753 local levels in local2022.json, found ${wardCount.size}`);
  for (const k of wardCount.keys()) if (!levelShape.has(k)) fail(`${k}: not in the boundary files`);
  for (const k of levelShape.keys()) if (!wardCount.has(k)) fail(`${k}: in the boundary files, not in local2022.json`);

  // ---- The transcription -----------------------------------------------------------------------------
  const constituencies = (hor.constituencies as Array<{ slug: string; nameEn: string; district: string; province: string; number: number }>);
  const bySlug = new Map(constituencies.map((c) => [c.slug, c]));
  if (bySlug.size !== 165) fail(`Expected 165 constituencies in hor2026.json, found ${bySlug.size}`);
  const rows = readFileSync('scripts/data/constituencies/wards.csv', 'utf8').trim().split('\n').slice(1).map((line) => {
    const [slug, district, level, wards] = line.split(',');
    return { slug, district, level, wards: wards.trim() };
  });
  /** `${district}|${level}` → ward → constituency slug */
  const assigned = new Map<string, Map<number, string>>();
  const levelsOf = new Map<string, Set<string>>();
  for (const r of rows) {
    const c = bySlug.get(r.slug);
    if (!c) { fail(`wards.csv: unknown constituency ${r.slug}`); continue; }
    if (c.district !== r.district) fail(`wards.csv: ${r.slug} is in ${c.district}, not ${r.district}`);
    const key = `${r.district}|${r.level}`;
    const n = wardCount.get(key);
    if (!n) { fail(`wards.csv: ${key} is not a local level`); continue; }
    const wards = r.wards === 'all' ? Array.from({ length: n }, (_, i) => i + 1) : r.wards.split(' ').map(Number);
    const m = assigned.get(key) ?? new Map<number, string>();
    for (const w of wards) {
      if (!Number.isInteger(w) || w < 1 || w > n) fail(`wards.csv: ${key} has ${n} wards, not ward ${w}`);
      else if (m.has(w)) fail(`wards.csv: ${key} ward ${w} is in both ${m.get(w)} and ${r.slug}`);
      else m.set(w, r.slug);
    }
    assigned.set(key, m);
    levelsOf.set(r.slug, (levelsOf.get(r.slug) ?? new Set()).add(key));
  }
  for (const [key, n] of wardCount) {
    const m = assigned.get(key);
    const missing = Array.from({ length: n }, (_, i) => i + 1).filter((w) => !m?.has(w));
    if (missing.length) fail(`${key}: ward${missing.length > 1 ? 's' : ''} ${missing.join(', ')} in no constituency`);
  }
  for (const slug of bySlug.keys()) if (!levelsOf.has(slug)) fail(`${slug}: no local levels in wards.csv`);
  if (problems.length) throw new Error(`\n${problems.join('\n')}`);

  // ---- OpenStreetMap wards of the split local levels ---------------------------------------------------
  const split = [...assigned].filter(([, m]) => new Set(m.values()).size > 1).map(([k]) => k);
  const splitBoxes = split.map((k) => ({ key: k, shape: levelShape.get(k)!, box: bboxOf(levelShape.get(k)!) }));
  const osmWards = new Map<string, Map<number, Multi[]>>();
  let unassembled = 0;
  const bridgedNotes: string[] = [];
  const missingNotes: string[] = [];
  for (const rel of osm.elements) {
    if (rel.tags?.boundary !== 'administrative' || rel.tags?.admin_level !== '9') continue;
    const n = wardNumber(rel.tags);
    const ways = (role: string) => rel.members.filter((m) => m.type === 'way' && (m.role || 'outer') === role && m.geometry)
      .map((m) => m.geometry!.map((g) => [r7(g.lon), r7(g.lat)] as LngLat));
    const outer = assembleRings(ways('outer'));
    const inner = assembleRings(ways('inner'));
    if (!outer.rings.length) { unassembled++; continue; }
    const bridged = Math.max(outer.gap, inner.gap);
    let shape: Multi = union(outer.rings.map((r) => [[r]]));
    if (inner.rings.length) shape = subtract(shape, union(inner.rings.map((r) => [[r]])));
    if (!shape.length) { unassembled++; continue; }
    const box = bboxOf(shape);
    const near = splitBoxes.filter((s) => bboxesMeet(s.box, box));
    if (!near.length) continue;
    // By the local level its name gives ("Waling-04", "12, Butwal"), among the split levels it lies near;
    // only an unnamed ward is placed by a point inside it (the two sources can be a few hundred metres apart,
    // which puts a small ward at an edge into its neighbour).
    const prefix = latinKey((rel.tags.name ?? rel.tags['name:en'] ?? '').replace(/\d+/g, ' '));
    const byName = prefix ? near.filter((s) => sameName(prefix, latinKey(s.key.split('|')[1]))) : [];
    const pt = interiorPoint(shape);
    const home = byName.length === 1 ? byName[0] : byName.length > 1 ? byName.find((s) => inMulti(pt, s.shape)) : near.find((s) => inMulti(pt, s.shape));
    if (!home) continue;
    if (!byName.length && prefix) {
      // Named for a local level that is not split here: a neighbour's ward, whatever point it reaches into.
      continue;
    }
    if (n === null) { console.log(`  skipped: OpenStreetMap relation ${rel.id} (${rel.tags.name}) in ${home.key}, not a numbered ward`); continue; }
    if (bridged > 0) bridgedNotes.push(`${home.key} ward ${n} (relation ${rel.id}): a gap of ${Math.round(bridged)} m in its outline closed with a straight line`);
    const m = osmWards.get(home.key) ?? new Map<number, Multi[]>();
    m.set(n, [...(m.get(n) ?? []), shape]);
    osmWards.set(home.key, m);
  }
  if (unassembled) console.log(`  ${unassembled} OpenStreetMap ward relations have no outline (none is needed below, or it fails)`);
  for (const b of bridgedNotes) console.log(`  ${b}`);

  step('cutting split local levels');
  // ---- Pieces: whole local levels, and split ones cut along the wards -----------------------------------
  const pieces = new Map<string, Multi[]>(); // slug → pieces
  const addPiece = (slug: string, m: Multi) => { if (m.length) pieces.set(slug, [...(pieces.get(slug) ?? []), m]); };
  const tiling: string[] = [];
  const tilingStats: Array<{ key: string; offsetM: number; rawGap: number; gap: number; outside: number; area: number }> = [];
  for (const [key, m] of assigned) {
    const shape = levelShape.get(key)!;
    const slugs = [...new Set(m.values())];
    if (slugs.length === 1) { addPiece(slugs[0], shape); continue; }
    const found = osmWards.get(key) ?? new Map<number, Multi[]>();
    const n = wardCount.get(key)!;
    const missing = Array.from({ length: n }, (_, i) => i + 1).filter((w) => !found.has(w));
    const extra = [...found.keys()].filter((w) => w < 1 || w > n);
    const doubled = [...found].filter(([, s]) => s.length > 1).map(([w]) => w);
    // A ward OpenStreetMap does not have is allowed only if every missing ward is in the same constituency:
    // that constituency then takes what the other constituencies' wards leave of the local level.
    const missingIn = new Set(missing.map((w) => m.get(w)!));
    if (missingIn.size > 1) fail(`${key}: OpenStreetMap has no ward ${missing.join(', ')}, which are in different constituencies`);
    else if (missing.length) missingNotes.push(`${key}: OpenStreetMap has no ward ${missing.join(', ')}; ${[...missingIn][0]} takes what the other constituency's wards leave`);
    if (extra.length) fail(`${key}: OpenStreetMap has wards ${extra.join(', ')}, beyond its ${n}`);
    if (doubled.length) fail(`${key}: OpenStreetMap has ward ${doubled.join(', ')} twice`);
    if (missingIn.size > 1 || extra.length || doubled.length) continue;
    // The two sources are drawn from different surveys and can sit a few hundred metres apart. Where the
    // wards' outline as a whole is offset from the local level's, it is moved onto it (centre on centre)
    // before cutting, so the line between two constituencies keeps its place relative to the local level.
    const allWards = union([...found.values()].map((x) => x[0]));
    const [lx, ly] = centre(shape);
    const [wx, wy] = centre(allWards);
    // With a ward missing the centres do not match, so the outlines' boxes are matched instead.
    const [bw, bs, be, bn] = bboxOf(shape);
    const [ow, os, oe, on] = bboxOf(allWards);
    const [dx, dy] = missing.length ? [(bw + be - ow - oe) / 2, (bs + bn - os - on) / 2] : [lx - wx, ly - wy];
    const offsetM = Math.hypot(dx * 111_320 * Math.cos((ly * Math.PI) / 180), dy * 110_574);
    const rawGap = (multiArea(shape) - multiArea(intersect(shape, allWards))) / multiArea(shape);
    try {
    const groups = slugs.map((slug) => {
      const wards = [...m].filter(([, s]) => s === slug).map(([w]) => w);
      const osmUnion = shift(union(wards.filter((w) => found.has(w)).map((w) => found.get(w)![0])), dx, dy);
      return { slug, wards, osmUnion, inside: intersect(shape, osmUnion) };
    });
    const levelArea = multiArea(shape);
    const wardsArea = multiArea(union(groups.map((g) => g.osmUnion)));
    const coveredArea = multiArea(union(groups.map((g) => g.inside)));
    const outside = (wardsArea - coveredArea) / levelArea;
    const gap = (levelArea - coveredArea) / levelArea;
    tiling.push(`${key}: wards ${(100 * wardsArea / levelArea).toFixed(1)}% of the outline's area; moved ${Math.round(offsetM)} m, ${(100 * rawGap).toFixed(1)}% of the outline uncovered before, ${(100 * gap).toFixed(1)}% after, ${(100 * outside).toFixed(1)}% outside it`);
    tilingStats.push({ key, offsetM, rawGap, gap, outside, area: wardsArea / levelArea });
    if ((gap > TILE_TOLERANCE && !missing.length) || outside > TILE_TOLERANCE) fail(`${key}: its OpenStreetMap wards do not tile it (${tiling[tiling.length - 1]})`);
    // The group with the most of the outline takes what the wards leave uncovered; the others are clipped
    // to the outline and taken out of each other, so the pieces tile the local level exactly.
    groups.sort((a, b) => (missingIn.has(a.slug) ? 1 : 0) - (missingIn.has(b.slug) ? 1 : 0) || multiArea(a.inside) - multiArea(b.inside));
    const taken: Multi[] = [];
    for (const g of groups.slice(0, -1)) {
      const piece = subtract(g.inside, ...taken);
      addPiece(g.slug, piece);
      taken.push(piece);
    }
    addPiece(groups[groups.length - 1].slug, subtract(shape, ...taken));
    } catch (err) { fail(`${key}: cutting failed: ${err instanceof Error ? err.message : err}`); }
  }
  if (problems.length) throw new Error(`\n${problems.join('\n')}`);

  step('protected areas');
  // ---- Protected areas: with the constituency they border along the longest line ------------------------
  const vertexOwner = new Map<string, Map<string, number>>();
  const vkey = (p: LngLat) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
  for (const [slug, list] of pieces) {
    for (const m of list) for (const p of m) for (const r of p) for (const pt of r) {
      const k = vkey(pt);
      const o = vertexOwner.get(k) ?? new Map<string, number>();
      o.set(slug, 1);
      vertexOwner.set(k, o);
    }
  }
  const parkNotes: string[] = [];
  for (const park of parks) {
    const votes = new Map<string, number>();
    for (const p of park.shape) for (const r of p) {
      for (let i = 1; i < r.length; i++) {
        const a = vertexOwner.get(vkey(r[i - 1]));
        const b = vertexOwner.get(vkey(r[i]));
        if (!a || !b) continue;
        const len = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
        for (const slug of a.keys()) if (b.has(slug) && bySlug.get(slug)!.district === park.district) votes.set(slug, (votes.get(slug) ?? 0) + len);
      }
    }
    const best = [...votes].sort((x, y) => y[1] - x[1])[0];
    if (!best) { fail(`${park.name} (${park.district}): borders no constituency of its district`); continue; }
    addPiece(best[0], park.shape);
    const others = [...votes].filter(([s]) => s !== best[0]).map(([s]) => bySlug.get(s)!.nameEn);
    parkNotes.push(`${park.name} (${park.district} part) → ${bySlug.get(best[0])!.nameEn}${others.length ? ` (also borders ${others.join(', ')})` : ''}`);
  }
  if (problems.length) throw new Error(`\n${problems.join('\n')}`);

  step('union per constituency');
  // ---- Constituencies, and the checks before simplifying ----------------------------------------------
  const shapes = new Map<string, Multi>();
  for (const c of constituencies) {
    shapes.set(c.slug, union(pieces.get(c.slug) ?? []));
  }
  step('checks before simplifying');
  // Overlap is measured pair by pair (only neighbours whose boxes meet): one union of the whole country is slow.
  const report = (label: string, all: Map<string, Multi>) => {
    const sum = [...all.values()].reduce((s, m) => s + multiArea(m), 0);
    const list = [...all.values()].map((m) => ({ m, box: bboxOf(m) }));
    let overlap = 0;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      if (bboxesMeet(list[i].box, list[j].box)) overlap += multiArea(intersect(list[i].m, list[j].m));
    }
    const covered = sum - overlap;
    console.log(`  ${label}: constituencies ${km2(sum).toLocaleString('en')} km², their union ${km2(covered).toLocaleString('en')} km², the country ${km2(nationArea).toLocaleString('en')} km²; overlap ${km2(sum - covered)} km², unassigned ${km2(nationArea - covered)} km²`);
    return { sum, covered };
  };
  const before = report('before simplifying', shapes);
  if (Math.abs(before.sum - nationArea) / nationArea > 1e-4) fail(`before simplifying: constituencies cover ${km2(before.sum)} km², the country ${km2(nationArea)} km²`);
  if ((before.sum - before.covered) / nationArea > 1e-5) fail(`before simplifying: constituencies overlap by ${km2(before.sum - before.covered)} km²`);
  if (problems.length) throw new Error(`\n${problems.join('\n')}`);

  step('simplifying');
  // ---- Simplify every shared line once, so neighbours stay joined --------------------------------------
  const q = (v: number) => Math.round(v * 1e6) / 1e6;
  const quant = new Map<string, Multi>();
  for (const [slug, m] of shapes) {
    quant.set(slug, m.map((p) => p.map((r) => r.map(([x, y]) => [q(x), q(y)] as LngLat).filter((pt, i, a) => i === 0 || pt[0] !== a[i - 1][0] || pt[1] !== a[i - 1][1]))));
  }
  const key = (p: LngLat) => `${p[0]},${p[1]}`;
  const neighbours = new Map<string, Set<string>>();
  for (const m of quant.values()) for (const p of m) for (const r of p) {
    for (let i = 0; i < r.length - 1; i++) {
      const a = key(r[i]);
      const b = key(r[i + 1]);
      (neighbours.get(a) ?? neighbours.set(a, new Set()).get(a)!).add(b);
      (neighbours.get(b) ?? neighbours.set(b, new Set()).get(b)!).add(a);
    }
  }
  const fixed = (p: LngLat) => (neighbours.get(key(p))?.size ?? 0) !== 2;
  const less = (a: LngLat, b: LngLat) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const arcCache = new Map<string, LngLat[]>();
  const simplifyArc = (arc: LngLat[]): LngLat[] => {
    const flip = less(arc[arc.length - 1], arc[0]) || (key(arc[0]) === key(arc[arc.length - 1]) && arc.length > 2 && less(arc[arc.length - 2], arc[1]));
    const canon = flip ? [...arc].reverse() : arc;
    const k = canon.map(key).join(';');
    let out = arcCache.get(k);
    if (!out) {
      if (key(canon[0]) === key(canon[canon.length - 1])) {
        // A closed loop with no junction on it: split at its farthest point, as simplifyRing does.
        let far = 1;
        for (let i = 1; i < canon.length - 1; i++) if (Math.hypot(canon[i][0] - canon[0][0], canon[i][1] - canon[0][1]) > Math.hypot(canon[far][0] - canon[0][0], canon[far][1] - canon[0][1])) far = i;
        out = [...simplify(canon.slice(0, far + 1), TOLERANCE), ...simplify(canon.slice(far), TOLERANCE).slice(1)];
      } else out = simplify(canon, TOLERANCE);
      arcCache.set(k, out);
    }
    return flip ? [...out].reverse() : out;
  };
  const simplifyRingShared = (ring: LngLat[]): LngLat[] => {
    const open = ring.slice(0, -1); // the closing point repeats the first
    let start = open.findIndex(fixed);
    if (start < 0) {
      // No junction: start at the lowest point so both sides of a shared loop cut it in the same place.
      start = 0;
      for (let i = 1; i < open.length; i++) if (less(open[i], open[start])) start = i;
      const rot = [...open.slice(start), ...open.slice(0, start), open[start]];
      return simplifyArc(rot);
    }
    const rot = [...open.slice(start), ...open.slice(0, start), open[start]];
    const out: LngLat[] = [rot[0]];
    let from = 0;
    for (let i = 1; i < rot.length; i++) {
      if (i === rot.length - 1 || fixed(rot[i])) {
        out.push(...simplifyArc(rot.slice(from, i + 1)).slice(1));
        from = i;
      }
    }
    return out;
  };
  const r5 = (v: number) => Math.round(v * 1e5) / 1e5;
  const simplified = new Map<string, Multi>();
  for (const [slug, m] of quant) {
    const polys: Multi = [];
    for (const p of m) {
      const rings = p.map(simplifyRingShared).map((r) => r.map(([x, y]) => [r5(x), r5(y)] as LngLat))
        .map((r) => r.filter((pt, i) => i === 0 || pt[0] !== r[i - 1][0] || pt[1] !== r[i - 1][1]));
      if (rings[0].length < 4 || ringArea(rings[0]) < 1e4) continue; // under a hectare: noise
      polys.push([rings[0], ...rings.slice(1).filter((r) => r.length >= 4 && ringArea(r) >= 1e4)]);
    }
    simplified.set(slug, polys);
  }
  const after = report('after simplifying', simplified);
  if (Math.abs(after.sum - nationArea) / nationArea > 0.002) fail(`after simplifying: constituencies cover ${km2(after.sum)} km², the country ${km2(nationArea)} km²`);
  if ((after.sum - after.covered) / nationArea > 0.0005) fail(`after simplifying: constituencies overlap by ${km2(after.sum - after.covered)} km²`);
  for (const [slug, m] of simplified) if (!m.length) fail(`${slug}: nothing left after simplifying`);
  if (problems.length) throw new Error(`\n${problems.join('\n')}`);

  step('writing');
  // Holes and stray pieces smaller than this (0.1 km²) are slivers between neighbours, dropped at the end.
  const SLIVER_M2 = 100_000;
  let droppedHoles = 0;
  let droppedPieces = 0;
  // ---- Write ------------------------------------------------------------------------------------------
  const features = constituencies.map((c) => {
    const m = simplified.get(c.slug)!;
    // GeoJSON's right-hand rule: outer rings anticlockwise, holes clockwise.
    const wind = (r: Ring, ccw: boolean) => {
      let s = 0;
      for (let i = 0; i < r.length - 1; i++) s += (r[i + 1][0] - r[i][0]) * (r[i + 1][1] + r[i][1]);
      return (s < 0) === ccw ? r : [...r].reverse();
    };
    // Slivers left where neighbouring pieces do not meet exactly: holes and stray pieces under SLIVER_M2 would each
    // be drawn as a line inside the constituency. Real holes (an enclave) and real pieces are far larger.
    const kept = m.filter((p, _i, all) => ringArea(p[0]) >= SLIVER_M2 || all.every((q) => ringArea(q[0]) < SLIVER_M2));
    for (const p of m) if (!kept.includes(p)) droppedPieces++;
    const cleaned = kept.map((p) => {
      const holes = p.slice(1).filter((h) => ringArea(h) >= SLIVER_M2);
      droppedHoles += p.length - 1 - holes.length;
      return [p[0], ...holes];
    });
    const polys = cleaned.map((p) => [wind(p[0], true), ...p.slice(1).map((h) => wind(h, false))]);
    return {
      type: 'Feature' as const,
      properties: { slug: c.slug, name: c.nameEn, district: c.district, province: c.province, number: c.number },
      geometry: polys.length === 1 ? { type: 'Polygon' as const, coordinates: polys[0] } : { type: 'MultiPolygon' as const, coordinates: polys },
    };
  });
  const out = {
    type: 'FeatureCollection',
    source: 'House of Representatives constituencies of Nepal as delimited in 2074 BS (2017), built by OnNepal from the local levels and wards each one is made of (scripts/data/constituencies/wards.csv)',
    credit: 'Election Commission of Nepal, constituency delimitation notice 2074; OpenStreetMap contributors (ODbL); Local level boundaries: Open Knowledge Nepal, Local Boundaries (MIT License, Copyright (c) 2015 Camille Diez)',
    licence: 'Open Database License (ODbL) 1.0, as it holds ward boundaries from OpenStreetMap: https://opendatacommons.org/licenses/odbl/1-0/. The local level boundaries come under the MIT notice below, which must be kept with every copy.',
    notes: [
      'Outlines are OnNepal\'s, not official maps: each constituency is the union of the local levels and wards the Constituency Delimitation Commission listed for it, drawn with the boundary files\' local levels and, where a local level is split, OpenStreetMap\'s ward boundaries.',
      `Simplified to about ${Math.round(TOLERANCE * 111_000 / 5) * 5} m; neighbouring constituencies share their simplified boundary.`,
      'Protected areas that the boundary files keep outside every local level are drawn with the constituency of their district that they border along the longest line; the notice lists local levels only:',
      ...parkNotes,
    ],
    mitNotice: MIT_NOTICE,
    features,
  };
  writeFileSync(OUT, JSON.stringify(out));
  const size = readFileSync(OUT).length;
  console.log(tiling.map((t) => `  ${t}`).join('\n'));
  console.log(missingNotes.map((t) => `  ${t}`).join('\n'));
  console.log(parkNotes.map((t) => `  ${t}`).join('\n'));
  console.log(`  slivers dropped: ${droppedHoles} holes and ${droppedPieces} stray pieces under 0.1 km² each`);
  console.log(`Wrote ${features.length} constituencies to ${OUT} (${(size / 1024).toFixed(0)} kB), ${split.length} split local levels`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
