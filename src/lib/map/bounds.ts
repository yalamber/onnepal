/**
 * How far the map may be panned and zoomed out: the view that fits Nepal on this screen, with a margin, and no
 * further. Worked out from the screen's own size, so a tall phone (which needs more latitude to show the whole
 * width of the country) and a wide desktop each get a limit that just holds Nepal. Pure: Web Mercator with
 * MapLibre's 512-pixel tiles.
 */

type Bounds = [[number, number], [number, number]];

const TILE = 512;
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const latOf = (y: number) => (Math.atan(Math.sinh(y)) * 180) / Math.PI;

/** The longitude and latitude a view of `width` × `height` pixels covers at `zoom`, centred on `center`. */
export function viewBounds(center: [number, number], zoom: number, width: number, height: number): Bounds {
  const world = TILE * 2 ** zoom; // pixels round the world
  const dLon = (width / world) * 360;
  const dY = (height / world) * 2 * Math.PI; // in Mercator radians
  const y = mercY(center[1]);
  return [[center[0] - dLon / 2, latOf(y - dY / 2)], [center[0] + dLon / 2, latOf(y + dY / 2)]];
}

export interface Padding { top: number; bottom: number; left: number; right: number }
const pad = (p: number | Padding): Padding => (typeof p === 'number' ? { top: p, bottom: p, left: p, right: p } : p);

/** The zoom at which `bounds` just fits a view of `width` × `height` pixels, less `padding`. */
export function fitZoom(bounds: Bounds, width: number, height: number, padding: number | Padding = 0): number {
  const [[w, s], [e, n]] = bounds;
  const p = pad(padding);
  const innerW = Math.max(1, width - p.left - p.right);
  const innerH = Math.max(1, height - p.top - p.bottom);
  const zx = Math.log2((innerW * 360) / ((e - w) * TILE));
  const zy = Math.log2((innerH * 2 * Math.PI) / ((mercY(n) - mercY(s)) * TILE));
  return Math.min(zx, zy);
}

/**
 * The limit for a screen: the view that fits `nepal` (with `padding` pixels round it), widened by `margin` of its
 * size on each side; and the lowest zoom, a little below the fit, so the whole country can always be seen.
 */
export function nepalLimits(nepal: Bounds, width: number, height: number, padding: number | Padding = 24, margin = 0.1): { maxBounds: Bounds; minZoom: number } {
  const z = fitZoom(nepal, width, height, padding);
  const center: [number, number] = [(nepal[0][0] + nepal[1][0]) / 2, latOf((mercY(nepal[0][1]) + mercY(nepal[1][1])) / 2)];
  const [[w, s], [e, n]] = viewBounds(center, z, width, height);
  const dx = (e - w) * margin;
  const dy = (n - s) * margin;
  return { maxBounds: [[w - dx, s - dy], [e + dx, n + dy]], minZoom: z - Math.log2(1 + 2 * margin) };
}
