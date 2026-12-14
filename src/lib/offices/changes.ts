/**
 * Changes to who holds an office, after an election: someone left it (resigned, died, was suspended or removed,
 * moved to another office) or someone took it (won a by-election, was appointed, took charge as acting holder, was
 * reinstated). Members suggest them with a link to an official source; nothing counts until an admin approves it.
 * Pure and tested; queries in src/lib/db/queries/office-changes.ts.
 *
 * The holder now is worked out from the election result and the approved changes in date order (`timeline`).
 */
import { plain, publicUrl, siteOf } from '@/lib/candidate-news';

export type ChangeKind = 'left' | 'took';
export type ChangeStatus = 'pending' | 'approved' | 'rejected';

/** Why a holder left, as shown: "Resigned". */
export const LEFT_REASONS = {
  resigned: 'Resigned',
  died: 'Died',
  suspended: 'Suspended',
  removed: 'Removed from office',
  disqualified: 'Disqualified',
  moved: 'Took another office',
  'term-ended': 'Term ended',
} as const;
/** How someone took office, as shown: "Won a by-election". */
export const TOOK_HOW = {
  'by-election': 'Won a by-election',
  elected: 'Elected',
  appointed: 'Appointed',
  acting: 'Took charge as acting holder',
  reinstated: 'Reinstated',
} as const;
export type LeftReason = keyof typeof LEFT_REASONS;
export type TookHow = keyof typeof TOOK_HOW;

export const CHANGE_NOTE_MAX = 300;
export const CHANGE_NAME_MAX = 120;
/** Suggestions one member may have waiting at once, and send in a day: each notifies every admin. */
export const MAX_PENDING_CHANGES = 10;
export const MAX_CHANGES_PER_DAY = 20;

export interface CleanChange {
  kind: ChangeKind;
  reason: LeftReason | TookHow;
  /** For "took": the new holder. For "left": the holder who left, as the member names them (a check for the reviewer). */
  personEn: string;
  personNe: string;
  party: string;
  /** The day it happened, YYYY-MM-DD. */
  date: string;
  sourceUrl: string;
  sourceSite: string;
  note: string;
}

/** A recorded change as the timeline reads it. */
export interface Change {
  id: string;
  kind: ChangeKind;
  reason: string;
  personEn: string;
  personNe: string;
  party: string;
  date: string;
  sourceUrl: string;
  sourceSite: string;
  note: string;
  createdAt: number;
}

/** What a stored reason reads as: only the listed keys, never one inherited from Object ("toString"). */
export const leftLabel = (r: string) => (Object.hasOwn(LEFT_REASONS, r) ? LEFT_REASONS[r as LeftReason] : 'Left office');
export const tookLabel = (r: string) => (Object.hasOwn(TOOK_HOW, r) ? TOOK_HOW[r as TookHow] : 'Took office');

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
export function validDay(s: string): boolean {
  const m = ISO.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === s;
}

/**
 * A suggestion as it may be stored, or what is wrong with it. `earliest` is the first day a change can be on (the
 * election's polling day, or the Constitution's for offices with no election here); `today` is Nepal's date.
 */
export function cleanChange(body: Record<string, unknown>, o: { earliest: string; today: string }): { ok: true; value: CleanChange } | { ok: false; error: string } {
  const kind = body.kind;
  if (kind !== 'left' && kind !== 'took') return { ok: false, error: 'Say whether someone left the office or took it.' };
  const reason = typeof body.reason === 'string' ? body.reason : '';
  if (kind === 'left' ? !Object.hasOwn(LEFT_REASONS, reason) : !Object.hasOwn(TOOK_HOW, reason)) return { ok: false, error: kind === 'left' ? 'Say why they left.' : 'Say how they took the office.' };
  const personEn = plain(body.personEn, CHANGE_NAME_MAX);
  const personNe = plain(body.personNe, CHANGE_NAME_MAX);
  if (kind === 'took' && personEn.length < 3) return { ok: false, error: 'Give the name of the person who took the office.' };
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  if (!validDay(date)) return { ok: false, error: 'Give the date it happened.' };
  if (date < o.earliest) return { ok: false, error: `That is before ${o.earliest}, the earliest date recorded for this office.` };
  if (date > o.today) return { ok: false, error: 'That date has not come yet.' };
  const u = publicUrl(body.sourceUrl);
  if (!u) return { ok: false, error: 'Give the full web address of the source, starting with https:// or http://.' };
  return {
    ok: true,
    value: {
      kind, reason: reason as LeftReason | TookHow, personEn, personNe, party: plain(body.party, CHANGE_NAME_MAX), date,
      sourceUrl: u.toString(), sourceSite: siteOf(u), note: plain(body.note, CHANGE_NOTE_MAX),
    },
  };
}

