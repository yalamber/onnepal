/**
 * Marker icons for our own map layers: a summit, a hospital, a clinic, a
 * fire, and the everyday essentials (fuel, bank, cash machine, pharmacy,
 * police, bus park, airport), places to see, what's on (a calendar leaf) and the news (a newspaper). Drawn here as small SVGs and handed to the map at run time, so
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

const badge = (colour: string) => `<rect x="2" y="2" width="20" height="20" rx="5" fill="${colour}" stroke="#fff" stroke-width="1.6"/>`;
const disc = (colour: string) => `<circle cx="12" cy="12" r="10" fill="${colour}" stroke="#fff" stroke-width="1.8"/>`;
const line = (d: string, width: number) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

const calendarLeaf = (colour: string) =>
  `<rect x="3" y="4.6" width="18" height="16.4" rx="3.6" fill="${colour}" stroke="#fff" stroke-width="1.6"/>` +
  '<path d="M3.8 9.6h16.4" stroke="#fff" stroke-width="1.5"/>' +
  line('M8 2.8v3.6M16 2.8v3.6', 1.8) +
  '<path d="m12 11.4 1.1 2.2 2.4.3-1.8 1.7.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.7 2.4-.3z" fill="#fff"/>';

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
  // Everyday essentials: a coloured badge with a white sign.
  'onn-fuel': {
    size: 20,
    body: badge('#b45309') +
      line('M7.6 17.4V8.2a1.2 1.2 0 0 1 1.2-1.2h3.4a1.2 1.2 0 0 1 1.2 1.2v9.2M6.6 17.4h7.8M9.3 9.2h2.4v2.3H9.3z', 1.5) +
      line('M13.4 11.6h1a1 1 0 0 1 1 1v2.5a.9.9 0 0 0 1.8 0v-4.7l-1.5-1.6', 1.3),
  },
  'onn-bank': {
    size: 20,
    body: badge('#1d4ed8') + line('M6 10.2 12 6.6l6 3.6M7.7 10.9v4.8M10.6 10.9v4.8M13.4 10.9v4.8M16.3 10.9v4.8M6.2 17.2h11.6', 1.5),
  },
  'onn-atm': {
    size: 18,
    body: disc('#0e7490') + '<rect x="6.6" y="8.4" width="10.8" height="7.2" rx="1.4" fill="none" stroke="#fff" stroke-width="1.6"/>' + line('M6.6 11.1h10.8', 1.6),
  },
  'onn-pharmacy': { size: 20, body: badge('#15803d') + line('M12 7.4v9.2M7.4 12h9.2', 2.6) },
  'onn-police': {
    size: 20,
    body: '<path d="M12 2.6 20 5.4v5.8c0 4.6-3.3 8-8 10.2-4.7-2.2-8-5.6-8-10.2V5.4z" fill="#1e3a5f" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="m12 7.6 1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z" fill="#fff"/>',
  },
  'onn-bus': {
    size: 20,
    body: badge('#6d28d9') + '<rect x="7" y="6.4" width="10" height="9.6" rx="1.8" fill="none" stroke="#fff" stroke-width="1.6"/>' +
      line('M7 11.3h10', 1.4) + '<circle cx="9.4" cy="17.7" r="1.1" fill="#fff"/><circle cx="14.6" cy="17.7" r="1.1" fill="#fff"/>',
  },
  'onn-airport': {
    size: 22,
    body: disc('#334155') + '<path d="M12 5.2c.7 0 1.1.8 1.1 1.8v3l5 3v1.5l-5-1.5v2.9l1.6 1.2v1.1L12 17.5l-2.7.7v-1.1l1.6-1.2V13l-5 1.5V13l5-3V7c0-1 .4-1.8 1.1-1.8z" fill="#fff"/>',
  },
  // Places to see: a disc with a white sign for each kind; a World Heritage site is a star on gold.
  'onn-sight-sacred': {
    size: 20,
    body: disc('#9a3412') + '<path d="M12 5.4 8 9.2h8zM12 9.6 6.2 14.2h11.6z" fill="#fff"/>' + line('M8.6 14.2v3.6h6.8v-3.6', 1.5),
  },
  'onn-sight-built': {
    size: 20,
    body: disc('#713f12') + line('M7 17.4v-6.8l5-3.6 5 3.6v6.8M10.4 17.4v-3.3a1.6 1.6 0 0 1 3.2 0v3.3', 1.5),
  },
  'onn-sight-water': {
    size: 20,
    body: disc('#0369a1') + line('M6.4 10.4c1.4-1.2 2.8-1.2 4.2 0s2.8 1.2 4.2 0c.9-.8 1.9-1.1 2.8-.8M6.4 14.6c1.4-1.2 2.8-1.2 4.2 0s2.8 1.2 4.2 0c.9-.8 1.9-1.1 2.8-.8', 1.6),
  },
  'onn-sight-wild': {
    size: 20,
    body: disc('#166534') + line('M6.4 16.6h11.2M8 16.6c0-4.6 1.8-7.4 4-7.4s4 2.8 4 7.4', 1.6),
  },
  'onn-sight-heritage': {
    size: 24,
    body: disc('#b45309') + '<path d="m12 6.2 1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z" fill="#fff"/>',
  },
  // What's on: a calendar leaf. Crimson for a festival's own place, teal for an event's town.
  'onn-festival': { size: 24, body: calendarLeaf('#b3253a') },
  'onn-event': { size: 22, body: calendarLeaf('#0c5e6e') },
  // News: a folded newspaper, for a town that recent headlines name.
  'onn-news': {
    size: 22,
    body: badge('#334155') + '<rect x="6" y="6.4" width="12" height="11.2" rx="1" fill="#fff"/>' +
      '<path d="M7.8 8.6h8.4" stroke="#334155" stroke-width="1.6"/>' +
      '<path d="M7.8 11.2h3.6M7.8 13.2h3.6M7.8 15.2h8.4" stroke="#334155" stroke-width="1"/>' +
      '<rect x="12.6" y="10.6" width="3.6" height="3.2" fill="#334155"/>',
  },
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
