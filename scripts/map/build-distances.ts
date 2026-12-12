/**
 * Road distances from six hub towns to every town we have a page for, each with the line of the
 * road it was measured along.
 *
 *   npx --yes tsx scripts/map/build-distances.ts
 *
 * Worked out by the OSRM routing engine (its public demo server) from roads mapped in
 * OpenStreetMap (ODbL): one route request a second, about 330 pairs. Writes
 * src/lib/distances/index.json and public/map-assets/roads/<a>--<b>.json.
 *
 * Three things the engine gets wrong for Nepal, and what is done about each:
 *  - It will drive through India when that is quicker (Kakarbhitta to Mahendranagar by Uttar
 *    Pradesh). Every line is checked against Nepal's outline; its alternatives and the other
 *    direction are tried; a pair with no route inside Nepal is left out.
 *  - Its driving times assume speeds Nepal's hill roads do not allow (Kathmandu to Pokhara in
 *    under three hours). Only distances are kept.
 *  - A town with no mapped road near its point (Lukla, Namche Bazaar) is snapped to the nearest
 *    road, kilometres away, and given a distance all the same. Those towns get none.
 *
 * The build fails unless the distances match highway lengths that are widely published (KNOWN):
 * check a modelled source against something known before building on it.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nepalTowns } from '../../src/lib/nepal-cities';
import { decodePolyline, encodePolyline } from '../../src/lib/map/hash';
import { simplifyLine } from '../../src/lib/map/saved-routes';
import { haversineMeters, type LngLat } from '../../src/lib/map/geo';
import { NEPAL_OUTLINE } from '../../src/lib/map/nepal-outline';

const OSRM = 'https://router.project-osrm.org';
const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com)' };

/** Parts of a city we have pages for: a distance "from Thamel" is the distance from Kathmandu. */
const NOT_SEPARATE = new Set(['thamel', 'patan']);
/** A town whose point is further than this from any mapped road gets no road distance. */
const MAX_SNAP_M = 750;
/** Distances are held from these towns to every other. */
const HUBS = ['kathmandu', 'pokhara', 'bharatpur', 'biratnagar', 'butwal', 'nepalgunj'];
/** A town counts as on the way when the road passes this close to its point. */
const VIA_M = 2500;
/** A road may run this far outside our simplified outline of Nepal (it follows the border in places) and still count as inside. */
const BORDER_SLACK_KM = 2;

/** Road lengths that are widely published, in km: the build must land within 5% of each. */
const KNOWN: Array<[string, string, number, string]> = [
  ['kathmandu', 'pokhara', 200, 'Prithvi Highway, Kathmandu to Pokhara'],
  ['kathmandu', 'bharatpur', 146, 'Kathmandu to Narayangadh by Mugling'],
  ['pokhara', 'butwal', 160, 'Siddhartha Highway, Pokhara to Butwal'],
];

