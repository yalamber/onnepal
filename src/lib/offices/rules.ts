/**
 * Offices and who holds them: the rules, with no data. An office is a seat that one person holds at a time (the
 * member for Jhapa-5, the mayor of Pokhara, the chair of ward 3 of Bhojpur); a term is one person holding it, from a
 * date, and how they came to (elected, for now: changes after an election are recorded later, with their sources).
 *
 * Addresses: /offices/house-<constituency>, /offices/<local level>-<post> (mayor, deputy-mayor, chair, vice-chair)
 * and /offices/<local level>-ward-<n>. Local level slugs are those of the election pages (district-name).
 */

export type OfficeKind = 'house' | 'head' | 'deputy' | 'ward-chair' | 'named';

const PROVINCE_SLUGS = ['koshi', 'madhesh', 'bagmati', 'gandaki', 'lumbini', 'karnali', 'sudurpashchim'] as const;
const PROVINCE_NE: Record<(typeof PROVINCE_SLUGS)[number], string> = {
  koshi: 'कोशी', madhesh: 'मधेश', bagmati: 'बागमती', gandaki: 'गण्डकी', lumbini: 'लुम्बिनी', karnali: 'कर्णाली', sudurpashchim: 'सुदूरपश्चिम',
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Offices filled by appointment or by a vote of a house, with no election result here: their holders come only from
 * recorded changes. Ministers are not listed: portfolios are merged and split from one government to the next.
 */
export const NAMED_OFFICES: Array<{ key: string; title: string; titleNe: string; tier: 'federal' | 'province'; province?: string }> = [
  { key: 'president', title: 'President of Nepal', titleNe: 'राष्ट्रपति', tier: 'federal' },
  { key: 'vice-president', title: 'Vice President of Nepal', titleNe: 'उपराष्ट्रपति', tier: 'federal' },
  { key: 'prime-minister', title: 'Prime Minister of Nepal', titleNe: 'प्रधानमन्त्री', tier: 'federal' },
  { key: 'speaker', title: 'Speaker of the House of Representatives', titleNe: 'प्रतिनिधि सभाका सभामुख', tier: 'federal' },
  { key: 'deputy-speaker', title: 'Deputy Speaker of the House of Representatives', titleNe: 'प्रतिनिधि सभाका उपसभामुख', tier: 'federal' },
  { key: 'national-assembly-chair', title: 'Chair of the National Assembly', titleNe: 'राष्ट्रिय सभाका अध्यक्ष', tier: 'federal' },
  { key: 'national-assembly-vice-chair', title: 'Vice Chair of the National Assembly', titleNe: 'राष्ट्रिय सभाका उपाध्यक्ष', tier: 'federal' },
  ...PROVINCE_SLUGS.map((p) => ({ key: `chief-minister-${p}`, title: `Chief Minister of ${cap(p)} Province`, titleNe: `${PROVINCE_NE[p]} प्रदेशका मुख्यमन्त्री`, tier: 'province' as const, province: cap(p) })),
];
const NAMED = new Map(NAMED_OFFICES.map((n) => [n.key, n]));
export const namedOffice = (key: string) => NAMED.get(key) ?? null;
/** The first day a change can be recorded for a named office: the Constitution came into force. */
export const CONSTITUTION_DAY = '2015-09-20';

/** The posts a local level elects, as the election files name them, with their place in the office's address. */
export const LOCAL_POSTS = {
  Mayor: { slug: 'mayor', kind: 'head', ne: 'प्रमुख' },
  'Deputy mayor': { slug: 'deputy-mayor', kind: 'deputy', ne: 'उपप्रमुख' },
  Chair: { slug: 'chair', kind: 'head', ne: 'अध्यक्ष' },
  'Vice chair': { slug: 'vice-chair', kind: 'deputy', ne: 'उपाध्यक्ष' },
} as const satisfies Record<string, { slug: string; kind: OfficeKind; ne: string }>;
export type LocalPost = keyof typeof LOCAL_POSTS;

export type OfficeRef =
  | { kind: 'house'; constituency: string }
  | { kind: 'head' | 'deputy'; level: string; post: LocalPost }
  | { kind: 'ward-chair'; level: string; ward: number }
  | { kind: 'named'; key: string };

const POST_BY_SLUG = new Map<string, LocalPost>(Object.entries(LOCAL_POSTS).map(([post, p]) => [p.slug as string, post as LocalPost]));

/** An office's address, without /offices/. */
export function officeSlug(o: OfficeRef): string {
  if (o.kind === 'named') return o.key;
  if (o.kind === 'house') return `house-${o.constituency}`;
  if (o.kind === 'ward-chair') return `${o.level}-ward-${o.ward}`;
  return `${o.level}-${LOCAL_POSTS[o.post].slug}`;
}

export const officeHref = (o: OfficeRef) => `/offices/${officeSlug(o)}`;

/** What an office address names, or null. It does not say whether the office exists: check against the data. */
export function parseOfficeSlug(slug: string): OfficeRef | null {
  if (!/^[a-z0-9-]{1,140}$/.test(slug)) return null;
  if (NAMED.has(slug)) return { kind: 'named', key: slug };
  const house = /^house-([a-z0-9-]+-[1-9]\d?)$/.exec(slug);
  if (house) return { kind: 'house', constituency: house[1] };
  const ward = /^([a-z0-9-]+)-ward-([1-9]\d?)$/.exec(slug);
  if (ward) return Number(ward[2]) >= 1 ? { kind: 'ward-chair', level: ward[1], ward: Number(ward[2]) } : null;
  // The longer endings first: "deputy-mayor" also ends in "mayor".
  for (const end of ['deputy-mayor', 'vice-chair', 'mayor', 'chair']) {
    if (slug.endsWith(`-${end}`) && slug.length > end.length + 1) {
      const post = POST_BY_SLUG.get(end)!;
      return { kind: LOCAL_POSTS[post].kind, level: slug.slice(0, -(end.length + 1)), post };
    }
  }
  return null;
}

/** An office's name in English: "Member of the House for Jhapa-5", "Mayor of Pokhara Metropolitan City", "Ward 3 chair, Bhojpur Municipality". */
export function officeTitle(o: OfficeRef, place: string): string {
  if (o.kind === 'named') return NAMED.get(o.key)?.title ?? place;
  if (o.kind === 'house') return `Member of the House of Representatives for ${place}`;
  if (o.kind === 'ward-chair') return `Ward ${o.ward} chair, ${place}`;
  return `${o.post} of ${place}`;
}

/** The same in Nepali, after the place's own Nepali name: "काठमाडौं महानगरपालिका प्रमुख", "… वडा नं. ३ अध्यक्ष". */
export function officeTitleNe(o: OfficeRef, placeNe: string): string {
  if (o.kind === 'named') return NAMED.get(o.key)?.titleNe ?? placeNe;
  if (o.kind === 'house') return `प्रतिनिधि सभा सदस्य, ${placeNe}`;
  if (o.kind === 'ward-chair') return `${placeNe} वडा नं. ${toNepaliDigits(o.ward)} अध्यक्ष`;
  return `${placeNe} ${LOCAL_POSTS[o.post].ne}`;
}

const NE_DIGITS = '०१२३४५६७८९';
export const toNepaliDigits = (n: number) => String(n).replace(/\d/g, (d) => NE_DIGITS[Number(d)]);

/** How a term began. Only elections are recorded for now; the others come with the record of changes. */
export type TermHow = 'elected' | 'elected-unopposed';

export interface Term {
  /** The person, as their candidate page names them (h or l and the Commission's id). */
  person: { kind: 'h' | 'l'; id: number; name: string; nameNe: string; latinByOnNepal: boolean; href: string };
  partyEn: string;
  partyNe: string;
  how: TermHow;
  /** The day the term is counted from: the election's polling day, as the Commission's results are for it. */
  from: string;
  election: string;
  votes: number | null;
  source: { label: string; url: string };
}

/**
 * Said wherever a holder is shown, until changes are recorded: an election result is who won on the day, and some
 * of those people have since resigned, died, been suspended or moved to another office.
 */
export const OFFICES_NOTE = 'Shown here is the person elected to each office, as the Election Commission published the result. Changes since the election (resignations, deaths, suspensions, by-elections, a holder moving to another office) are not recorded yet, so the person named may no longer hold the office.';

/** What the site holds, tier by tier, and what it does not yet. */
export interface Tier { key: string; name: string; seats: number | null; held: number; note: string }
