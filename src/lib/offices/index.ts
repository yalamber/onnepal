/**
 * Who holds office: the offices the site knows and the person elected to each, built from the election results
 * (src/lib/elections). Server only. Rules and wording are in ./rules.ts.
 *
 * For now every term is an election result: the 165 members elected in the constituencies in 2026 and the heads,
 * deputies and ward chairs elected in 2022. Later changes (resignations, by-elections, appointments) and the other
 * tiers (party-list members, the National Assembly, provinces, the government) are to come, each with its source.
 */
import {
  EC_RESULTS, HOR, HOR_ELECTION, LOCAL, LOCAL_ELECTION, constituencyBySlug, horCandidateHref, localHeadHref, localLevelBySlug,
  type Constituency, type LocalLevelResult,
} from '@/lib/elections';
import { slugify } from '@/lib/elections/translit';
import type { WardChair } from '@/lib/elections/files';
import {
  CONSTITUTION_DAY, LOCAL_POSTS, NAMED_OFFICES, namedOffice, officeHref, officeSlug, officeTitle, officeTitleNe, parseOfficeSlug,
  type LocalPost, type OfficeRef, type Term, type Tier,
} from './rules';
import { timeline, type Change, type Timeline } from './changes';
import { PARLIAMENT, partyListMembers } from './parliament';

export * from './rules';

export interface Office {
  ref: OfficeRef;
  slug: string;
  href: string;
  title: string;
  titleNe: string;
  tier: 'federal' | 'province' | 'local';
  /** Where the office is: its constituency or local level, district and province (none for a national office). */
  place: { name: string; nameNe: string; href: string; district: string | null; districtSlug: string | null; province: string | null };
  /** The local level the office belongs to, for listing its other offices. */
  level?: LocalLevelResult;
  constituency?: Constituency;
}

/** The polling days, as ISO dates. */
export const HOUSE_FROM = '2026-03-05';
export const LOCAL_FROM = '2022-05-13';

const localPlace = (l: LocalLevelResult) => `${l.name} ${l.type}`;
const houseSource = { label: 'Election Commission of Nepal, results', url: EC_RESULTS };

function houseOffice(c: Constituency): Office {
  const ref: OfficeRef = { kind: 'house', constituency: c.slug };
  return {
    ref, slug: officeSlug(ref), href: officeHref(ref), title: officeTitle(ref, c.nameEn), titleNe: officeTitleNe(ref, c.nameNe), tier: 'federal',
    place: { name: c.nameEn, nameNe: c.nameNe, href: `/elections/house-2026/${c.slug}`, district: c.district, districtSlug: c.districtSlug, province: c.province },
    constituency: c,
  };
}

function localOffice(l: LocalLevelResult, ref: OfficeRef): Office {
  return {
    ref, slug: officeSlug(ref), href: officeHref(ref), title: officeTitle(ref, localPlace(l)), titleNe: officeTitleNe(ref, l.nameNe), tier: 'local',
    place: { name: localPlace(l), nameNe: l.nameNe, href: `/elections/local-2022/${l.slug}`, district: l.district, districtSlug: l.districtSlug, province: l.province },
    level: l,
  };
}

function named(key: string): Office | null {
  const n = namedOffice(key);
  if (!n) return null;
  const ref: OfficeRef = { kind: 'named', key };
  return {
    ref, slug: key, href: officeHref(ref), title: n.title, titleNe: n.titleNe, tier: n.tier,
    place: n.province
      ? { name: `${n.province} Province`, nameNe: `${n.titleNe.split(' ')[0]} प्रदेश`, href: `/province/${n.province.toLowerCase()}`, district: null, districtSlug: null, province: n.province }
      : { name: 'Nepal', nameNe: 'नेपाल', href: '/offices', district: null, districtSlug: null, province: null },
  };
}

/** The offices filled by appointment or a vote of a house, in the order the overview lists them. */
export const namedOffices = (): Office[] => NAMED_OFFICES.map((n) => named(n.key)!);

const headRef = (l: LocalLevelResult, post: LocalPost): OfficeRef => ({ kind: LOCAL_POSTS[post].kind, level: l.slug, post });
const wardRef = (l: LocalLevelResult, ward: number): OfficeRef => ({ kind: 'ward-chair', level: l.slug, ward });

