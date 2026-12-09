/**
 * Elevation along a line, from terrarium-encoded DEM tiles (AWS Terrain
 * Tiles). Pure: the caller supplies how a tile's pixels are fetched and
 * decoded, so this runs in tests without a browser.
 */
import { haversineMeters, type LngLat } from './geo';

export interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray; // RGBA
}

/** Terrarium: elevation (m) = R·256 + G + B/256 − 32768. */
export function decodeTerrarium(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/**
 * Evenly spaced samples along a line, about every `stepMeters`, never more
 * than `maxSamples`; both ends are always included exactly.
 */
export function densify(line: LngLat[], stepMeters = 30, maxSamples = 2000): { pt: LngLat; dist: number }[] {
  if (line.length === 0) return [];
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + haversineMeters(line[i - 1], line[i]));
  const total = cum[cum.length - 1];
  if (total === 0) return [{ pt: line[0], dist: 0 }];

  const n = Math.max(2, Math.min(maxSamples, Math.ceil(total / stepMeters) + 1));
  const out: { pt: LngLat; dist: number }[] = [];
  let seg = 1;
  for (let k = 0; k < n; k++) {
    if (k === n - 1) {
      out.push({ pt: line[line.length - 1], dist: total });
      break;
    }
    const d = (total * k) / (n - 1);
    while (seg < line.length - 1 && cum[seg] < d) seg++;
    const span = cum[seg] - cum[seg - 1];
    const t = span === 0 ? 0 : (d - cum[seg - 1]) / span;
    const a = line[seg - 1];
    const b = line[seg];
    out.push({ pt: k === 0 ? line[0] : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dist: d });
  }
  return out;
}

function tileCoords(pt: LngLat, z: number): { x: number; y: number; fx: number; fy: number } {
  const n = 2 ** z;
  const xf = ((pt[0] + 180) / 360) * n;
  const latRad = (Math.max(-85.0511, Math.min(85.0511, pt[1])) * Math.PI) / 180;
  const yf = ((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n;
  const x = Math.min(n - 1, Math.max(0, Math.floor(xf)));
  const y = Math.min(n - 1, Math.max(0, Math.floor(yf)));
  return { x, y, fx: xf - x, fy: yf - y };
}

function bilinear(r: Raster, fx: number, fy: number): number {
  const px = Math.min(r.width - 1, Math.max(0, fx * r.width - 0.5));
  const py = Math.min(r.height - 1, Math.max(0, fy * r.height - 0.5));
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(r.width - 1, x0 + 1);
  const y1 = Math.min(r.height - 1, y0 + 1);
  const tx = px - x0;
  const ty = py - y0;
  const at = (x: number, y: number) => {
    const i = (y * r.width + x) * 4;
    return decodeTerrarium(r.data[i], r.data[i + 1], r.data[i + 2]);
  };
  const top = at(x0, y0) * (1 - tx) + at(x1, y0) * tx;
  const bottom = at(x0, y1) * (1 - tx) + at(x1, y1) * tx;
  return top * (1 - ty) + bottom * ty;
}

/**
 * Elevation in metres for each point. Each needed tile is fetched once; if a
 * tile fails, its points come back as NaN and the rest are unaffected.
 */
export async function sampleElevations(
  points: LngLat[],
  getTile: (z: number, x: number, y: number) => Promise<Raster>,
  z = 12,
): Promise<number[]> {
  const coords = points.map((p) => tileCoords(p, z));
  const tiles = new Map<string, Promise<Raster | null>>();
  for (const c of coords) {
    const key = `${c.x}/${c.y}`;
    if (!tiles.has(key)) tiles.set(key, Promise.resolve().then(() => getTile(z, c.x, c.y)).catch(() => null));
  }
  const loaded = new Map<string, Raster | null>();
  await Promise.all([...tiles].map(async ([k, p]) => loaded.set(k, await p)));
  return coords.map((c) => {
    const r = loaded.get(`${c.x}/${c.y}`);
    if (!r) return NaN;
    return Math.round(bilinear(r, c.fx, c.fy) * 10) / 10;
  });
}

/**
 * Total climb/drop and the range. Values are smoothed with a moving average
 * (`window` samples) before summing, or DEM noise inflates the totals; NaN
 * samples (failed tiles) are skipped.
 */
export function profileStats(elev: number[], window = 5): { ascent: number; descent: number; min: number; max: number } {
  const valid = elev.filter((v) => !Number.isNaN(v));
  if (valid.length === 0) return { ascent: 0, descent: 0, min: NaN, max: NaN };
  const half = Math.floor(window / 2);
  const smooth = valid.map((_, i) => {
    const a = Math.max(0, i - half);
    const b = Math.min(valid.length - 1, i + half);
    let sum = 0;
    for (let j = a; j <= b; j++) sum += valid[j];
    return sum / (b - a + 1);
  });
  let ascent = 0;
  let descent = 0;
  for (let i = 1; i < smooth.length; i++) {
    const d = smooth[i] - smooth[i - 1];
    if (d > 0) ascent += d;
    else descent -= d;
  }
  return {
    ascent: Math.round(ascent),
    descent: Math.round(descent),
    min: Math.min(...valid),
    max: Math.max(...valid),
  };
}
