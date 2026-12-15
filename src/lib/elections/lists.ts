/**
 * The lists of people elected: the 275 members of the House elected in 2026 (165 by constituency,
 * 110 from the parties' lists) and the 1,506 mayors, deputy mayors, chairs and vice chairs elected
 * in 2022, as rows that can be narrowed by party, province, district and name. Pure: the pages,
 * the CSV route and the tests share it.
 */
import { HOR, LOCAL, PROVINCES, horCandidateHref, localHeadHref } from '@/lib/elections';
import { PARLIAMENT, partyListMembers } from '@/lib/offices/parliament';
import { LOCAL_POSTS, officeHref, type LocalPost } from '@/lib/offices/rules';

export interface HouseRow {
  name: string; ne: string; party: string; partyNe: string;
  kind: 'constituency' | 'party-list';
  /** The constituency, or null for a party-list member. */
  seat: { name: string; href: string } | null;
  province: string | null; district: string | null;
  votes: number | null; margin: number | null;
  /** The member's candidate page (constituency members only). */
  href: string | null;
  office: string | null;
}

export interface LocalRow {
  name: string; ne: string; party: string; partyNe: string;
  post: LocalPost; head: boolean;
  level: { name: string; type: string; href: string };
  province: string; district: string;
  votes: number; unopposed: boolean;
  href: string; office: string;
}

/** Parliament's spelling of a party where it differs from the Commission's: matched by the Nepali name. */
const PARTY_EN = new Map(HOR.parties.map((p) => [p.ne, p.en]));

export function houseRows(): HouseRow[] {
  const seats: HouseRow[] = HOR.constituencies.filter((c) => c.winner).map((c) => {
    const w = c.winner!;
    return {
      name: w.latin, ne: w.ne, party: w.partyEn, partyNe: w.partyNe, kind: 'constituency',
      seat: { name: c.nameEn, href: `/elections/house-2026/${c.slug}` },
      province: c.province, district: c.district, votes: w.votes, margin: w.margin,
      href: horCandidateHref(w.id, w.latin), office: officeHref({ kind: 'house', constituency: c.slug }),
    };
  });
  const list: HouseRow[] = partyListMembers().map((m) => ({
    name: m.en, ne: m.ne, party: PARTY_EN.get(m.partyNe) ?? m.partyEn, partyNe: m.partyNe, kind: 'party-list',
    seat: null, province: null, district: null, votes: null, margin: null, href: null, office: null,
  }));
  return [...seats, ...list];
}

export function localRows(): LocalRow[] {
  return LOCAL.levels.flatMap((l) => l.heads.filter((h) => h.post in LOCAL_POSTS).map((h) => {
    const post = h.post as LocalPost;
    return {
      name: h.en, ne: h.ne, party: h.partyEn, partyNe: h.partyNe, post, head: LOCAL_POSTS[post].kind === 'head',
      level: { name: l.name, type: l.type, href: `/elections/local-2022/${l.slug}` },
      province: l.province, district: l.district, votes: h.votes, unopposed: !!h.unopposed,
      href: localHeadHref(h), office: officeHref({ kind: LOCAL_POSTS[post].kind, level: l.slug, post }),
    };
  }));
}

export interface ListFilter { q?: string; party?: string; province?: string; district?: string; post?: string; kind?: string; sort?: string }

/** A filter read from a page's or route's query, keeping only what is one of the choices offered. */
export function readFilter(get: (k: string) => string | null | undefined): ListFilter {
  const one = (k: string, max = 80) => {
    const v = (get(k) ?? '').trim().slice(0, max);
    return v || undefined;
  };
  return { q: one('q'), party: one('party'), province: one('province'), district: one('district'), post: one('post'), kind: one('kind'), sort: one('sort', 10) };
}

/** Letters only, lower case, so "K.P. Sharma" and "kp sharma" match. Devanagari is kept as written. */
export const searchKey = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

