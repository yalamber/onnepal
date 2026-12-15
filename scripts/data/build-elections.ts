/**
 * Election results for the site, from the Election Commission files gathered in map-build/elections/ (by the
 * scripts in scripts/data/elections/fetch/, described in scripts/data/elections/SOURCE.md).
 *
 *   npx --yes tsx scripts/data/build-elections.ts
 *
 * Writes:
 *   src/lib/elections/hor2026.json        parties, seats and the 165 constituencies with their winners (bundled)
 *   src/lib/elections/local2022.json      the 753 local levels with their heads (bundled)
 *   public/data/elections/hor2026/<slug>.json     every candidate in a constituency (read when a page needs it)
 *   public/data/elections/local2022/<slug>.json   every head candidate and ward chair in a local level
 *   public/data/elections/local2022-ward-chairs.json   the 6,743 ward chairs elected, one row each
 *   src/lib/elections/pa2022.json         the 330 provincial assembly constituencies of 2022 with their winners (bundled)
 *   public/data/elections/pa2022/<slug>.json      every candidate in a provincial constituency
 *   src/lib/districts/locallevel-names.json       the Nepali name of every local level, as the Commission writes it
 *
 * What is kept of a candidate: name, party, symbol, votes, whether elected, gender, age at the election, and (2026)
 * the education the Commission lists. Dates of birth, addresses, citizenship districts and the names of parents
 * and spouses, which the Commission also publishes, are left out. The Commission gives 2026 names in Nepali only:
 * the Latin spelling is OnNepal's (`romanise`). The build stops when the counts are not what they must be.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { romanise, slugify } from '../../src/lib/elections/translit';
import districtIndex from '../../src/lib/districts/index.json';

const IN = 'map-build/elections';
const read = <T,>(f: string): T => JSON.parse(readFileSync(`${IN}/${f}`, 'utf8')) as T;
const problems: string[] = [];

// ---- Parties ------------------------------------------------------------------
/** Parties' English names: the Commission's own where it gives one (2022), these by hand for the rest. */
const PARTY_EN: Record<string, string> = {
  // The Commission's own English for UML (2022), for the 2026 ballot's full name too.
  'नेपाल कम्युनिष्ट पार्टी (एकीकृत मार्क्सवादी लेनिनवादी)': 'Nepal Communist Party (UML)',
  'नेपाली काँग्रेस': 'Nepali Congress',
  'राष्ट्रिय स्वतन्त्र पार्टी': 'Rastriya Swatantra Party',
  'नेपाली कम्युनिष्ट पार्टी': 'Nepali Communist Party',
  'श्रम संस्कृति पार्टी': 'Shram Sanskriti Party',
  'राष्ट्रिय प्रजातन्त्र पार्टी': 'Rastriya Prajatantra Party',
  'उज्यालो नेपाल पार्टी': 'Ujyalo Nepal Party',
  'नेपाल कम्युनिस्ट पार्टी (माओवादी)': 'CPN (Maoist)',
  'जनता समाजवादी पार्टी, नेपाल': 'Janata Samajwadi Party, Nepal',
  'जनमत पार्टी': 'Janamat Party',
  'नेपाल कम्युनिष्ट पार्टी (संयुक्त)': 'CPN (United)',
  'प्रगतिशील लोकतान्त्रिक पार्टी': 'Pragatishil Loktantrik Party',
  'नेपाल सद्भावना पार्टी': 'Nepal Sadbhawana Party',
  'नेपाल मजदुर किसान पार्टी': 'Nepal Workers and Peasants Party',
  'लोकतान्त्रिक समाजवादी पार्टी, नेपाल': 'Loktantrik Samajwadi Party, Nepal',
  'नागरिक उन्मुक्ति पार्टी, नेपाल': 'Nagarik Unmukti Party, Nepal',
  'स्वतन्त्र': 'Independent',
  // Provincial assemblies 2022: parties the Commission gave no English name.
  'हाम्रो नेपाली पार्टी': 'Hamro Nepali Party',
  'नागरिक उन्मुक्ति पार्टी': 'Nagarik Unmukti Party',
  'नेपाल समाजवादी पार्टी': 'Nepal Samajwadi Party',
  'राष्ट्रिय प्रजातन्त्र पार्टी नेपाल': 'Rastriya Prajatantra Party Nepal',
};
/** The Commission marks a party that stood on a single symbol for an alliance; the name is the same party. */
const SINGLE_SYMBOL = /\s*\(एकल चुनाव चिन्ह\)\s*$/;

