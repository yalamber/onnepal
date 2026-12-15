/**
 * Election results: the House of Representatives election of 21 Falgun 2082 (5 March 2026) and the local elections
 * of 30 Baisakh 2079 (13 May 2022), from the Election Commission of Nepal (result.election.gov.np), built by
 * scripts/data/build-elections.ts. Server only: the indexes here are bundled; each race's full list of candidates is
 * a static file under public/data/elections/, read when a page needs it (`raceFile`).
 *
 * A candidate's address is their name in Latin letters and the Commission's id, with h for the House and l for a
 * local post: /candidates/balendra-shah-h339653. Every 2026 candidate has a page; of the 2022 local candidates, the
 * heads elected (mayor and deputy, chair and vice chair) do.
 */
import hor from './hor2026.json';
import local from './local2022.json';
import pa from './pa2022.json';
import { slugify } from './translit';

export interface Party { ne: string; en: string; romanised?: boolean; prVotes: number; prSeats: number; fptpSeats: number }
export interface HorWinner { id: number; ne: string; latin: string; partyNe: string; partyEn: string; votes: number; margin: number }
export interface Constituency {
  slug: string; nameEn: string; nameNe: string; district: string; districtSlug: string; province: string; number: number;
  validVotes: number; candidates: number; winner: HorWinner | null;
}
export interface HorCandidate {
  id: number; ne: string; latin: string; partyNe: string; partyEn: string; partyRomanised?: boolean; symbolNe: string | null;
  votes: number; elected: boolean; gender: string | null; age: number | null; education: string | null;
}
export interface LocalHead { post: string; id: number; ne: string; en: string; enByOnNepal?: boolean; partyNe: string; partyEn: string; votes: number; unopposed?: boolean }
export interface LocalLevelResult {
  id: number; slug: string; name: string; boundaryName?: string; nameNe: string; type: string; district: string; districtSlug: string; province: string;
  wards: number; heads: LocalHead[];
}
export interface LocalCandidate {
  id: number; ne: string; en: string; enByOnNepal?: boolean; partyNe: string; partyEn: string; partyRomanised?: boolean; symbolNe: string | null;
  votes: number; elected: boolean; unopposed?: boolean; gender: string | null; age: number | null;
}

export const HOR = hor as unknown as {
  built: string; validVotesPr: number | null; votesCastPr: number | null;
  parties: Party[]; constituencies: Constituency[]; who: Record<string, [string, string]>;
};
export const LOCAL = local as unknown as { built: string; levels: LocalLevelResult[] };

export interface PaWinner { id: number; ne: string; latin: string; partyNe: string; partyEn: string; partyRomanised?: boolean; gender: string | null; votes: number; margin: number }
export interface PaConstituency {
  slug: string; nameEn: string; nameNe: string; district: string; districtSlug: string; province: string;
  /** The House constituency it is half of (2022 boundaries), and which half. */
  house: number; sub: 'A' | 'B'; validVotes: number; candidates: number; winner: PaWinner | null;
}
export const PA = pa as unknown as { built: string; constituencies: PaConstituency[] };
export const PA_ELECTION = { name: 'Provincial assembly elections', dateBs: '4 Mangsir 2079', date: '20 November 2022', year: 2022 };
/** Seats in each provincial assembly: directly elected (two to each House constituency of 2022) and by party list. */
export const PA_SEATS: Record<string, { direct: number; list: number }> = {
  Koshi: { direct: 56, list: 37 }, Madhesh: { direct: 64, list: 43 }, Bagmati: { direct: 66, list: 44 }, Gandaki: { direct: 36, list: 24 },
  Lumbini: { direct: 52, list: 35 }, Karnali: { direct: 24, list: 16 }, Sudurpashchim: { direct: 32, list: 21 },
};
export const PA_NOTE = 'Each provincial assembly has two members elected directly for each of the province’s House constituencies (as drawn in 2022) and, for 40% of its seats, members chosen from party lists by the party vote. Shown here are the 330 directly elected, as the Election Commission published the results. The Commission’s results site does not list the 220 party-list members by name. Changes since the election (by-elections, resignations, deaths, members who moved to another office) are not recorded, so the person named may no longer hold the seat.';