function matchesQuery(q: string | undefined, fields: Array<string | null | undefined>): boolean {
  if (!q) return true;
  const words = q.split(/\s+/).map(searchKey).filter(Boolean);
  if (!words.length) return true;
  const hay = fields.filter(Boolean).map((f) => searchKey(f!));
  return words.every((w) => hay.some((h) => h.includes(w)));
}

const byText = (a: string, b: string) => a.localeCompare(b, 'en');
const provinceOrder = (p: string | null) => (p == null ? 99 : PROVINCES.indexOf(p));

export function filterHouse(rows: HouseRow[], f: ListFilter): HouseRow[] {
  const out = rows.filter((r) =>
    (!f.party || r.party === f.party)
    && (!f.province || r.province === f.province)
    && (!f.district || r.district === f.district)
    && (!f.kind || r.kind === f.kind)
    && matchesQuery(f.q, [r.name, r.ne, r.seat?.name, r.district, r.party]));
  if (f.sort === 'name') return out.sort((a, b) => byText(a.name, b.name));
  if (f.sort === 'party') return out.sort((a, b) => byText(a.party, b.party) || byText(a.name, b.name));
  if (f.sort === 'votes') return out.sort((a, b) => (b.votes ?? -1) - (a.votes ?? -1));
  // By place: province, then the constituencies in the Commission's order; party-list members last, by name.
  return out.sort((a, b) => provinceOrder(a.province) - provinceOrder(b.province)
    || (a.seat && b.seat ? 0 : byText(a.name, b.name)));
}

export function filterLocal(rows: LocalRow[], f: ListFilter): LocalRow[] {
  const out = rows.filter((r) =>
    (!f.party || r.party === f.party)
    && (!f.province || r.province === f.province)
    && (!f.district || r.district === f.district)
    && (!f.post || (f.post === 'heads' ? r.head : f.post === 'deputies' ? !r.head : r.post === f.post))
    && matchesQuery(f.q, [r.name, r.ne, r.level.name, r.district, r.party]));
  if (f.sort === 'name') return out.sort((a, b) => byText(a.name, b.name));
  if (f.sort === 'party') return out.sort((a, b) => byText(a.party, b.party) || byText(a.name, b.name));
  if (f.sort === 'votes') return out.sort((a, b) => b.votes - a.votes);
  return out.sort((a, b) => provinceOrder(a.province) - provinceOrder(b.province)
    || byText(a.district, b.district) || byText(a.level.name, b.level.name) || Number(b.head) - Number(a.head));
}

/** The parties in a list, most people first, with how many. */
export function partyCounts(rows: Array<{ party: string }>): Array<{ party: string; n: number }> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.party, (m.get(r.party) ?? 0) + 1);
  return [...m].map(([party, n]) => ({ party, n })).sort((a, b) => b.n - a.n || byText(a.party, b.party));
}

/** The districts of a province (or all), in order. */
export function districtsOf(rows: Array<{ district: string | null; province: string | null }>, province?: string): string[] {
  return [...new Set(rows.filter((r) => r.district && (!province || r.province === province)).map((r) => r.district!))].sort(byText);
}

export const HOUSE_CSV_HEAD = ['name', 'name_ne', 'party', 'party_ne', 'elected_by', 'constituency', 'district', 'province', 'votes', 'ahead_by'];
export const houseCsvRow = (r: HouseRow) => [r.name, r.ne, r.party, r.partyNe, r.kind, r.seat?.name ?? '', r.district ?? '', r.province ?? '', r.votes ?? '', r.margin ?? ''];
export const LOCAL_CSV_HEAD = ['name', 'name_ne', 'post', 'local_level', 'local_level_type', 'district', 'province', 'party', 'party_ne', 'votes', 'unopposed'];
export const localCsvRow = (r: LocalRow) => [r.name, r.ne, r.post, r.level.name, r.level.type, r.district, r.province, r.party, r.partyNe, r.votes, r.unopposed ? 'yes' : ''];

export const PARTY_LIST_SOURCE = PARLIAMENT;