function insideRing(p: LngLat): boolean {
  let inside = false;
  for (let i = 0, j = NEPAL_OUTLINE.length - 1; i < NEPAL_OUTLINE.length; j = i++) {
    const [xi, yi] = NEPAL_OUTLINE[i];
    const [xj, yj] = NEPAL_OUTLINE[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Kilometres from a point to the outline, near enough for a few kilometres. */
function kmToOutline(p: LngLat): number {
  const kx = 111.32 * Math.cos((p[1] * Math.PI) / 180);
  let best = Infinity;
  for (let i = 0, j = NEPAL_OUTLINE.length - 1; i < NEPAL_OUTLINE.length; j = i++) {
    const ax = (NEPAL_OUTLINE[j][0] - p[0]) * kx, ay = (NEPAL_OUTLINE[j][1] - p[1]) * 110.57;
    const bx = (NEPAL_OUTLINE[i][0] - p[0]) * kx, by = (NEPAL_OUTLINE[i][1] - p[1]) * 110.57;
    const dx = bx - ax, dy = by - ay;
    const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

/** How far the line strays outside Nepal, in km (0 when it stays inside). */
function strayKm(line: LngLat[]): number {
  let worst = 0;
  for (let i = 0; i < line.length; i += 2) if (!insideRing(line[i])) worst = Math.max(worst, kmToOutline(line[i]));
  return worst;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ask<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as T & { code?: string };
      if (body.code !== 'Ok') throw new Error(`OSRM ${body.code}`);
      return body;
    } catch (err) {
      if (attempt >= 3) throw err;
      await sleep(5000 * attempt);
    }
  }
}

interface Route { distance: number; geometry: string }
interface Answer { routes: Route[]; waypoints: Array<{ distance: number }> }

async function main() {
  const towns = nepalTowns().filter((t) => !NOT_SEPARATE.has(t.slug));
  const at = (slug: string) => towns.findIndex((t) => t.slug === slug);
  const pairs: Array<[number, number]> = [];
  for (const hub of HUBS) {
    const h = at(hub);
    if (h < 0) throw new Error(`No such town: ${hub}`);
    towns.forEach((_, i) => {
      if (i === h) return;
      const [a, b] = h < i ? [h, i] : [i, h];
      if (!pairs.some(([x, y]) => x === a && y === b)) pairs.push([a, b]);
    });
  }
  console.log(`${towns.length} towns, ${pairs.length} pairs, one request a second`);

  const routeUrl = (from: number, to: number) =>
    `${OSRM}/route/v1/driving/${towns[from].lon.toFixed(5)},${towns[from].lat.toFixed(5)};${towns[to].lon.toFixed(5)},${towns[to].lat.toFixed(5)}?overview=full&geometries=polyline&alternatives=3`;

  const km: Record<string, number> = {};
  const via: Record<string, string[]> = {};
  const noRoad: Record<string, number> = {};
  const skipped: Record<string, string> = {};
  const files = new Map<string, string>();
  let requests = 0;

  for (const [a, b] of pairs) {
    const key = `${towns[a].slug}--${towns[b].slug}`;
    if (towns[a].slug in noRoad || towns[b].slug in noRoad) continue;
    // The engine's own choice first; then its alternatives and the other direction, for one that stays in Nepal.
    let chosen: { line: LngLat[]; meters: number; note: string } | null = null;
    let stray = 0;
    for (const [from, to, dir] of [[a, b, 'there'], [b, a, 'back']] as const) {
      const ans = await ask<Answer>(routeUrl(from, to));
      requests++;
      await sleep(1100);
      const snaps = [[from, ans.waypoints[0].distance], [to, ans.waypoints[1].distance]] as const;
      for (const [i, m] of snaps) if (m > MAX_SNAP_M) noRoad[towns[i].slug] = Math.round(m);
      if (towns[a].slug in noRoad || towns[b].slug in noRoad) break;
      // In the engine's own order: its first choice if that stays in Nepal, otherwise the first alternative that does.
      for (let n = 0; n < ans.routes.length && !chosen; n++) {
        const line = decodePolyline(ans.routes[n].geometry);
        const out = strayKm(line);
        if (n === 0 && dir === 'there') stray = out;
        if (out <= BORDER_SLACK_KM) {
          chosen = { line: from === a ? line : [...line].reverse(), meters: ans.routes[n].distance, note: n === 0 && dir === 'there' ? '' : `${dir}${n ? `, alternative ${n}` : ''}` };
        }
      }
      if (chosen) break;
    }
    if (towns[a].slug in noRoad || towns[b].slug in noRoad) continue;
    const got = chosen as { line: LngLat[]; meters: number; note: string } | null;
    if (!got) {
      skipped[key] = `every route the engine offers leaves Nepal (the first by ${stray.toFixed(0)} km)`;
      console.log(`  left out: ${key}: ${skipped[key]}`);
      continue;
    }
    if (got.note) console.log(`  ${key}: the engine's first route left Nepal by ${stray.toFixed(1)} km; used ${got.note}: ${(got.meters / 1000).toFixed(0)} km`);
    km[key] = Math.round(got.meters / 1000);
    // Towns of ours the road passes, in the order it reaches them.
    const passed: Array<[number, string]> = [];
    towns.forEach((t, i) => {
      if (i === a || i === b || NOT_SEPARATE.has(t.slug)) return;
      let best = Infinity;
      let where = 0;
      for (let p = 0; p < got.line.length; p += 3) {
        const d = haversineMeters(got.line[p], [t.lon, t.lat]);
        if (d < best) { best = d; where = p; }
      }
      if (best <= VIA_M) passed.push([where, t.slug]);
    });
    if (passed.length) via[key] = passed.sort((x, y) => x[0] - y[0]).map(([, s]) => s);
    // About 30 m of tolerance: every bend that shows on a map of the country.
    files.set(`${key}.json`, JSON.stringify({ line: encodePolyline(simplifyLine(got.line, 0.0003)) }));
  }

  console.log(`${requests} requests. No mapped road within ${MAX_SNAP_M} m of:`, Object.entries(noRoad).map(([s, m]) => `${s} (${m} m)`).join(', ') || 'none');
  for (const [a, b, known, what] of KNOWN) {
    const [x, y] = at(a) < at(b) ? [a, b] : [b, a];
    const got = km[`${x}--${y}`];
    console.log(`  check: ${what}: ${got} km against ${known} km published`);
    if (got == null || Math.abs(got - known) / known > 0.05) throw new Error(`${a} to ${b}: ${got} km is more than 5% from the published ${known} km. Nothing written.`);
  }

  const dir = join('public', 'map-assets', 'roads');
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) if (f.endsWith('.json') && !files.has(f)) rmSync(join(dir, f));
  for (const [f, body] of files) writeFileSync(join(dir, f), body);
  const index = { built: new Date().toISOString().slice(0, 10), towns: towns.map((t) => t.slug), hubs: HUBS, km, via, noRoad, skipped };
  writeFileSync(join('src', 'lib', 'distances', 'index.json'), JSON.stringify(index) + '\n');
  const bytes = [...files.values()].reduce((n, x) => n + x.length, 0);
  console.log(`Wrote ${Object.keys(km).length} distances and lines (${Math.round(bytes / 1024)} KB); ${Object.keys(skipped).length} pairs left out.`);
}

main().catch((err) => { console.error(err instanceof Error ? err.message : err); process.exit(1); });
