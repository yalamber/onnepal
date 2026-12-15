/**
 * The Council of Ministers and the prime ministers, joined to what the site holds: a minister who is a member of the
 * House is matched to their seat by name (Parliament's list and the 2026 results), which gives the party and a link
 * to the office. Server only (imports the election tables).
 */
import cabinet from './cabinet.json';
import pms from './prime-ministers.json';
import { houseRows, type HouseRow } from '@/lib/elections/lists';
import { PARLIAMENT, samePerson } from '@/lib/offices/parliament';
import { romanise } from '@/lib/elections/translit';
import { PM_EN, PORTFOLIO_EN, bsPoint, parseTerms, pointLabel, titleEn, type CabinetFile, type PmFile, type Term } from './rules';

export const CABINET = cabinet as CabinetFile;
export const PRIME_MINISTERS = pms as PmFile;

export const ROLE_LABEL = { 'prime-minister': 'Prime Minister', minister: 'Minister', 'minister-of-state': 'Minister of State' } as const;

export interface MinisterRow {
  role: keyof typeof ROLE_LABEL;
  name: string; ne: string;
  /** Where the Latin spelling comes from: Parliament's list, or OnNepal's romanising. */
  spelled: 'parliament' | 'onnepal';
  portfolios: Array<{ ne: string; en: string }>;
  site: string | null;
  /** The member's House seat, when the name matches exactly one member of the House. */
  house: HouseRow | null;
  /** More than one member of the House has this name, so no seat is given. */
  ambiguous: boolean;
}

export function ministerRows(): MinisterRow[] {
  const house = houseRows();
  return CABINET.members.map((m) => {
    const hits = house.filter((h) => samePerson(h.ne, m.ne));
    const h = hits.length === 1 ? hits[0] : null;
    const inParliament = PARLIAMENT.members.filter((x) => samePerson(x.ne, m.ne));
    const en = h && inParliament.length === 1 ? inParliament[0].en : null;
    return {
      role: m.role,
      name: en ?? romanise(m.ne),
      ne: m.ne,
      spelled: en ? 'parliament' : 'onnepal',
      portfolios: m.portfolios.map((p) => ({ ne: p, en: PORTFOLIO_EN[p] ?? p })),
      site: m.site,
      house: h,
      ambiguous: hits.length > 1,
    };
  });
}

/** The first and latest days the office lists for this cabinet's forming and reshuffles. */
export function cabinetDates() {
  const pts = CABINET.formed.map(bsPoint).filter((p) => p != null);
  return { formed: pts[0] ? pointLabel(pts[0]) : null, latest: pts.length > 1 ? pointLabel(pts[pts.length - 1]) : null, all: pts.map(pointLabel) };
}

export interface PmEntry {
  n: number; name: string; ne: string; title: string; terms: Term[]; unread: string[];
}

/** The office's list, newest first as it prints it, with each line of terms read. */
export function primeMinisterRows(): PmEntry[] {
  return [...PRIME_MINISTERS.list].sort((a, b) => b.n - a.n).map((r) => {
    const { terms, unread } = parseTerms(r.terms);
    return { n: r.n, name: PM_EN[r.n] ?? romanise(r.ne), ne: r.ne, title: titleEn(r.titleNe), terms, unread };
  });
}

export const GOVERNMENT_NOTE = 'As the Office of the Prime Minister and Council of Ministers lists them on its site, read each day. Names in Latin letters are Parliament’s spelling where the minister is a member of the House, otherwise OnNepal’s; a minister is matched to a seat by name; the English names of the ministries are the ministries’ own where they have one, and OnNepal’s translation of the newer ones.';
export const PM_NOTE = 'The office’s own list, as it prints it: its numbers count people, not terms, and most terms before 2066 BS are given by year only. A Bikram Sambat year starts in mid-April, so each runs across two years of the common calendar. One term the office prints as “1902 — 190” is shown as printed. English spellings of the names are the common ones, chosen by OnNepal.';
