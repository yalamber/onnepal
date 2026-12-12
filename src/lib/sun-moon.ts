/**
 * Sunrise, sunset and the moon's phase, worked out here from the standard
 * formulas (the solar position series NOAA's calculator uses, and the main
 * terms of the lunar longitude from Meeus, "Astronomical Algorithms"). No
 * data source: it is arithmetic, good to about a minute for the sun and a
 * quarter of an hour for the instant of a new or full moon.
 *
 * Sunrise and sunset are for a level horizon at sea level, with the usual
 * allowance for refraction: in the hills the sun shows later and goes
 * earlier. Say so where they are shown (`SUN_NOTE`).
 *
 * Pure; days are given as Nepal's calendar date ("2026-12-12").
 */
export const SUN_NOTE = 'Worked out for a level horizon; hills make the sun show later and set earlier.';

const RAD = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);
const norm = (deg: number) => ((deg % 360) + 360) % 360;
/** Julian centuries from J2000 for an instant. */
const centuries = (ms: number) => (ms / 86_400_000 + 2440587.5 - 2451545) / 36525;

/** The sun's apparent longitude, declination and the equation of time (minutes) at an instant. */
function sun(ms: number): { lon: number; decl: number; eot: number } {
  const T = centuries(ms);
  const L0 = norm(280.46646 + T * (36000.76983 + T * 0.0003032));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lon = L0 + C - 0.00569 - 0.00478 * sin(omega);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * cos(omega);
  const decl = Math.asin(sin(eps) * sin(lon)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eot = (4 / RAD) * (y * sin(2 * L0) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L0) - 0.5 * y * y * sin(4 * L0) - 1.25 * e * e * sin(2 * M));
  return { lon: norm(lon), decl, eot };
}

export interface SunTimes {
  /** Epoch milliseconds; null where the sun does not rise or set that day (not in Nepal). */
  sunrise: number | null;
  sunset: number | null;
  /** When the sun is highest. */
  noon: number;
  /** Minutes between sunrise and sunset. */
  daylightMinutes: number | null;
}

/** Sunrise and sunset on a calendar date at a place. `date` is the local date there; longitude places it in the day. */
export function sunTimes(date: string, lat: number, lon: number): SunTimes {
  const dayStart = Date.parse(`${date}T00:00:00Z`);
  // Solar noon in minutes after 00:00 UTC of that date; found twice so the sun's position is taken at noon itself.
  let noonMin = 720 - 4 * lon;
  let s = sun(dayStart + noonMin * 60_000);
  noonMin = 720 - 4 * lon - s.eot;
  s = sun(dayStart + noonMin * 60_000);
  const noon = dayStart + noonMin * 60_000;
  // 90.833°: the sun's upper edge on the horizon, with refraction.
  const cosH = cos(90.833) / (cos(lat) * cos(s.decl)) - Math.tan(lat * RAD) * Math.tan(s.decl * RAD);
  if (cosH > 1 || cosH < -1) return { sunrise: null, sunset: null, noon, daylightMinutes: cosH < -1 ? 1440 : 0 };
  const half = (Math.acos(cosH) / RAD) * 4; // minutes
  return { sunrise: noon - half * 60_000, sunset: noon + half * 60_000, noon, daylightMinutes: Math.round(half * 2) };
}

/** The moon's longitude at an instant, from the largest terms of the series (within a few hundredths of a degree). */
function moonLongitude(ms: number): number {
  const T = centuries(ms);
  const Lp = 218.3164477 + 481267.88123421 * T;
  const D = 297.8501921 + 445267.1114034 * T;
  const M = 357.5291092 + 35999.0502909 * T;
  const Mp = 134.9633964 + 477198.8675055 * T;
  const F = 93.272095 + 483202.0175233 * T;
  const E = 1 - 0.002516 * T;
  const terms =
    6288774 * sin(Mp) + 1274027 * sin(2 * D - Mp) + 658314 * sin(2 * D) + 213618 * sin(2 * Mp) - 185116 * E * sin(M) - 114332 * sin(2 * F)
    + 58793 * sin(2 * D - 2 * Mp) + 57066 * E * sin(2 * D - M - Mp) + 53322 * sin(2 * D + Mp) + 45758 * E * sin(2 * D - M) - 40923 * E * sin(M - Mp)
    - 34720 * sin(D) - 30383 * E * sin(M + Mp) + 15327 * sin(2 * D - 2 * F) - 12528 * sin(Mp + 2 * F) + 10980 * sin(Mp - 2 * F)
    + 10675 * sin(4 * D - Mp) + 10034 * sin(3 * Mp) + 8548 * sin(4 * D - 2 * Mp) - 7888 * E * sin(2 * D + M - Mp) - 6766 * E * sin(2 * D + M)
    - 5163 * sin(D - Mp) + 4987 * E * sin(D + M) + 4036 * E * sin(2 * D - M + Mp) + 3994 * sin(2 * D + 2 * Mp) + 3861 * sin(4 * D) + 3665 * sin(2 * D - 3 * Mp);
  return norm(Lp + terms / 1_000_000);
}

