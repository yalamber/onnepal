/**
 * Marker icons for our own map layers: a summit, a hospital, a clinic and
 * a fire. Drawn here as small SVGs and handed to the map at run time, so
 * they need no sprite sheet. Each is a 24×24 drawing shown at `size`
 * pixels; ids start with "onn-" to keep clear of the basemap's sprite.
 *
 * A hospital is a white H on a red square, not a red cross on white: that
 * emblem belongs to the Red Cross and is protected by law.
 */

interface MapIcon { size: number; body: string }

const FLAME = 'M12 2.4c.5 3.3 2.5 4.8 3.9 6.8 1.3 1.9 2.1 3.6 2.1 5.6a6 6 0 0 1-12 0c0-1.8.7-3.3 1.9-4.5.3 1.3.9 2.1 1.9 2.5-.6-3.6.6-7.3 2.2-10.4z';
const flame = (colour: string) =>
  `<path d="${FLAME}" fill="${colour}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>` +
  '<path d="M12 13.4c1.2 1.1 1.9 2.2 1.9 3.5a1.9 1.9 0 0 1-3.8 0c0-1.3.7-2.4 1.9-3.5z" fill="#fde9b8"/>';

export const MAP_ICONS = {
  'onn-peak': {
    size: 22,
    body: '<path d="M12 3.2 21.6 20.2H2.4z" fill="#44403c" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="M12 5.4 14.7 10.2l-1.5 1-1.2-1.1-1.2 1.1-1.5-1z" fill="#fff"/>',
  },
  'onn-hospital': {
    size: 22,
    body: '<rect x="2" y="2" width="20" height="20" rx="5" fill="#be123c" stroke="#fff" stroke-width="1.6"/>' +
      '<path d="M8.2 7v10M15.8 7v10M8.2 12h7.6" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>',
  },
  'onn-clinic': {
    size: 18,
    body: '<circle cx="12" cy="12" r="10" fill="#d6457a" stroke="#fff" stroke-width="1.8"/>' +
      '<path d="M12 7.2v9.6M7.2 12h9.6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>',
  },
  'onn-fire': { size: 22, body: flame('#c47a1d') },
  'onn-fire-recent': { size: 22, body: flame('#b3253a') },
} as const satisfies Record<string, MapIcon>;

export type MapIconId = keyof typeof MAP_ICONS;

export function isMapIcon(id: string): id is MapIconId {
  return Object.hasOwn(MAP_ICONS, id);
}

/** The icon as an SVG document, `scale` times its shown size (for sharp screens). */
export function iconSvg(id: MapIconId, scale: number): string {
  const px = MAP_ICONS[id].size * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 24 24">${MAP_ICONS[id].body}</svg>`;
}

/** The same as an address an <img> or the map can load without a request. */
export function iconDataUrl(id: MapIconId, scale: number): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg(id, scale))}`;
}

/** Every icon of ours that a set of layers names in `icon-image`, however the expression is written. */
export function iconsUsedIn(layers: Array<{ layout?: unknown }>): MapIconId[] {
  const found = new Set<MapIconId>();
  const walk = (v: unknown) => {
    if (typeof v === 'string') { if (isMapIcon(v)) found.add(v); } else if (Array.isArray(v)) v.forEach(walk);
  };
  for (const l of layers) walk((l.layout as Record<string, unknown> | undefined)?.['icon-image']);
  return [...found];
}
