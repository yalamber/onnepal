/**
 * What the map's pins and card need in the browser: the shape of a story
 * and the small pure helpers that lay pins out and word the card. Kept
 * free of imports on purpose: it ships in the map's chunk, and the town
 * list and headline matching (map-stories.ts) must stay on the server.
 */

export type StoryKind = 'quake' | 'fire' | 'news' | 'voice';

export interface MapStory {
  id: string;
  kind: StoryKind;
  lat: number;
  lon: number;
  title: string;
  detail: string;
  /** When it happened or was published (ms); null when unknown. */
  whenMs: number | null;
  href: string;
  /** Leaves the site (a publisher's page). */
  external?: boolean;
  /** The place it is pinned to, when that is a named town. */
  place?: string;
  /** Language of the title, for the right typeface. */
  lang?: 'en' | 'np';
}

export const STORY_LABEL: Record<StoryKind, string> = { quake: 'Earthquake', fire: 'Fires', news: 'News', voice: 'Voice' };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Where the nth pin at a spot sits, in pixels: the first on it, the rest in rings around it. */
export function slotOffset(slot: number): [number, number] {
  if (slot <= 0) return [0, 0];
  const ring = Math.floor((slot - 1) / 3);
  // Three to a ring; each ring is turned so its pins fall between those of the ring inside it.
  const angle = ((slot - 1) * 120 - 90 + 60 * ring) * (Math.PI / 180);
  const r = 20 + 8 * ring;
  return [Math.round(r * Math.cos(angle)), Math.round(r * Math.sin(angle))];
}

/**
 * Pins that would land on top of each other on screen are fanned out
 * around the first of them. Takes each pin's screen position and returns
 * how far to shift it, in pixels. Run again when the zoom changes: towns a
 * few kilometres apart overlap on a map of the whole country and separate
 * when the visitor zooms in.
 */
export function fanOut(points: Array<[number, number]>, gap = 20): Array<[number, number]> {
  const spots: Array<{ at: [number, number]; n: number }> = [];
  return points.map((p) => {
    const spot = spots.find((s) => Math.hypot(s.at[0] - p[0], s.at[1] - p[1]) < gap);
    if (!spot) { spots.push({ at: p, n: 1 }); return [0, 0]; }
    const [dx, dy] = slotOffset(spot.n++);
    return [Math.round(spot.at[0] - p[0]) + dx, Math.round(spot.at[1] - p[1]) + dy];
  });
}

/** The time to show on a card: nothing for a story more than a month old (a voice can be). */
export function storyTime(whenMs: number | null, now: number): string | null {
  return whenMs == null || now - whenMs > 31 * DAY ? null : timeAgo(whenMs, now);
}

/** "3 hours ago", for the card's corner. */
export function timeAgo(whenMs: number, now: number): string {
  const d = Math.max(0, now - whenMs);
  if (d < 90_000) return 'just now';
  if (d < HOUR) return `${Math.floor(d / 60_000)} minutes ago`;
  const h = Math.floor(d / HOUR);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const days = Math.floor(d / DAY);
  return days <= 1 ? 'yesterday' : `${days} days ago`;
}

/** The next story after `from` that is in view, going round; `from` itself if it is the only one; -1 if none. */
export function nextVisible(stories: MapStory[], from: number, visible: (s: MapStory) => boolean): number {
  const n = stories.length;
  for (let step = 1; step <= n; step++) {
    const i = (((from + step) % n) + n) % n;
    if (visible(stories[i])) return i;
  }
  return -1;
}
