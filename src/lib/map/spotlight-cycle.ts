/**
 * The parts of "Happening now" the map's card needs in the browser: what a
 * card is, how old something is, which card comes next and when. Kept apart
 * from `spotlight.ts` so the town tables stay on the server.
 */

export type SpotKind = 'quake' | 'fire' | 'news' | 'voice' | 'air' | 'weather' | 'river';

export interface Spotlight {
  id: string;
  kind: SpotKind;
  lon: number;
  lat: number;
  /** The small line above the title: "Earthquake", "In the news · Pokhara". */
  label: string;
  title: string;
  /** Set for a Nepali headline, so it is read and set in the right script. */
  lang?: 'ne';
  detail: string | null;
  timeMs: number | null;
  href: string;
  /** Leads off the site (a news article). */
  external: boolean;
  linkLabel: string;
  /** 0 for the first card at a spot, 1 for the next…: their dots are nudged apart. */
  stack: number;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** "5 min ago", "yesterday": how long since something happened. */
export function timeAgo(ms: number, now: number): string {
  const d = now - ms;
  if (d < 90_000) return 'just now';
  if (d < HOUR) return `${Math.round(d / 60_000)} min ago`;
  if (d < DAY) { const h = Math.round(d / HOUR); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  if (d < 2 * DAY) return 'yesterday';
  return `${Math.floor(d / DAY)} days ago`;
}

/**
 * The card to show after the current one: the next (or previous) in the
 * list that is on screen, going round; the current one again if it is the
 * only one on screen; null if none are.
 */
export function nextSpot(list: Spotlight[], currentId: string | null, inView: (s: Spotlight) => boolean, dir: 1 | -1 = 1): Spotlight | null {
  const n = list.length;
  if (n === 0) return null;
  const idx = list.findIndex((s) => s.id === currentId);
  const from = idx === -1 ? (dir === 1 ? -1 : 0) : idx;
  for (let i = 1; i <= n; i++) {
    const cand = list[(((from + dir * i) % n) + n) % n];
    if (inView(cand)) return cand;
  }
  return null;
}

export interface CycleState {
  mode: 'playing' | 'paused' | 'off';
  /** A drawing tool or another popup has the map. */
  blocked: boolean;
  /** The tab is in the background. */
  hidden: boolean;
  /** The pointer is on the card, or focus is in it. */
  holding: boolean;
  now: number;
  /** The reader used the map until this time. */
  quietUntil: number;
  hasCurrent: boolean;
  currentInView: boolean;
  shownAt: number;
  dwellMs: number;
  /** Any card has been shown since the page opened. */
  shownBefore: boolean;
}

/**
 * Whether to move to the next card now. Playing: when the current card has
 * had its time or its dot is off screen. Paused (also the start with reduced
 * motion): one card to begin with, then only when the reader steps.
 */
export function cycleStep(s: CycleState): 'advance' | 'wait' {
  if (s.mode === 'off' || s.blocked || s.hidden || s.holding || s.now < s.quietUntil) return 'wait';
  if (s.mode === 'paused') return !s.hasCurrent && !s.shownBefore ? 'advance' : 'wait';
  if (s.hasCurrent && s.currentInView && s.now - s.shownAt < s.dwellMs) return 'wait';
  return 'advance';
}
