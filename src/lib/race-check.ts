/**
 * Rules for `scripts/check-race-dates.ts`: read the AIMS race association's page for Nepal and the
 * race list of nepalmarathon.run, and say which race dates are not yet events on OnNepal. Pure and
 * tested; the script does the fetching. Nothing here posts anything: events are posted by an admin.
 */

export interface AimsRace {
  name: string;
  /** Calendar date of the next edition, `YYYY-MM-DD`, or null when the source says "to be confirmed". */
  date: string | null;
  url: string;
}

export interface ListedEvent { title: string; startDate: string }

const MONTHS: Record<string, string> = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
  july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
};

function decode(s: string): string {
  return s.replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, '').trim();
}

/** Races on an AIMS country page: each is an `h3` link followed by its "Next … event" line. */
export function parseAimsCountry(html: string): AimsRace[] {
  const races: AimsRace[] = [];
  const re = /<h3[^>]*>\s*<a href="([^"]+)">([\s\S]*?)<\/a>\s*<\/h3>([\s\S]*?)(?=<h3|$)/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const [, url, rawName, rest] = m;
    const next = /Next (confirmed )?event:\s*([^<]*)/.exec(rest);
    if (!next) continue;
    let date: string | null = null;
    if (next[1]) {
      const d = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(next[2]);
      const mm = d ? MONTHS[d[2].toLowerCase()] : undefined;
      if (d && mm) date = `${d[3]}-${mm}-${d[1].padStart(2, '0')}`;
    }
    races.push({ name: decode(rawName), date, url });
  }
  return races;
}

/** One race as nepalmarathon.run's own feed (`/api/v1/events`) gives it. */
export interface NepalMarathonEvent { title?: unknown; eventDate?: unknown; slug?: unknown; status?: unknown }

/**
 * Races from nepalmarathon.run's feed. `eventDate` is the start as a UTC instant; the race's day is
 * Nepal's (5:45 ahead: a 5:30 am start is stored the evening before). Cancelled races are left out.
 */
export function parseNepalMarathon(events: NepalMarathonEvent[]): AimsRace[] {
  return events.flatMap((e): AimsRace[] => {
    if (typeof e.title !== 'string' || typeof e.slug !== 'string' || e.status === 'cancelled') return [];
    const t = typeof e.eventDate === 'string' ? Date.parse(e.eventDate) : NaN;
    const date = Number.isFinite(t) ? new Date(t + 345 * 60_000).toISOString().slice(0, 10) : null;
    return [{ name: e.title.trim(), date, url: `https://nepalmarathon.run/events/${encodeURIComponent(e.slug)}` }];
  });
}

/** Words of a name, lower case, without punctuation or years ("Tenzing-Hillary … 2027" → tenzing hillary …). */
export function nameWords(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && !/^(19|20)\d\d$/.test(w));
}

/**
 * Every word of one name appears in the other, either way round: AIMS adds strap lines
 * ("Lumbini Peace Marathon Running Around Buddha's Home") and we add the year. The shorter name
 * needs two words or more, so a bare "Marathon" matches nothing.
 */
export function sameRace(raceName: string, eventTitle: string): boolean {
  const a = nameWords(raceName);
  const b = nameWords(eventTitle);
  const [short, long] = a.length <= b.length ? [a, new Set(b)] : [b, new Set(a)];
  return short.length >= 2 && short.every((w) => long.has(w));
}

export type RaceStatus =
  | { kind: 'listed'; race: AimsRace }
  | { kind: 'missing'; race: AimsRace }
  | { kind: 'other-date'; race: AimsRace; ours: string[] }
  | { kind: 'unconfirmed'; race: AimsRace };

/** Compare each AIMS race with the events OnNepal lists. Races already held are skipped. */
export function compareRaces(races: AimsRace[], events: ListedEvent[], today: string): RaceStatus[] {
  return races.flatMap((race): RaceStatus[] => {
    if (!race.date) return [{ kind: 'unconfirmed', race }];
    if (race.date < today) return [];
    const ours = events.filter((e) => sameRace(race.name, e.title));
    if (ours.some((e) => e.startDate === race.date)) return [{ kind: 'listed', race }];
    const upcoming = ours.map((e) => e.startDate).filter((d) => d >= today);
    return upcoming.length ? [{ kind: 'other-date', race, ours: upcoming }] : [{ kind: 'missing', race }];
  });
}