const heads = read<{ local_levels: Array<LocalLevel> }>('local2022-heads.json').local_levels;
const wards = read<{ wards: Array<{ ec_local_body_id: number; ward: number; candidates: RawLocalCandidate[] }> }>('local2022-ward-chairs.json').wards;
// The Commission's own English names come first; the list above fills the gaps.
for (const l of heads) for (const p of l.posts) for (const c of p.candidates) if (c.party_en) PARTY_EN[c.party_ne] = c.party_en;
const partyEn = (ne: string): { en: string; romanised: boolean } => {
  ne = ne.replace(SINGLE_SYMBOL, '');
  const known = PARTY_EN[ne.trim()] ?? PARTY_EN[ne.replace(SINGLE_SYMBOL, '').trim()];
  return known ? { en: known, romanised: false } : { en: romanise(ne), romanised: true };
};

// ---- House of Representatives 2026 ---------------------------------------------
interface RawHorCandidate {
  ec_candidate_id: number; name_ne: string; party_ne: string; symbol_ne: string; votes: number; elected: boolean;
  gender_ne: string; age: number | null; qualification_ne: string | null;
}
interface RawConstituency {
  province_en: string; district_en: string; district_slug: string; number: number; name_ne: string; name_en: string; total_votes_valid: number;
  candidates: RawHorCandidate[];
}
const GENDER: Record<string, string> = { पुरुष: 'man', महिला: 'woman', अन्य: 'other' };
const clean = (s: string | null | undefined) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  return t && t !== '0' && t !== '-' ? t : null;
};

const fptp = read<{ constituencies: RawConstituency[] }>('hor2026-fptp.json').constituencies;
const pr = read<{ meta: Record<string, unknown>; totals: Record<string, unknown>; parties: Array<Record<string, unknown>> }>('hor2026-pr.json');
if (fptp.length !== 165) problems.push(`${fptp.length} constituencies, not 165`);

const horOut = 'public/data/elections/hor2026';
rmSync(horOut, { recursive: true, force: true });
mkdirSync(horOut, { recursive: true });
const constituencies = fptp.map((c) => {
  const slug = slugify(c.name_en);
  const cands = [...c.candidates].sort((a, b) => b.votes - a.votes).map((x) => {
    const p = partyEn(x.party_ne);
    return {
      id: x.ec_candidate_id, ne: clean(x.name_ne)!, latin: romanise(clean(x.name_ne)!), partyNe: clean(x.party_ne) ?? '', partyEn: p.en, partyRomanised: p.romanised || undefined,
      symbolNe: clean(x.symbol_ne), votes: x.votes, elected: x.elected, gender: GENDER[x.gender_ne] ?? null, age: x.age ?? null, education: clean(x.qualification_ne),
    };
  });
  const winners = cands.filter((x) => x.elected);
  if (winners.length !== 1) problems.push(`${c.name_en}: ${winners.length} elected`);
  writeFileSync(`${horOut}/${slug}.json`, JSON.stringify({ slug, nameEn: c.name_en, nameNe: c.name_ne, district: c.district_en, province: c.province_en, validVotes: c.total_votes_valid, candidates: cands }));
  const w = winners[0];
  return {
    slug, nameEn: c.name_en, nameNe: c.name_ne, district: c.district_en, districtSlug: c.district_slug, province: c.province_en, number: c.number,
    validVotes: c.total_votes_valid, candidates: cands.length,
    winner: w ? { id: w.id, ne: w.ne, latin: w.latin, partyNe: w.partyNe, partyEn: w.partyEn, votes: w.votes, margin: w.votes - (cands[1]?.votes ?? 0) } : null,
  };
});
const candidateCount = constituencies.reduce((s, c) => s + c.candidates, 0);
/** Every 2026 candidate's constituency, by Commission id: what a profile address needs. */
const horWho: Record<number, [string, string]> = {};
for (const c of fptp) for (const x of c.candidates) horWho[x.ec_candidate_id] = [slugify(c.name_en), slugify(romanise(clean(x.name_ne)!))];
if (Object.keys(horWho).length !== candidateCount) problems.push('a candidate id is used twice');

