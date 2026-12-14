/**
 * The map's "Elected" layer: each local level shaded by the party of its mayor or chair as recorded (the 2022
 * result, with any changes recorded since), and a popup with the head and deputy. The figures come from
 * /api/map/elected when the layer is switched on; the colours are matched on the local level's district and name,
 * which the overlay tiles carry, so nothing about elections is in the tiles. Pure and browser-safe.
 *
 * Colours: a colour-blind-safe set (Okabe and Ito), one per party in a fixed order, so a party keeps its colour
 * whatever the counts; not the parties' own colours, several of which are red.
 */

export interface PartyGroup { key: string; label: string; color: string; names: string[] }

/** The six parties that head the most local levels after 2022, then independents; the rest share "Other". */
export const PARTY_GROUPS: PartyGroup[] = [
  { key: 'nc', label: 'Nepali Congress', color: '#0072B2', names: ['Nepali Congress'] },
  { key: 'uml', label: 'CPN (UML)', color: '#E69F00', names: ['Nepal Communist Party (UML)', 'CPN (UML)', 'CPN-UML'] },
  { key: 'mc', label: 'CPN (Maoist Centre)', color: '#009E73', names: ['Communist Party of Nepal (Maoist-Centre)', 'CPN (Maoist Centre)', 'Nepal Communist Party (Maoist Centre)'] },
  { key: 'jsp', label: 'Janata Samajwadi Party', color: '#CC79A7', names: ['Janata Samajwadi Party, Nepal', 'Janata Samajwadi Party'] },
  { key: 'us', label: 'CPN (Unified Socialist)', color: '#56B4E9', names: ['Nepal Communist Party(Ekakrit Samajbadi)', 'CPN (Unified Socialist)', 'Nepal Communist Party (Unified Socialist)'] },
  { key: 'lsp', label: 'Loktantrik Samajwadi Party', color: '#D55E00', names: ['Loktantrik Samajwadi Party, Nepal', 'Loktantrik Samajwadi Party'] },
  { key: 'ind', label: 'Independent', color: '#5b5b5b', names: ['Independent'] },
  // The House of 2026: RSP won most constituencies, and the Nepali Communist Party is a new party. Colours beyond
  // the Okabe and Ito set, chosen to stay apart from it.
  { key: 'rsp', label: 'Rastriya Swatantra Party', color: '#6A3D9A', names: ['Rastriya Swatantra Party'] },
  { key: 'ncp', label: 'Nepali Communist Party', color: '#882255', names: ['Nepali Communist Party'] },
];

/** The parties each layer's key lists, in order; "Other" and "No one recorded" follow. */
export const LOCAL_KEY = ['nc', 'uml', 'mc', 'jsp', 'us', 'lsp', 'ind'];
export const HOUSE_KEY = ['rsp', 'nc', 'uml', 'ncp', 'ind'];
export const keyGroups = (keys: string[]) => [...keys.map((k) => PARTY_GROUPS.find((g) => g.key === k)!), OTHER, NONE];
export const OTHER = { key: 'other', label: 'Other parties', color: '#b9b4ab' };
export const NONE = { key: 'none', label: 'No one recorded', color: '#f4f1ea' };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const BY_NAME = new Map(PARTY_GROUPS.flatMap((g) => g.names.map((n) => [norm(n), g.key] as const)));

/** The colour group of a party, by its English name; "other" for any not listed. */
export const partyGroup = (partyEn: string | null | undefined): string => (partyEn ? BY_NAME.get(norm(partyEn)) ?? OTHER.key : NONE.key);

export const groupColor = (key: string): string =>
  PARTY_GROUPS.find((g) => g.key === key)?.color ?? (key === NONE.key ? NONE.color : OTHER.color);

export interface Person { name: string; party: string; href: string | null; how: string }
export interface ElectedLevel { title: string; group: string; head: Person | null; headPost: string; deputy: Person | null; deputyPost: string; headOffice: string; deputyOffice: string; changed: boolean }
export interface ElectedEnvelope { asOf: string; source: string; levels: Record<string, ElectedLevel>; counts: Record<string, number> }

/** How a local level is named in the tiles and the answer: "district|name". */
export const levelKey = (district: string, name: string) => `${district}|${name}`;

/** The fill colour for the local levels' tiles: matched on district and name. */
export function electedFill(env: ElectedEnvelope): unknown {
  const pairs: string[] = [];
  for (const [key, l] of Object.entries(env.levels)) pairs.push(key, groupColor(l.group));
  if (!pairs.length) return NONE.color;
  return ['match', ['concat', ['get', 'district'], '|', ['get', 'name']], ...pairs, NONE.color];
}

