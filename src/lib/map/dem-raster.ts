/** Browser-side loader for terrarium DEM tiles, for the elevation tools. */
import type { Raster } from './elevation';
import { DEM_TILES } from './style';

const cache = new Map<string, Promise<Raster>>();

async function load(z: number, x: number, y: number): Promise<Raster> {
  const url = DEM_TILES.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
  // A stalled tile must not hang the whole profile: after 10 s it counts as
  // missing and the profile is drawn from the tiles that did load.
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`DEM tile ${res.status}`);
  // The pixel values are data, not colour: no colour conversion or alpha premultiply.
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas: OffscreenCanvas | HTMLCanvasElement =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(bmp.width, bmp.height)
      : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as
    | OffscreenCanvasRenderingContext2D
    | CanvasRenderingContext2D
    | null;
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.drawImage(bmp, 0, 0);
  const img = ctx.getImageData(0, 0, bmp.width, bmp.height);
  bmp.close?.();
  return { width: img.width, height: img.height, data: img.data };
}

/** One decoded DEM tile; repeated requests share the same download. */
export function fetchDemRaster(z: number, x: number, y: number): Promise<Raster> {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (!p) {
    p = load(z, x, y);
    cache.set(key, p);
    p.catch(() => cache.delete(key)); // let a failed tile be retried later
    if (cache.size > 400) cache.delete(cache.keys().next().value as string);
  }
  return p;
}