const parties = pr.parties.map((p) => {
  const ne = String(p.party_ne ?? p.name_ne ?? '');
  const e = partyEn(ne);
  return {
    ne, en: e.en, romanised: e.romanised || undefined,
    prVotes: Number(p.pr_votes ?? p.votes ?? 0), prSeats: Number(p.pr_seats ?? 0), fptpSeats: Number(p.fptp_seats ?? 0),
  };
}).sort((a, b) => b.prSeats + b.fptpSeats - (a.prSeats + a.fptpSeats) || b.prVotes - a.prVotes);
const seats = parties.reduce((s, p) => s + p.prSeats + p.fptpSeats, 0);
if (seats !== 275) problems.push(`${seats} seats, not 275 (check the party fields in hor2026-pr.json: ${Object.keys(pr.parties[0]).join(', ')})`);

// ---- Local levels 2022 ------------------------------------------------------------
interface RawLocalCandidate {
  ec_candidate_id: number; name_ne: string; name_en: string | null; party_ne: string; party_en: string | null; symbol_ne: string;
  votes: number; elected: boolean; unopposed: boolean; gender_ne: string; age: number | null;
}
interface LocalLevel {
  ec_local_body_id: number; name_ne: string; type_en: string; district_en: string; district_slug: string; province_en: string; wards: number;
  posts: Array<{ post: string; candidates: RawLocalCandidate[] }>;
}

const TYPE: Record<string, string> = { 'rural municipality': 'Rural Municipality', municipality: 'Municipality', 'sub-metropolitan city': 'Sub-Metropolitan City', 'metropolitan city': 'Metropolitan City' };
const TYPE_WORDS = /\s*(गाउँपालिका|गाउँपालिक|उपमहानगरपालिका|महानगरपालिका|नगरपालिका)\s*$/;
const ours = (districtIndex as unknown as { districts: Array<{ name: string; slug: string; localLevels: Array<{ name: string; type: string }> }> }).districts;
// The last build's names (the Commission's Nepali, with Wikidata's item where it has one, matched by
// scripts/data in December 2026): a first guess at the pairing, and where each local level's Wikidata id is kept.
const wikidataNe = (JSON.parse(readFileSync('src/lib/districts/locallevel-names.json', 'utf8')) as { names: Record<string, { ne: string; qid?: string }> }).names;

/** Letters only, for comparing a romanised Nepali name with the boundary files' spelling. */
const latinKey = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '')
  .replace(/w/g, 'b').replace(/v/g, 'b').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/sh/g, 's').replace(/chh/g, 'ch').replace(/h/g, '').replace(/a/g, '');
const neKey = (s: string) => s.replace(TYPE_WORDS, '').replace(/[\s‌‍्]/g, '').replace(/ँ/g, 'ं').replace(/ी/g, 'ि').replace(/ू/g, 'ु').replace(/[,.]/g, '');
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/**
 * Local levels renamed after the boundary files were drawn: the boundary files' name → the name in use (the
 * Commission's, romanised). Each was placed by the point Wikidata or Wikipedia gives for the new name, inside the old
 * outline (December 2026), or by elimination within its district: Gangadev (Q105102529) in Sukidaha, Paribartan
 * (Q105102544) in Duikholi, so Sunil Smriti is Suwarnabati; Kumakh (Q96386419) in Dhorchaur, so Siddha Kumakh is
 * Kumakhmalika; Khaptad Chhededaha (Q97159753) in Chhededaha; Wikipedia redirects Jagannath to Pandav Gufa.
 */
const RENAMED: Record<string, { now: string; ne: string }> = {
  'Rolpa|Sukidaha': { now: 'Gangadev', ne: 'गंगादेव गाउँपालिका' },
  'Rolpa|Duikholi': { now: 'Pariwartan', ne: 'परिवर्तन गाउँपालिका' },
  'Rolpa|Suwarnabati': { now: 'Sunil Smriti', ne: 'सुनिल स्मृति गाउँपालिका' },
  'Salyan|Dhorchaur': { now: 'Kumakh', ne: 'कुमाख गाउँपालिका' },
  'Salyan|Kumakhmalika': { now: 'Siddha Kumakh', ne: 'सिद्ध कुमाख गाउँपालिका' },
  'Bajura|Chhededaha': { now: 'Khaptad Chhededaha', ne: 'खप्तड छेडेदह गाउँपालिका' },
  'Bajura|Pandav Gupha': { now: 'Jagannath', ne: 'जगन्नाथ गाउँपालिका' },
};