// The answer, kept for the popups once the layer has loaded it.
let latest: ElectedEnvelope | null = null;
export const rememberElected = (env: ElectedEnvelope) => { latest = env; };

/** The popup for a local level clicked on the layer. */
export function electedPopup(props: Record<string, unknown>, env: ElectedEnvelope | null = latest) {
  const name = typeof props.name === 'string' ? props.name : 'Local level';
  const district = typeof props.district === 'string' ? props.district : '';
  const l = env?.levels[levelKey(district, name)];
  if (!l) return { title: name, subtitle: env ? 'No election result held for this local level' : 'Loading…', rows: [] as [string, string][] };
  const who = (p: Person | null) => (p ? `${p.name}${p.party ? `, ${p.party}` : ''}` : 'no one recorded');
  return {
    title: l.title,
    subtitle: l.changed ? 'As recorded, with changes since the 2022 election' : 'As elected on 13 May 2022; later changes are recorded when members send them with a source',
    rows: [[l.headPost, who(l.head)], [l.deputyPost, who(l.deputy)]] as [string, string][],
    link: { href: `/offices/${l.headOffice}`, label: `${l.headPost} of ${name}: the record` },
    links: [{ href: `/offices/${l.deputyOffice}`, label: `${l.deputyPost}: the record` }],
  };
}

/** The key: each colour with how many local levels it covers, largest first, "Other" and "No one recorded" last. */
export function electedKey(env: ElectedEnvelope): Array<{ label: string; color: string; count: number }> {
  const rows = PARTY_GROUPS.map((g) => ({ label: g.label, color: g.color, count: env.counts[g.key] ?? 0 })).filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
  if (env.counts[OTHER.key]) rows.push({ label: OTHER.label, color: OTHER.color, count: env.counts[OTHER.key] });
  if (env.counts[NONE.key]) rows.push({ label: NONE.label, color: NONE.color, count: env.counts[NONE.key] });
  return rows;
}

export const ELECTED_NOTE = 'Each local level shaded by the party of its mayor or chair, as elected in May 2022 and with any change recorded since. The Election Commission’s results; colours are OnNepal’s, not the parties’.';

// ---- The House: constituencies by the party of their member ---------------------------------

export interface HouseMember { name: string; party: string; group: string; href: string | null; how: string; changed: boolean }
export interface HouseEnvelope { asOf: string; source: string; members: Record<string, HouseMember | null>; counts: Record<string, number> }

/** The fill for the constituency outlines: matched on their slug ("jhapa-5"). */
export function houseFill(env: HouseEnvelope): unknown {
  const pairs: string[] = [];
  for (const [slug, m] of Object.entries(env.members)) pairs.push(slug, groupColor(m ? m.group : NONE.key));
  return pairs.length ? ['match', ['get', 'slug'], ...pairs, NONE.color] : NONE.color;
}

let latestHouse: HouseEnvelope | null = null;
export const rememberHouse = (env: HouseEnvelope) => { latestHouse = env; };

/** The popup for a constituency. */
export function housePopup(props: Record<string, unknown>, env: HouseEnvelope | null = latestHouse) {
  const slug = typeof props.slug === 'string' ? props.slug : '';
  const name = typeof props.name === 'string' ? props.name : 'Constituency';
  const m = env?.members[slug];
  const rows: [string, string][] = [['Member', m ? `${m.name}${m.party ? `, ${m.party}` : ''}` : env ? 'no one recorded' : 'Loading…']];
  if (typeof props.district === 'string') rows.push(['District', props.district]);
  return {
    title: name,
    subtitle: m?.changed ? 'As recorded, with changes since the election of 5 March 2026' : 'As elected on 5 March 2026; later changes are recorded when members send them with a source',
    rows,
    link: { href: `/offices/house-${slug}`, label: 'Member for this constituency: the record' },
    links: [{ href: `/elections/house-2026/${slug}`, label: 'Every candidate' }],
  };
}

export const HOUSE_NOTE = 'The 165 constituencies shaded by the party of their member of the House, as elected in March 2026 and with any change recorded since. Outlines built by OnNepal from the Election Commission’s delimitation of 2074 and ward boundaries from OpenStreetMap; party-list members are not shown on the map.';
export const HOUSE_CREDIT = 'Constituencies: OnNepal, from the <a href="https://election.gov.np" target="_blank" rel="noopener">Election Commission</a>’s delimitation (2074) and ward boundaries © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors (ODbL); local levels: Local Boundaries (MIT)';