/** The office an address names, or null when there is no such office. */
export function officeBySlug(slug: string): Office | null {
  const ref = parseOfficeSlug(slug);
  if (!ref) return null;
  if (ref.kind === 'named') return named(ref.key);
  if (ref.kind === 'house') {
    const c = constituencyBySlug(ref.constituency);
    return c ? houseOffice(c) : null;
  }
  const l = localLevelBySlug(ref.level);
  if (!l) return null;
  if (ref.kind === 'ward-chair') return ref.ward <= l.wards ? localOffice(l, ref) : null;
  return l.heads.some((h) => h.post === ref.post) ? localOffice(l, ref) : null;
}

/** A local level's offices: its head and deputy, then its wards in order. */
export function levelOffices(l: LocalLevelResult): Office[] {
  return [
    ...l.heads.map((h) => localOffice(l, headRef(l, h.post as LocalPost))),
    ...Array.from({ length: l.wards }, (_, i) => localOffice(l, wardRef(l, i + 1))),
  ];
}

/** A ward chair's page address: like the other local candidates', by the Commission's id. */
export const wardChairHref = (w: Pick<WardChair, 'id' | 'en'>) => `/candidates/${slugify(w.en) || 'candidate'}-l${w.id}`;

// Loaded when first needed: the file reader needs the worker's bindings, which the rules and tests do without.
const readWardChairs = async () => (await import('@/lib/elections/files')).readWardChairs();

let wardIndex: Map<string, WardChair> | null = null;
let byId: Map<number, WardChair> | null = null;
/** Ward chairs by "<level>|<ward>" and by id, built once per worker from the rows. */
async function wardChairMaps(): Promise<{ byOffice: Map<string, WardChair>; byId: Map<number, WardChair> } | null> {
  if (!wardIndex || !byId) {
    const rows = await readWardChairs();
    if (!rows) return null;
    wardIndex = new Map(rows.map((r) => [`${r.level}|${r.ward}`, r]));
    byId = new Map(rows.map((r) => [r.id, r]));
  }
  return { byOffice: wardIndex, byId };
}

/** A ward chair by the Commission's id, with their office; null when the id is not a ward chair; 'gone' when the file cannot be read. */
export async function wardChairById(id: number): Promise<{ chair: WardChair; office: Office } | null | 'gone'> {
  const maps = await wardChairMaps();
  if (!maps) return 'gone';
  const chair = maps.byId.get(id);
  if (!chair) return null;
  const l = localLevelBySlug(chair.level);
  return l ? { chair, office: localOffice(l, wardRef(l, chair.ward)) } : null;
}

/** The term recorded for an office: the person elected. Null when there is none; 'gone' when the ward file cannot be read. */
export async function currentTerm(o: Office): Promise<Term | null | 'gone'> {
  if (o.ref.kind === 'named') return null;
  if (o.ref.kind === 'house') {
    const w = o.constituency?.winner;
    if (!w) return null;
    return {
      person: { kind: 'h', id: w.id, name: w.latin, nameNe: w.ne, latinByOnNepal: true, href: horCandidateHref(w.id, w.latin) },
      partyEn: w.partyEn, partyNe: w.partyNe, how: 'elected', from: HOUSE_FROM,
      election: `${HOR_ELECTION.name}, ${HOR_ELECTION.date}`, votes: w.votes, source: houseSource,
    };
  }
  const l = o.level!;
  const localSource = { label: 'Election Commission of Nepal, results', url: EC_RESULTS };
  if (o.ref.kind === 'ward-chair') {
    const maps = await wardChairMaps();
    if (!maps) return 'gone';
    const w = maps.byOffice.get(`${l.slug}|${o.ref.ward}`);
    if (!w) return null;
    return {
      person: { kind: 'l', id: w.id, name: w.en, nameNe: w.ne, latinByOnNepal: w.enByOnNepal, href: wardChairHref(w) },
      partyEn: w.partyEn, partyNe: w.partyNe, how: w.unopposed ? 'elected-unopposed' : 'elected', from: LOCAL_FROM,
      election: `${LOCAL_ELECTION.name}, ${LOCAL_ELECTION.date}`, votes: w.unopposed ? null : w.votes, source: localSource,
    };
  }
  const post = o.ref.post;
  const h = l.heads.find((x) => x.post === post);
  if (!h) return null;
  return {
    person: { kind: 'l', id: h.id, name: h.en, nameNe: h.ne, latinByOnNepal: !!h.enByOnNepal, href: localHeadHref(h) },
    partyEn: h.partyEn, partyNe: h.partyNe, how: h.unopposed ? 'elected-unopposed' : 'elected', from: LOCAL_FROM,
    election: `${LOCAL_ELECTION.name}, ${LOCAL_ELECTION.date}`, votes: h.unopposed ? null : h.votes, source: localSource,
  };
}