/** Each Commission local level paired with the boundary files' one: by Wikidata's Nepali name, then by spelling, then the last left in its district. */
const paired = new Map<number, { district: string; districtSlug: string; name: string; type: string }>();
for (const d of ours) {
  const ec = heads.filter((l) => l.district_slug === d.slug);
  if (ec.length !== d.localLevels.length) problems.push(`${d.name}: ${ec.length} local levels from the Commission, ${d.localLevels.length} in the boundary files`);
  const left = new Set(d.localLevels.map((l) => l.name));
  const take = (l: LocalLevel, name: string) => { paired.set(l.ec_local_body_id, { district: d.name, districtSlug: d.slug, name, type: d.localLevels.find((x) => x.name === name)!.type }); left.delete(name); };
  // 0. Renamed since the boundary files.
  for (const l of ec) {
    const hit = Object.entries(RENAMED).find(([k, v]) => k.startsWith(`${d.name}|`) && neKey(v.ne) === neKey(l.name_ne));
    if (hit) take(l, hit[0].split('|')[1]);
  }
  // 1. Wikidata's Nepali label for one of ours equals the Commission's name.
  for (const l of ec) {
    if (paired.has(l.ec_local_body_id)) continue;
    const hit = d.localLevels.find((o) => left.has(o.name) && wikidataNe[`${d.name}|${o.name}`] && neKey(wikidataNe[`${d.name}|${o.name}`].ne) === neKey(l.name_ne) && o.type === TYPE[l.type_en]);
    if (hit) take(l, hit.name);
  }
  // 2. The nearest spelling of the same type, when clearly nearest.
  for (const l of ec) {
    if (paired.has(l.ec_local_body_id)) continue;
    const k = latinKey(romanise(l.name_ne.replace(TYPE_WORDS, '')));
    const scored = d.localLevels.filter((o) => left.has(o.name) && o.type === TYPE[l.type_en]).map((o) => ({ o, s: editDistance(k, latinKey(o.name)) })).sort((a, b) => a.s - b.s);
    if (scored[0] && scored[0].s <= Math.max(2, Math.floor(k.length / 3)) && (!scored[1] || scored[1].s > scored[0].s)) take(l, scored[0].o.name);
  }
  // 3. One of a type left on each side.
  for (const l of ec) {
    if (paired.has(l.ec_local_body_id)) continue;
    const same = d.localLevels.filter((o) => left.has(o.name) && o.type === TYPE[l.type_en]);
    const ecSame = ec.filter((x) => !paired.has(x.ec_local_body_id) && x.type_en === l.type_en);
    if (same.length === 1 && ecSame.length === 1) take(l, same[0].name);
    else problems.push(`${d.name}: could not pair ${l.name_ne} (${l.type_en}) with one of ${[...left].join(', ')}`);
  }
}

