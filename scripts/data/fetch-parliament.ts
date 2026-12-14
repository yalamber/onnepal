/**
 * The members of the House of Representatives as the Federal Parliament Secretariat lists them, for the daily check
 * of who holds office (src/lib/offices/parliament.ts). Run once a day by the owner's scheduled task on their Mac
 * ("OnNepal: refresh Parliament's member list"), which opens and merges a pull request only when the list changed:
 *
 *   NODE_EXTRA_CA_CERTS=scripts/data/parliament/sectigo-dv-r36.pem npx --yes tsx scripts/data/fetch-parliament.ts
 *
 * The parliament's server sends its certificate without the intermediate that signed it, so Node (and Cloudflare)
 * cannot check it; the intermediate is in scripts/data/parliament/ (Sectigo's public CA certificate, from the address
 * the server's own certificate names; it only helps Node build the chain to a root it already trusts).
 *
 * The list comes from the feed behind https://hr.parliament.gov.np/np/members (api/v1/members), which holds every
 * member since 2074 and the secretariat's staff: kept are the members registered in 2082 BS. Only name, party, seat
 * and role are written; the feed also carries dates of birth and photos, which are not.
 *
 * Writes src/lib/offices/parliament.json only when the list changed (so a pull request is opened only then). Stops
 * without writing when the answer does not look like the House: too few or too many members, or seats it cannot place.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { matchDistrict } from '../../src/lib/data-join';

const URL = 'https://hr.parliament.gov.np/api/v1/members?page=1&show_member=active';
const OUT = 'src/lib/offices/parliament.json';
const YEAR = 2082;

interface Raw {
  id: number; member_type: string; registered_date: number | null; status: number; election_area_no: number | null;
  district: { name_en: string; name_np: string } | null;
  political_party: { party_name_en: string; party_name_np: string } | null;
  election_type: { election_type_en: string } | null;
  parliament_member_translations: Array<{ locale: string; name: string }>;
}

export interface Member {
  pid: number; ne: string; en: string; partyEn: string; partyNe: string;
  kind: 'constituency' | 'party-list'; districtSlug: string | null; number: number | null;
  role: 'member' | 'speaker' | 'deputy-speaker';
}

/**
 * Parliament writes the two Nawalparasi districts as "Nawalparasi (East of Bardaghat Susta)" and plain
 * "Nawalparasi"; the plain one is the western district (its members are the winners of nawalparasi-west-1 and -2).
 */
function districtSlug(d: { name_en: string; name_np: string }): string | null {
  if (/^nawalparasi$/i.test(d.name_en.trim())) return 'nawalparasi-west';
  if (/nawalparasi.*east/i.test(d.name_en)) return 'nawalparasi-east';
  const m = matchDistrict(d.name_en);
  const n = matchDistrict(d.name_np);
  const a = 'slug' in m ? m.slug : null;
  const b = 'slug' in n ? n.slug : null;
  return a && (!b || a === b) ? a : b;
}

const clean = (s: string | undefined) => (s ?? '').replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim();

async function main() {
  const res = await fetch(URL, { headers: { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com)', Accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`The parliament answered ${res.status}`);
  const all = ((await res.json()) as { data: Raw[] }).data;
  const problems: string[] = [];
  const members: Member[] = all
    .filter((x) => x.registered_date === YEAR && ['member', 'speaker', 'vicespeaker'].includes(x.member_type) && x.status === 1)
    .map((x) => {
      const tr = Object.fromEntries(x.parliament_member_translations.map((t) => [t.locale, clean(t.name)]));
      const direct = x.election_type?.election_type_en === 'Direct';
      const slug = x.district ? districtSlug(x.district) : null;
      if (direct && (!slug || !x.election_area_no)) problems.push(`no seat for ${tr.np ?? x.id}`);
      return {
        pid: x.id, ne: tr.np ?? '', en: tr.en ?? '',
        partyEn: clean(x.political_party?.party_name_en), partyNe: clean(x.political_party?.party_name_np),
        kind: direct ? 'constituency' as const : 'party-list' as const,
        districtSlug: slug, number: direct ? x.election_area_no : null,
        role: x.member_type === 'speaker' ? 'speaker' as const : x.member_type === 'vicespeaker' ? 'deputy-speaker' as const : 'member' as const,
      };
    })
    .sort((a, b) => a.pid - b.pid);

  const seats = members.filter((m) => m.kind === 'constituency');
  if (members.length < 250 || members.length > 280) problems.push(`${members.length} members, not about 275`);
  if (seats.length < 150 || seats.length > 165) problems.push(`${seats.length} constituency members, not about 165`);
  if (new Set(seats.map((m) => `${m.districtSlug}-${m.number}`)).size !== seats.length) problems.push('two members for one constituency');
  if (members.some((m) => !m.ne || !m.en)) problems.push('a member without a name');
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

  let before: { asOf: string; members: Member[] } | null = null;
  try { before = JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* first run */ }
  if (before && JSON.stringify(before.members) === JSON.stringify(members)) {
    console.log(`No change: ${members.length} members, as of ${before.asOf}.`);
    return;
  }
  const asOf = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());
  writeFileSync(OUT, `${JSON.stringify({
    source: 'Federal Parliament Secretariat, list of members of the House of Representatives', url: 'https://hr.parliament.gov.np/np/members', asOf, members,
  }, null, 1)}\n`);
  console.log(`Written: ${members.length} members (${seats.length} constituency, ${members.length - seats.length} party-list), as of ${asOf}.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
