/**
 * "Save image": the map as it is on screen, as a PNG to put in a report, with what a figure needs drawn into it:
 * a title, a scale bar, north, the date and the credit line for every source on the map. Pure parts here; the
 * drawing is in `src/components/map/save-image.tsx`.
 */

/** Metres on the ground for one CSS pixel at a latitude and zoom (MapLibre's 512-pixel tiles). */
export function metresPerPixel(lat: number, zoom: number): number {
  return (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
}

/**
 * A scale bar no longer than `maxPx`: the longest round length (1, 2 or 5 times a power of ten) that fits, its
 * width in pixels and its label in metres or kilometres.
 */
export function scaleBar(mPerPx: number, maxPx: number): { px: number; label: string } {
  const maxM = mPerPx * maxPx;
  const pow = 10 ** Math.floor(Math.log10(maxM));
  const step = [5, 2, 1].map((n) => n * pow).find((m) => m <= maxM) ?? pow;
  const label = step >= 1000 ? `${(step / 1000).toLocaleString('en-US')} km` : `${step.toLocaleString('en-US')} m`;
  return { px: Math.round(step / mPerPx), label };
}

/** The credit line as one tidy line, from the attribution control's text. */
export function creditText(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim();
}

/** How many columns of key entries fit across `avail`, each entry a swatch, a gap and its widest label (1 to 3). */
export function keyColumns(labelWidths: number[], avail: number, swatch: number): number {
  const entry = Math.max(0, ...labelWidths) + swatch * 1.6 + swatch;
  return Math.max(1, Math.min(3, Math.floor(avail / Math.max(1, entry))));
}

/** Browsers refuse canvases past about 16.7 million pixels (Safari): the factor that keeps an image under the limit. */
export const CANVAS_LIMIT = 16_000_000;
export function capScale(w: number, h: number, limit = CANVAS_LIMIT): number {
  return w * h <= limit ? 1 : Math.sqrt(limit / (w * h));
}

/** Splits text into lines no wider than `max`, measured by `width` (a canvas's measureText in use). */
export function wrapText(text: string, max: number, width: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && width(next) > max) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** A file name from the title and the date: `onnepal-map-landslides-2026-12-14.png`. */
export function imageFileName(title: string, date: string): string {
  const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  return `onnepal-map${slug ? `-${slug}` : ''}-${date}.png`;
}

/** The note under the image: when, where from, and the centre of the view, so a figure can be found again. */
export function footNote(dateLabel: string, lat: number, lon: number, zoom: number): string {
  return `Map from onnepal.com/map, ${dateLabel}. Centre ${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E, zoom ${zoom.toFixed(1)}.`;
}
