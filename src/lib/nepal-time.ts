/**
 * Nepal's time and how other places' clocks sit against it. Pure: every
 * function takes the instant, and the time-zone rules come from the runtime's
 * own database (Intl), the same in the browser and in the worker.
 *
 * Nepal Standard Time is UTC+5:45 all year: there is no daylight saving. The
 * difference with a place that has it (Britain, Portugal, North America,
 * south-east Australia) therefore changes twice a year, on that place's
 * dates. `nextChange` finds the next one, so a page can say when.
 */

export const NEPAL_TZ = 'Asia/Kathmandu';

const MIN = 60_000;

export interface Clock {
  /** The civil date there, YYYY-MM-DD. */
  date: string;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday. */
  weekday: number;
}

const FORMATS = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = FORMATS.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    FORMATS.set(tz, f);
  }
  return f;
}

/** The clock and date in a time zone at an instant. */
export function clockParts(tz: string, at: Date): Clock {
  const p: Record<string, number> = {};
  for (const part of formatter(tz).formatToParts(at)) if (part.type !== 'literal') p[part.type] = Number(part.value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
    hour: p.hour, minute: p.minute, second: p.second,
    weekday: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(),
  };
}

/** How far a zone is ahead of UTC at an instant, in minutes (Nepal: 345). */
export function offsetMinutes(tz: string, at: Date): number {
  const c = clockParts(tz, at);
  const [y, m, d] = c.date.split('-').map(Number);
  const asUtc = Date.UTC(y, m - 1, d, c.hour, c.minute, c.second);
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / MIN);
}

/** "UTC+5:45", "UTC−5", "UTC". */
export function offsetLabel(minutes: number): string {
  if (minutes === 0) return 'UTC';
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${minutes > 0 ? '+' : '−'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

/** Minutes a place is ahead of Nepal (negative: behind) at an instant. */
export function diffFromNepal(tz: string, at: Date): number {
  return offsetMinutes(tz, at) - offsetMinutes(NEPAL_TZ, at);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "2 hours 45 minutes"; "15 minutes"; "1 hour". */
export function durationLabel(minutes: number): string {
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return [h ? plural(h, 'hour') : '', m ? plural(m, 'minute') : ''].filter(Boolean).join(' ');
}

/** "2 hours 45 minutes behind Nepal". */
export function diffLabel(minutes: number): string {
  if (minutes === 0) return 'the same time as Nepal';
  return `${durationLabel(minutes)} ${minutes > 0 ? 'ahead of' : 'behind'} Nepal`;
}

/** For a column headed "against Nepal": "2 hours 45 minutes behind", "3 hours 15 minutes ahead", "Same time". */
export function diffShort(minutes: number): string {
  if (minutes === 0) return 'Same time';
  return `${durationLabel(minutes)} ${minutes > 0 ? 'ahead' : 'behind'}`;
}

/** A time on a 12-hour clock: "11:45 am", "12:00 noon", "12:00 midnight". */
export function timeLabel(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, '0');
  if (minute === 0 && hour === 0) return '12:00 midnight';
  if (minute === 0 && hour === 12) return '12:00 noon';
  return `${h12}:${mm} ${hour < 12 ? 'am' : 'pm'}`;
}

export interface ClockChange {
  /** The instant the clocks there move. */
  at: Date;
  /** Minutes ahead of UTC before and after. */
  before: number;
  after: number;
}

/**
 * The next time a zone moves its clocks, within 13 months of `from`; null
 * where it never does. Found by stepping a day at a time, then halving down
 * to the minute.
 */
export function nextChange(tz: string, from: Date): ClockChange | null {
  const before = offsetMinutes(tz, from);
  const DAY = 86_400_000;
  let lo = from.getTime();
  let hi = lo;
  let found = false;
  for (let i = 0; i < 400; i++) {
    hi = lo + DAY;
    if (offsetMinutes(tz, new Date(hi)) !== before) { found = true; break; }
    lo = hi;
  }
  if (!found) return null;
  while (hi - lo > MIN) {
    const mid = lo + Math.floor((hi - lo) / 2 / MIN) * MIN;
    if (offsetMinutes(tz, new Date(mid)) === before) lo = mid; else hi = mid;
  }
  // The change lies in (lo, hi], a minute wide, and clock changes fall on a whole minute: the one in it.
  const at = new Date(Math.floor(hi / MIN) * MIN);
  return { at, before, after: offsetMinutes(tz, at) };
}

/** Waking hours, for "a good time to call": 7 in the morning to 10 at night. */
const AWAKE: [number, number] = [7 * 60, 22 * 60];

export interface HourRow {
  nepalHour: number;
  /** The time in Nepal, and at that moment there. */
  nepal: string;
  there: string;
  /** −1 the day before there, 0 the same day, 1 the day after. */
  day: -1 | 0 | 1;
  /** Between 7 am and 10 pm in both places. */
  awake: boolean;
}

/** Every hour of the day in Nepal with the time it is in another zone, as things stand at `at`. */
export function hourTable(tz: string, at: Date): HourRow[] {
  const diff = diffFromNepal(tz, at);
  return Array.from({ length: 24 }, (_, nepalHour) => {
    const total = nepalHour * 60 + diff;
    const day = total < 0 ? -1 : total >= 1440 ? 1 : 0;
    const t = ((total % 1440) + 1440) % 1440;
    const awake = nepalHour * 60 >= AWAKE[0] && nepalHour * 60 < AWAKE[1] && t >= AWAKE[0] && t < AWAKE[1];
    return { nepalHour, nepal: timeLabel(nepalHour, 0), there: timeLabel(Math.floor(t / 60), t % 60), day: day as -1 | 0 | 1, awake };
  });
}

export interface CallWindow {
  nepalFrom: string; nepalTo: string; thereFrom: string; thereTo: string;
  /** The day there when the window opens: −1 the day before Nepal's, 0 the same, 1 the next. */
  thereDay: -1 | 0 | 1;
}

/**
 * When it is between 7 am and 10 pm in both places, by Nepal's clock and by
 * theirs. One stretch for a place a few hours away; a morning and an evening
 * one where the two days barely overlap.
 */
export function callingHours(tz: string, at: Date): CallWindow[] {
  const diff = diffFromNepal(tz, at);
  const label = (m: number) => { const t = ((m % 1440) + 1440) % 1440; return timeLabel(Math.floor(t / 60), t % 60); };
  // Their waking hours on Nepal's clock, for yesterday's, today's and tomorrow's day there.
  const out: CallWindow[] = [];
  for (const shift of [-1440, 0, 1440]) {
    const from = Math.max(AWAKE[0], AWAKE[0] - diff + shift);
    const to = Math.min(AWAKE[1], AWAKE[1] - diff + shift);
    if (to - from >= 30) out.push({ nepalFrom: label(from), nepalTo: label(to), thereFrom: label(from + diff), thereTo: label(to + diff), thereDay: Math.floor((from + diff) / 1440) as -1 | 0 | 1 });
  }
  return out;
}

/** "12 December 2026" for a YYYY-MM-DD date. */
export function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
