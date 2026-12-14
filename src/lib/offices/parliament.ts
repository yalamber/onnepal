/**
 * The daily check of who holds office: the House of Representatives as Parliament lists it
 * (src/lib/offices/parliament.json, refreshed daily by scripts/data/fetch-parliament.ts through a GitHub workflow)
 * against the holders recorded here, and headlines that say an elected official left office. Each difference is a
 * flag for an admin, never a change by itself: the admin records it, with a source, through the usual form.
 * Pure and tested.
 */
import roster from './parliament.json';

export interface ParliamentMember {
  pid: number; ne: string; en: string; partyEn: string; partyNe: string;
  kind: 'constituency' | 'party-list'; districtSlug: string | null; number: number | null;
  role: 'member' | 'speaker' | 'deputy-speaker';
}
export const PARLIAMENT = roster as unknown as { source: string; url: string; asOf: string; members: ParliamentMember[] };

/** The member Parliament lists for a constituency (district slug and number). */
export function memberForSeat(districtSlug: string, number: number): ParliamentMember | null {
  return PARLIAMENT.members.find((m) => m.kind === 'constituency' && m.districtSlug === districtSlug && m.number === number) ?? null;
}

export const partyListMembers = () => PARLIAMENT.members.filter((m) => m.kind === 'party-list');
export const memberWithRole = (role: 'speaker' | 'deputy-speaker') => PARLIAMENT.members.find((m) => m.role === role) ?? null;

/**
 * A Nepali name as compared: titles (डा., ई., इ.), anything in brackets, joiners and spaces left out, and the
 * spellings that differ between lists written one way (व/ब, long/short i and u, श/ष/स), with nasals (ं, ँ, ङ, a half
 * nasal), the virama and doubled letters dropped: सिह and सिंह, अचुत्तम and अचुतम, सुहाङ and सुहाङ्ग compare equal.
 */
export function neKey(s: string): string {
  return s.normalize('NFC')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(^|\s)(डा|डाक्टर|ई|इ|इन्जि|प्रा|प्रो)\.\s*/g, ' ')
    .replace(/[​-‍]/g, '')
    .replace(/ाै/g, 'ौ').replace(/ाे/g, 'ो')
    .replace(/व/g, 'ब').replace(/ँ/g, 'ं').replace(/ी/g, 'ि').replace(/ू/g, 'ु').replace(/[शष]/g, 'स')
    .replace(/ङ्ग/g, 'ङ')
    .replace(/[ङञणनम]्(?=[क-ह])/g, '').replace(/[ंङ]/g, '')
    .replace(/्/g, '')
    .replace(/(\S)\1/gu, '$1')
    .replace(/[\s\p{P}]+/gu, ' ')
    .trim();
}

/**
 * Whether two lists name the same person: the same name once compared loosely, or one name's words all in the
 * other's ("इन्दिरा राना" and "इन्दिरा राना मगर"; "राज किशोर महतो" and "राज किशोर महतो कोइरी"), with at least two
 * words in common.
 */
export function samePerson(a: string, b: string): boolean {
  const x = neKey(a);
  const y = neKey(b);
  if (!x || !y) return false;
  if (x.replace(/ /g, '') === y.replace(/ /g, '')) return true;
  const wa = x.split(' ');
  const wb = y.split(' ');
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  return short.length >= 2 && short.every((w) => long.includes(w));
}

export type FlagKind = 'not-listed' | 'different-member' | 'role-unrecorded' | 'role-different' | 'headline';

export interface Flag {
  /** A stable key, so a dismissed flag stays dismissed while nothing about it changes. */
  key: string;
  kind: FlagKind;
  office: string;
  officeTitle: string;
  /** Who holds it here, as recorded. */
  recorded: string | null;
  /** What the source says: Parliament's member, or the headline. */
  found: string;
  source: { label: string; url: string };
}

export interface Seat { office: string; title: string; districtSlug: string; number: number; holderNe: string | null; holder: string | null }

/** Constituencies where Parliament lists no member, or another person, than the holder recorded here. */
export function houseFlags(seats: Seat[]): Flag[] {
  const src = { label: `Parliament's list of members (last changed ${PARLIAMENT.asOf})`, url: PARLIAMENT.url };
  const flags: Flag[] = [];
  for (const s of seats) {
    const m = memberForSeat(s.districtSlug, s.number);
    if (!m) {
      if (s.holder) flags.push({ key: `not-listed|${s.office}|${s.holder}`, kind: 'not-listed', office: s.office, officeTitle: s.title, recorded: s.holder, found: 'Parliament lists no member for this constituency', source: src });
      continue;
    }
    if (!s.holderNe || !samePerson(s.holderNe, m.ne)) {
      flags.push({ key: `different|${s.office}|${m.pid}|${s.holder ?? ''}`, kind: 'different-member', office: s.office, officeTitle: s.title, recorded: s.holder, found: `Parliament lists ${m.en} (${m.ne}), ${m.partyEn}`, source: src });
    }
  }
  return flags;
}

