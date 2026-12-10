/**
 * Terrain tiles for the build scripts: each tile is fetched once, a few at a
 * time, decoded, and cached under map-build/dem-cache/.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Raster } from '../../src/lib/map/elevation';
import { DEM_TILES } from '../../src/lib/map/style';
import { decodePng } from '../../src/lib/treks/png';

const BUILD = new URL('../../map-build/', import.meta.url);
const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' };
const cacheDir = new URL('dem-cache/', BUILD);
mkdirSync(cacheDir, { recursive: true });

let running = 0;
const waiting: Array<() => void> = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= 4) await new Promise<void>((go) => waiting.push(go));
  running++;
  try {
    return await task();
  } finally {
    running--;
    waiting.shift()?.();
  }
}
const rasters = new Map<string, Promise<Raster>>();
export function getTile(z: number, x: number, y: number): Promise<Raster> {
  const key = `${z}-${x}-${y}`;
  let hit = rasters.get(key);
  if (!hit) {
    hit = limited(async () => {
      const file = new URL(`${key}.png`, cacheDir);
      let bytes: Uint8Array | null = existsSync(file) ? new Uint8Array(readFileSync(file)) : null;
      for (let attempt = 0; !bytes && attempt < 2; attempt++) {
        try {
          const res = await fetch(DEM_TILES.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), { headers: UA, signal: AbortSignal.timeout(20_000) });
          if (res.ok) {
            bytes = new Uint8Array(await res.arrayBuffer());
            writeFileSync(file, bytes);
          }
        } catch {
          // try once more, then give up on this tile
        }
      }
      if (!bytes) throw new Error(`terrain tile ${key} unavailable`);
      const png = decodePng(bytes);
      return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length) };
    });
    rasters.set(key, hit);
  }
  return hit;
}