const localOut = 'public/data/elections/local2022';
rmSync(localOut, { recursive: true, force: true });
mkdirSync(localOut, { recursive: true });
const POST_EN: Record<string, string> = { mayor: 'Mayor', 'deputy mayor': 'Deputy mayor', deputy_mayor: 'Deputy mayor', chair: 'Chair', 'vice chair': 'Vice chair', vice_chair: 'Vice chair' };
const localCand = (x: RawLocalCandidate) => {
  const p = x.party_en ? { en: x.party_en, romanised: false } : partyEn(x.party_ne);
  return {
    id: x.ec_candidate_id, ne: clean(x.name_ne)!, en: clean(x.name_en) ?? romanise(clean(x.name_ne)!), enByOnNepal: !clean(x.name_en) || undefined,
    partyNe: clean(x.party_ne) ?? '', partyEn: p.en, partyRomanised: p.romanised || undefined, symbolNe: clean(x.symbol_ne),
    votes: x.votes, elected: x.elected, unopposed: x.unopposed || undefined, gender: GENDER[x.gender_ne] ?? null, age: x.age ?? null,
  };
};
const localNames: Record<string, { ne: string; qid?: string }> = {};
/** Every ward chair elected, for their profile pages and the list of office holders: one row each, as arrays. */
const wardChairRows: unknown[][] = [];
const levels = heads.map((l) => {
  const ours1 = paired.get(l.ec_local_body_id);
  const renamed = ours1 ? RENAMED[`${ours1.district}|${ours1.name}`] : undefined;
  const name = renamed?.now ?? ours1?.name ?? romanise(l.name_ne.replace(TYPE_WORDS, ''));
  const slug = `${ours1?.districtSlug ?? l.district_slug}-${slugify(name)}`;
  if (ours1) localNames[`${ours1.district}|${ours1.name}`] = { ne: clean(l.name_ne)!, ...(wikidataNe[`${ours1.district}|${ours1.name}`]?.qid ? { qid: wikidataNe[`${ours1.district}|${ours1.name}`].qid } : {}) };
  const posts = l.posts.map((p) => {
    const cands = [...p.candidates].sort((a, b) => b.votes - a.votes).map(localCand);
    if (cands.filter((c) => c.elected).length !== 1) problems.push(`${name}, ${p.post}: ${cands.filter((c) => c.elected).length} elected`);
    return { post: POST_EN[p.post] ?? p.post, candidates: cands };
  });
  const wardChairs = wards.filter((w) => w.ec_local_body_id === l.ec_local_body_id).sort((a, b) => a.ward - b.ward)
    .map((w) => ({ ward: w.ward, candidates: [...w.candidates].sort((a, b) => b.votes - a.votes).map(localCand) }));
  for (const w of wardChairs) {
    const x = w.candidates.find((c) => c.elected);
    if (!x) { problems.push(`${name}, ward ${w.ward}: no chair elected`); continue; }
    wardChairRows.push([x.id, slug, w.ward, x.en, x.ne, x.enByOnNepal ? 1 : 0, x.partyEn, x.partyNe, x.votes, x.unopposed ? 1 : 0, x.gender, x.age, w.candidates.length]);
  }
  writeFileSync(`${localOut}/${slug}.json`, JSON.stringify({ slug, name, boundaryName: renamed ? ours1!.name : undefined, nameNe: clean(l.name_ne), type: ours1?.type ?? TYPE[l.type_en], district: ours1?.district ?? l.district_en, province: l.province_en, posts, wardChairs }));
  return {
    id: l.ec_local_body_id, slug, name, boundaryName: renamed ? ours1!.name : undefined, nameNe: clean(l.name_ne)!, type: ours1?.type ?? TYPE[l.type_en], district: ours1?.district ?? l.district_en,
    districtSlug: ours1?.districtSlug ?? l.district_slug, province: l.province_en, wards: wardChairs.length,
    heads: posts.map((p) => {
      const w = p.candidates.find((c) => c.elected)!;
      return { post: p.post, id: w.id, ne: w.ne, en: w.en, enByOnNepal: w.enByOnNepal, partyNe: w.partyNe, partyEn: w.partyEn, votes: w.votes, unopposed: w.unopposed };
    }),
  };
});
if (levels.length !== 753) problems.push(`${levels.length} local levels, not 753`);
if (new Set(levels.map((l) => l.slug)).size !== levels.length) problems.push('two local levels have the same address');
if (Object.keys(localNames).length !== 753) problems.push(`${Object.keys(localNames).length} local levels paired with the boundary files, not 753`);