/** The Speaker and Deputy Speaker: Parliament's against what is recorded for the two named offices. */
export function roleFlags(recorded: { speaker: string | null; 'deputy-speaker': string | null }, titles: { speaker: string; 'deputy-speaker': string }): Flag[] {
  const src = { label: `Parliament's list of members (last changed ${PARLIAMENT.asOf})`, url: PARLIAMENT.url };
  const flags: Flag[] = [];
  for (const role of ['speaker', 'deputy-speaker'] as const) {
    const m = memberWithRole(role);
    if (!m) continue;
    const r = recorded[role];
    if (r && (samePerson(r, m.ne) || nameEq(r, m.en))) continue;
    flags.push({
      key: `${r ? 'role-different' : 'role-unrecorded'}|${role}|${m.pid}|${r ?? ''}`, kind: r ? 'role-different' : 'role-unrecorded',
      office: role, officeTitle: titles[role], recorded: r, found: `Parliament lists ${m.en} (${m.ne}), ${m.partyEn}`, source: src,
    });
  }
  return flags;
}

const enKey = (s: string) => s.toLowerCase().replace(/\b(dr|er|eng|prof)\.?\s+/g, '').replace(/\([^)]*\)/g, '').replace(/[^a-z]/g, '');
const nameEq = (a: string, b: string) => !!enKey(a) && enKey(a) === enKey(b);

/** Words that say someone left an office, in English and Nepali. */
const LEFT_WORDS_EN = /\b(resign(s|ed|ation)?|quits?|steps? down|stepped down|dies|died|passes away|passed away|death of|suspended|suspension|sacked|removed from (office|post)|disqualified|impeach(ed|ment)?)\b/i;
const LEFT_WORDS_NE = /राजीनामा|निधन|मृत्यु|निलम्बन|निलम्बित|बर्खास्त|पदमुक्त|पदबाट हटाइ|महाअभियोग|अयोग्य/;
export const saysLeft = (title: string) => LEFT_WORDS_EN.test(title) || LEFT_WORDS_NE.test(title);

/** A holder to look for in headlines; `needsPlace` for the many (ward chairs), whose names are common enough to need their place too. */
export interface Holder { office: string; title: string; en: string; ne: string; place: string[]; needsPlace?: boolean }
export interface Headline { title: string; url: string; source: string; publishedAt: number }

/**
 * Headlines that say someone left an office and name a holder recorded here: by their full name (two words at
 * least, in English or Nepali) and, for a common name, also their place. A lead to check, not a change.
 */
export function headlineFlags(headlines: Headline[], holders: Holder[]): Flag[] {
  const flags: Flag[] = [];
  const said = headlines.filter((h) => saysLeft(h.title));
  if (!said.length) return flags;
  // How many holders share a name: a name held by several needs its place in the headline too.
  const count = new Map<string, number>();
  for (const p of holders) for (const n of [enKey(p.en), neKey(p.ne).replace(/ /g, '')]) if (n) count.set(n, (count.get(n) ?? 0) + 1);
  for (const h of said) {
    const tEn = ` ${h.title.toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ')} `;
    const tNeWords = neKey(h.title).split(' ');
    for (const p of holders) {
      const enWords = p.en.toLowerCase().replace(/[^a-z\s]/g, ' ').trim().split(/\s+/);
      const neWords = neKey(p.ne).split(' ').filter(Boolean);
      const byEn = enWords.length >= 2 && tEn.includes(` ${enWords.join(' ')} `);
      const byNe = neWords.length >= 2 && hasName(tNeWords, neWords);
      if (!byEn && !byNe) continue;
      const shared = (count.get(enKey(p.en)) ?? 0) > 1 || (count.get(neKey(p.ne).replace(/ /g, '')) ?? 0) > 1;
      if ((shared || p.needsPlace) && !p.place.some((pl) => pl && (tEn.includes(` ${pl.toLowerCase()} `) || h.title.includes(pl)))) continue;
      flags.push({ key: `headline|${p.office}|${h.url}`, kind: 'headline', office: p.office, officeTitle: p.title, recorded: p.en, found: `${h.source}: “${h.title}”`, source: { label: h.source, url: h.url } });
    }
  }
  return flags;
}

/** Nepali case endings joined to the last word of a name in a headline: आचार्यको, थापाले, शाहलाई. */
const ENDINGS = /^(को|का|कि|ले|लाइ|मा|बाट|सग|सगै|दबारा|हरु)?$/;

/** Whether the headline's words hold the name's words in order, the last allowing a case ending. */
function hasName(words: string[], name: string[]): boolean {
  for (let i = 0; i + name.length <= words.length; i++) {
    let ok = true;
    for (let j = 0; j < name.length && ok; j++) {
      const w = words[i + j];
      ok = j < name.length - 1 ? w === name[j] : w.startsWith(name[j]) && ENDINGS.test(w.slice(name[j].length));
    }
    if (ok) return true;
  }
  return false;
}

/** Said with the flags: what they are and are not. */
export const CHECK_NOTE = 'Differences found by the daily check: Parliament’s list of members against the holders recorded here, and recent headlines that say an elected official left office. A flag changes nothing on the site: check the source, then record the change with it, or dismiss the flag. Names in the two lists are spelled differently at times, so some flags are only spelling.';