/** How far round its month the moon is: 0° new, 90° first quarter, 180° full, 270° last quarter. */
export function moonAge(ms: number): number {
  return norm(moonLongitude(ms) - sun(ms).lon);
}

/** The share of the moon's face that is lit, 0 to 1. */
export function moonLit(ms: number): number {
  return (1 - cos(moonAge(ms))) / 2;
}

export type PrincipalPhase = 'new' | 'first-quarter' | 'full' | 'last-quarter';
const TARGET: Record<PrincipalPhase, number> = { new: 0, 'first-quarter': 90, full: 180, 'last-quarter': 270 };

/** The next instant after `from` at which the moon reaches a phase, to the minute. */
export function nextPhase(phase: PrincipalPhase, from: number): number {
  // Degrees still to go, always measured forwards: falls steadily to zero, then jumps back to 360.
  const toGo = (ms: number) => norm(TARGET[phase] - moonAge(ms));
  let lo = from;
  let hi = from + 3_600_000;
  // The moon gains about half a degree an hour: step by hours until the jump.
  for (let i = 0; i < 24 * 31 && toGo(hi) <= toGo(lo); i++) { lo = hi; hi += 3_600_000; }
  while (hi - lo > 30_000) {
    const mid = (lo + hi) / 2;
    if (toGo(mid) <= toGo(lo)) lo = mid; else hi = mid;
  }
  return Math.round(hi / 60_000) * 60_000;
}

const NPT_MS = (5 * 60 + 45) * 60_000;
/** The start and end, as instants, of a calendar day in Nepal (UTC+5:45, as it has been since 1986). */
export function nepalDay(date: string): [number, number] {
  const start = Date.parse(`${date}T00:00:00Z`) - NPT_MS;
  return [start, start + 86_400_000];
}

export interface MoonToday {
  /** "Full moon", "Waning crescent"… */
  name: string;
  /** For the two the Nepali calendar names. */
  nameNe: string | null;
  /** Lit share at Nepal's midday, as a whole percent. */
  litPercent: number;
  /** The next new or full moon after the day: which, and the instant. */
  next: { phase: 'new' | 'full'; at: number };
}

const NAMES: Record<PrincipalPhase, [string, string | null]> = {
  new: ['New moon', 'औंसी'], 'first-quarter': ['First quarter', null], full: ['Full moon', 'पूर्णिमा'], 'last-quarter': ['Last quarter', null],
};

/**
 * The moon on a Nepal calendar day. A new, quarter or full moon is named on
 * the day its instant falls; other days are waxing or waning, crescent or
 * gibbous, by where the moon is at midday.
 */
export function moonOn(date: string): MoonToday {
  const [start, end] = nepalDay(date);
  const midday = start + 43_200_000;
  let name = '';
  let nameNe: string | null = null;
  for (const phase of Object.keys(TARGET) as PrincipalPhase[]) {
    const at = nextPhase(phase, start - 60_000);
    if (at >= start && at < end) [name, nameNe] = NAMES[phase];
  }
  if (!name) {
    const age = moonAge(midday);
    name = age < 90 ? 'Waxing crescent' : age < 180 ? 'Waxing gibbous' : age < 270 ? 'Waning gibbous' : 'Waning crescent';
  }
  const nextNew = nextPhase('new', end);
  const nextFull = nextPhase('full', end);
  return {
    name, nameNe, litPercent: Math.round(moonLit(midday) * 100),
    next: nextNew < nextFull ? { phase: 'new', at: nextNew } : { phase: 'full', at: nextFull },
  };
}

/** 6:47 am, in Nepal's time. */
export function nepalClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu' }).toLowerCase();
}
/** 10 h 22 min */
export const daylightWords = (minutes: number): string => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
/** 24 December, by Nepal's calendar. */
export function nepalDayMonth(ms: number): string {
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Kathmandu' });
}

export interface SunMoonToday {
  date: string;
  /** "6:47 am", in Nepal's time; null if the sun does not rise or set. */
  sunrise: string | null;
  sunset: string | null;
  daylight: string | null;
  sun: SunTimes;
  moon: MoonToday;
  /** "Waning crescent" */
  moonName: string;
  /** "new moon on 20 December" */
  moonNext: string;
}

/** Today's sun and moon at a place in Nepal, in words ready to show. `date` is Nepal's calendar date. */
export function sunMoonToday(date: string, lat: number, lon: number): SunMoonToday {
  const s = sunTimes(date, lat, lon);
  const moon = moonOn(date);
  return {
    date,
    sunrise: s.sunrise == null ? null : nepalClock(s.sunrise),
    sunset: s.sunset == null ? null : nepalClock(s.sunset),
    daylight: s.sunrise == null || s.daylightMinutes == null ? null : daylightWords(s.daylightMinutes),
    sun: s, moon,
    moonName: moon.name,
    moonNext: `${moon.next.phase === 'new' ? 'new moon' : 'full moon'} on ${nepalDayMonth(moon.next.at)}`,
  };
}

/** Kathmandu, for the figures given for "Nepal today". */
export const KATHMANDU = { lat: 27.7172, lon: 85.324 };