if (wardChairRows.length !== 6743) problems.push(`${wardChairRows.length} ward chairs, not 6,743`);
if (new Set(wardChairRows.map((r) => r[0])).size !== wardChairRows.length) problems.push('a ward chair id is used twice');
// Heads and ward chairs share the address form /candidates/<name>-l<id>: an id in both would hide the ward chair.
const headIds = new Set(levels.flatMap((l) => l.heads.map((h) => h.id)));
for (const r of wardChairRows) if (headIds.has(r[0] as number)) problems.push(`ward chair id ${r[0]} is also a head's`);
// ---- Provincial assemblies 2022, first past the post -------------------------------
interface RawPaConstituency {
  province_en: string; district_en: string; district_slug: string; house_number: number; sub: 'A' | 'B'; name_en: string; name_ne: string;
  total_votes_valid: number; candidates: RawHorCandidate[];
}
const paRaw = read<{ constituencies: RawPaConstituency[] }>('pa2022-fptp.json').constituencies;
if (paRaw.length !== 330) problems.push(`${paRaw.length} provincial constituencies, not 330`);
const paOut = 'public/data/elections/pa2022';
rmSync(paOut, { recursive: true, force: true });
mkdirSync(paOut, { recursive: true });
const paConstituencies = paRaw.map((c) => {
  const slug = `${c.district_slug}-${c.house_number}${c.sub.toLowerCase()}`;
  const cands = [...c.candidates].sort((a, b) => b.votes - a.votes).map((x) => {
    const p = partyEn(x.party_ne);
    return {
      id: x.ec_candidate_id, ne: clean(x.name_ne)!, latin: romanise(clean(x.name_ne)!), partyNe: (clean(x.party_ne) ?? '').replace(SINGLE_SYMBOL, ''), partyEn: p.en, partyRomanised: p.romanised || undefined,
      symbolNe: clean(x.symbol_ne), votes: x.votes, elected: x.elected, gender: GENDER[x.gender_ne] ?? null, age: x.age ?? null, education: clean(x.qualification_ne),
    };
  });
  const winners = cands.filter((x) => x.elected);
  if (winners.length !== 1) problems.push(`${c.name_en}: ${winners.length} elected`);
  writeFileSync(`${paOut}/${slug}.json`, JSON.stringify({ slug, nameEn: c.name_en, nameNe: c.name_ne, district: c.district_en, province: c.province_en, validVotes: c.total_votes_valid, candidates: cands }));
  const w = winners[0];
  return {
    slug, nameEn: c.name_en, nameNe: c.name_ne, district: c.district_en, districtSlug: c.district_slug, province: c.province_en,
    house: c.house_number, sub: c.sub, validVotes: c.total_votes_valid, candidates: cands.length,
    winner: w ? { id: w.id, ne: w.ne, latin: w.latin, partyNe: w.partyNe, partyEn: w.partyEn, partyRomanised: w.partyRomanised, gender: w.gender, votes: w.votes, margin: w.votes - (cands[1]?.votes ?? 0) } : null,
  };
});
if (new Set(paConstituencies.map((c) => c.slug)).size !== paConstituencies.length) problems.push('two provincial constituencies have the same address');
// Two provincial constituencies to each House one: the provincial set must cover the 2022 House seats' districts.
for (const c of paConstituencies) if (!paConstituencies.some((o) => o.districtSlug === c.districtSlug && o.house === c.house && o.sub !== c.sub)) problems.push(`${c.nameEn} has no twin`);

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
writeFileSync('src/lib/elections/pa2022.json', `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), constituencies: paConstituencies })}\n`);

writeFileSync('src/lib/elections/hor2026.json', `${JSON.stringify({
  built: new Date().toISOString().slice(0, 10), validVotesPr: pr.meta.valid_votes ?? null, votesCastPr: pr.meta.votes_cast ?? null,
  parties, constituencies, who: horWho,
})}\n`);
writeFileSync('public/data/elections/local2022-ward-chairs.json', JSON.stringify({
  built: new Date().toISOString().slice(0, 10),
  columns: ['id', 'level', 'ward', 'en', 'ne', 'enByOnNepal', 'partyEn', 'partyNe', 'votes', 'unopposed', 'gender', 'age', 'candidates'],
  rows: wardChairRows,
}));
writeFileSync('src/lib/elections/local2022.json', `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), levels })}\n`);
writeFileSync('src/lib/districts/locallevel-names.json', `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), source: 'Election Commission of Nepal, local election results 2079 BS (2022); Wikidata item ids (CC0) where Wikidata has the local level', names: localNames }, null, 1)}\n`);
console.log(`House 2026: ${constituencies.length} constituencies, ${candidateCount} candidates, ${parties.length} parties, ${seats} seats.`);
console.log(`Provincial 2022: ${paConstituencies.length} constituencies, ${paConstituencies.reduce((s, c) => s + c.candidates, 0)} candidates.`);
console.log(`Local 2022: ${levels.length} local levels, ${levels.reduce((s, l) => s + l.heads.length, 0)} heads, ${levels.reduce((s, l) => s + l.wards, 0)} wards; all paired with the boundary files.`);