export const HOR_ELECTION = { name: 'House of Representatives election', dateBs: '21 Falgun 2082', date: '5 March 2026', year: 2026 };
export const LOCAL_ELECTION = { name: 'Local elections', dateBs: '30 Baisakh 2079', date: '13 May 2022', year: 2022 };
export const EC_RESULTS = 'https://result.election.gov.np';
export const EC_SITE = 'https://election.gov.np';

export const ELECTIONS_NOTE = 'Results as the Election Commission of Nepal publishes them on its results site. Names are as the Commission writes them; it gives 2026 candidates’ names in Nepali only, so their Latin spelling here is OnNepal’s and may differ from the one a candidate uses. Ages are as the Commission gives them, at the time of the election. Dates of birth, addresses and family names, which the Commission also publishes, are not shown.';
export const PR_NOTE = 'Under the proportional system 110 seats are shared among the parties that won at least 3% of the valid party votes. Seats as the Election Commission’s notice of 28 Falgun 2082 gives them.';

const CONSTITUENCY = new Map(HOR.constituencies.map((c) => [c.slug, c]));
const LEVEL = new Map(LOCAL.levels.map((l) => [l.slug, l]));
const HEAD = new Map(LOCAL.levels.flatMap((l) => l.heads.map((h): [number, { head: LocalHead; level: LocalLevelResult }] => [h.id, { head: h, level: l }])));

const PA_CONSTITUENCY = new Map(PA.constituencies.map((c) => [c.slug, c]));
export const constituencyBySlug = (slug: string) => CONSTITUENCY.get(slug);
export const paConstituencyBySlug = (slug: string) => PA_CONSTITUENCY.get(slug);
/** Provincial constituencies of a district, in order. */
export const paConstituenciesIn = (district: string): PaConstituency[] =>
  PA.constituencies.filter((c) => c.district === district).sort((a, b) => a.house - b.house || a.sub.localeCompare(b.sub));
export const localLevelBySlug = (slug: string) => LEVEL.get(slug);

/** A candidate's page address. */
export const horCandidateHref = (id: number, latin: string) => `/candidates/${slugify(latin) || 'candidate'}-h${id}`;
export const localHeadHref = (h: Pick<LocalHead, 'id' | 'en'>) => `/candidates/${slugify(h.en) || 'candidate'}-l${h.id}`;

/** What a candidate address names: the kind, the Commission's id and the name part, or null. */
export function parseCandidateSlug(slug: string): { kind: 'h' | 'l'; id: number; name: string } | null {
  const m = /^(?:(.*)-)?([hl])(\d{1,9})$/.exec(slug);
  return m ? { kind: m[2] as 'h' | 'l', id: Number(m[3]), name: m[1] ?? '' } : null;
}

/** A 2026 candidate's constituency and the name part of their address, by the Commission's id. */
export function horCandidateWhere(id: number): { constituency: Constituency; nameSlug: string } | null {
  const w = Object.hasOwn(HOR.who, String(id)) ? HOR.who[String(id)] : null;
  const c = w ? CONSTITUENCY.get(w[0]) : undefined;
  return c && w ? { constituency: c, nameSlug: w[1] } : null;
}

/** An elected local head and their local level, by the Commission's id. */
export const localHead = (id: number) => HEAD.get(id) ?? null;

/** Constituencies of a district, in order. */
export function constituenciesIn(district: string): Constituency[] {
  return HOR.constituencies.filter((c) => c.district === district).sort((a, b) => a.number - b.number);
}

/** Local levels of a district, by name. */
export function localLevelsIn(district: string): LocalLevelResult[] {
  return LOCAL.levels.filter((l) => l.district === district).sort((a, b) => a.name.localeCompare(b.name));
}

export const PROVINCES = ['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'];

/** Share of a total as a percentage to one decimal. */
export const pct = (part: number, whole: number) => (whole > 0 ? `${(Math.round((part / whole) * 1000) / 10).toLocaleString('en-US')}%` : '–');