/** The first day a change can be recorded for an office: its election's polling day, or the Constitution's. */
export function earliestDay(o: Office): string {
  if (o.ref.kind === 'named') return CONSTITUTION_DAY;
  return o.ref.kind === 'house' ? HOUSE_FROM : LOCAL_FROM;
}

/** The elected term as the first entry of a timeline. */
export function electedEntry(t: Term) {
  return {
    name: t.person.name, nameNe: t.person.nameNe, party: t.partyEn,
    how: t.how === 'elected-unopposed' ? 'Elected unopposed' : 'Elected', from: t.from, href: t.person.href,
    sources: [{ url: t.source.url, site: 'result.election.gov.np' }],
  };
}

/** Who has held the office: the person elected, then the approved changes. */
export const officeTimeline = (t: Term | null, changes: Change[]): Timeline => timeline(t ? electedEntry(t) : null, changes);

/** The office a local head holds, by the Commission's id. */
export function headOffice(l: LocalLevelResult, post: string): Office | null {
  return post in LOCAL_POSTS ? localOffice(l, headRef(l, post as LocalPost)) : null;
}

export const houseOfficeFor = (c: Constituency) => houseOffice(c);

/** Every office the site has a page for, in order: the named offices, the House by constituency, then each local level's. */
export function allOffices(): Office[] {
  return [...namedOffices(), ...HOR.constituencies.map(houseOffice), ...LOCAL.levels.flatMap(levelOffices)];
}

export const WARD_COUNT = LOCAL.levels.reduce((s, l) => s + l.wards, 0);
export const HEAD_COUNT = LOCAL.levels.reduce((s, l) => s + l.heads.length, 0);

/** What is held, tier by tier. The seat counts are the Constitution's; "held" is how many have a recorded holder here. */
export const tiers = (namedHeld: number): Tier[] => [
  { key: 'named', name: 'President, Prime Minister, Speakers and chief ministers', seats: NAMED_OFFICES.length, held: namedHeld, note: 'Appointed or chosen by a house, not elected by voters: recorded only from members’ suggestions with a source. The Prime Minister and ministers are also on the Council of Ministers page, from the Prime Minister’s office.' },
  { key: 'house', name: 'House of Representatives, constituency members', seats: 165, held: HOR.constituencies.filter((c) => c.winner).length, note: `Elected on ${HOR_ELECTION.date}.` },
  { key: 'house-pr', name: 'House of Representatives, party-list members', seats: 110, held: partyListMembers().length, note: `Names as the Federal Parliament Secretariat lists them (read daily; last changed ${PARLIAMENT.asOf}); no pages of their own yet.` },
  { key: 'national-assembly', name: 'National Assembly', seats: 59, held: 0, note: 'Not recorded yet.' },
  { key: 'provinces', name: 'Provincial assemblies', seats: 550, held: 0, note: 'Not recorded as offices yet. The 330 members elected directly in 2022 are on the provincial election results page; chief ministers are listed above and on the provincial governments page.' },
  { key: 'local-heads', name: 'Mayors and chairs, deputy mayors and vice chairs', seats: HEAD_COUNT, held: HEAD_COUNT, note: `Elected on ${LOCAL_ELECTION.date}.` },
  { key: 'ward-chairs', name: 'Ward chairs', seats: WARD_COUNT, held: WARD_COUNT, note: `Elected on ${LOCAL_ELECTION.date}.` },
];
export const TIERS = tiers(0);