/** Sources that settle a change on their own: the Government's and Parliament's sites, the Election Commission's. */
export const officialSource = (site: string) => /(^|\.)gov\.np$/.test(site);

export interface TimelineTerm {
  name: string;
  nameNe: string;
  party: string;
  /** How the term began, as shown. */
  how: string;
  from: string;
  to: string | null;
  /** Why it ended, as shown, when it has. */
  ended: string | null;
  /** The same as a key: a LEFT_REASONS key, or 'succeeded'. */
  endedKey: string | null;
  /** The person's page, where the site has one (the elected holder). */
  href: string | null;
  /** The approved change that began or ended it. */
  sources: Array<{ url: string; site: string }>;
}

export interface Timeline {
  terms: TimelineTerm[];
  /** The term running now, or null when the office is empty as recorded. */
  current: TimelineTerm | null;
  /** True once any change is recorded: the holder is then as recorded, not just as elected. */
  changed: boolean;
  /**
   * Recorded changes that could not be placed: a departure when no one held the office, or naming someone who does
   * not hold it; a repeat of one already applied. Shown to admins, not the public.
   */
  unplaced: Change[];
}

/** Names compared loosely: case, spaces, dots and other marks set aside. */
const nameKey = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
const sameName = (a: string, b: string) => !!a && !!b && nameKey(a) === nameKey(b);

/** "resigned", "was suspended", "took another office": after a name, for "when X …". */
export function leftPhrase(key: string | null): string {
  const PHRASE: Record<string, string> = {
    resigned: 'resigned', died: 'died', suspended: 'was suspended', removed: 'was removed from office', disqualified: 'was disqualified',
    moved: 'took another office', 'term-ended': 'came to the end of their term', succeeded: 'was succeeded',
  };
  return (key && Object.hasOwn(PHRASE, key) && PHRASE[key]) || 'left office';
}

/**
 * Who held the office, from the election result (if any) and the approved changes, in date order (two on the same
 * day in the order they were recorded). A "left" closes the running term; a "took" closes it if it is still running
 * and opens a new one.
 */
export function timeline(elected: Omit<TimelineTerm, 'to' | 'ended' | 'endedKey'> | null, changes: Change[]): Timeline {
  const terms: TimelineTerm[] = elected ? [{ ...elected, to: null, ended: null, endedKey: null }] : [];
  const unplaced: Change[] = [];
  // By date; on one day a departure before an arrival (a holder resigns and a successor is sworn in), then in the
  // order recorded.
  const sorted = [...changes].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === 'left' ? -1 : 1;
    return a.createdAt - b.createdAt;
  });
  const applied = new Set<string>();
  for (const c of sorted) {
    const same = `${c.kind}|${c.reason}|${c.date}|${nameKey(c.personEn)}`;
    if (applied.has(same)) { unplaced.push(c); continue; }
    const open = terms.length && terms[terms.length - 1].to === null ? terms[terms.length - 1] : null;
    const src = { url: c.sourceUrl, site: c.sourceSite };
    if (c.kind === 'left') {
      const reason = leftLabel(c.reason);
      if (open && (!c.personEn || sameName(c.personEn, open.name))) {
        open.to = c.date;
        open.ended = reason;
        open.endedKey = c.reason;
        open.sources.push(src);
      } else {
        // Naming someone whose term was already closed by a successor (an acting holder took over first): the
        // departure says why their term ended; it does not end the successor's.
        const earlier = c.personEn ? [...terms].reverse().find((x) => x.to !== null && x.endedKey === 'succeeded' && sameName(c.personEn, x.name)) : undefined;
        if (!earlier) { unplaced.push(c); continue; }
        earlier.ended = reason;
        earlier.endedKey = c.reason;
        earlier.sources.push(src);
      }
    } else {
      if (open) { open.to = c.date; open.ended = 'Succeeded'; open.endedKey = 'succeeded'; }
      terms.push({ name: c.personEn, nameNe: c.personNe, party: c.party, how: tookLabel(c.reason), from: c.date, to: null, ended: null, endedKey: null, href: null, sources: [src] });
    }
    applied.add(same);
  }
  const last = terms[terms.length - 1];
  return { terms, current: last && last.to === null ? last : null, changed: sorted.length > unplaced.length, unplaced };
}

/** Said on an office page once changes are recorded. */
export const CHANGES_NOTE = 'Changes to who holds an office are suggested by members with a source and checked by OnNepal before they appear. A change that has not been suggested yet is not shown.';
