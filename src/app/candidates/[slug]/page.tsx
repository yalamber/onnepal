import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  ELECTIONS_NOTE, EC_RESULTS, HOR_ELECTION, LOCAL_ELECTION, horCandidateHref, horCandidateWhere, localHead, localHeadHref, parseCandidateSlug, pct,
  type HorCandidate, type LocalCandidate,
} from '@/lib/elections';
import { readConstituency, readLocalLevel } from '@/lib/elections/files';
import { headOffice, houseOfficeFor, wardChairById, wardChairHref } from '@/lib/offices';
import { subjectFor } from '@/lib/elections/subjects';
import { districtSlug } from '@/lib/districts/rules';
import { CandidateNews } from '@/components/elections/candidate-news';
import { fmt } from '@/components/elections/tables';

type Props = { params: Promise<{ slug: string }> };

interface Profile {
  kind: 'h' | 'l';
  id: number;
  href: string;
  name: string;
  nameNe: string;
  latinByOnNepal: boolean;
  partyEn: string;
  partyNe: string;
  role: string;
  race: { title: string; href: string; district: string; province: string };
  election: string;
  votes: number;
  unopposed?: boolean;
  elected: boolean;
  place: number;
  of: number;
  share: string;
  age: number | null;
  gender: string | null;
  education?: string | null;
  rivals: Array<{ name: string; partyEn: string; votes: number; elected: boolean; href: string | null }>;
  /** The office they were elected to, for the elected. */
  office: { title: string; href: string } | null;
}

/** Everything a profile shows, or null when the address names no candidate; 'gone' when the race file cannot be read. */
async function load(slug: string): Promise<Profile | null | 'gone'> {
  const p = parseCandidateSlug(slug);
  if (!p) return null;
  if (p.kind === 'h') {
    const where = horCandidateWhere(p.id);
    if (!where) return null;
    const file = await readConstituency(where.constituency.slug);
    if (!file) return 'gone';
    const i = file.candidates.findIndex((c) => c.id === p.id);
    const x: HorCandidate | undefined = file.candidates[i];
    if (!x) return null;
    const c = where.constituency;
    return {
      kind: 'h', id: x.id, href: horCandidateHref(x.id, x.latin), name: x.latin, nameNe: x.ne, latinByOnNepal: true,
      partyEn: x.partyEn, partyNe: x.partyNe, role: `Candidate for ${c.nameEn}`,
      race: { title: c.nameEn, href: `/elections/house-2026/${c.slug}`, district: c.district, province: c.province },
      election: `House of Representatives election, ${HOR_ELECTION.date}`,
      votes: x.votes, elected: x.elected, place: i + 1, of: file.candidates.length, share: pct(x.votes, file.validVotes),
      age: x.age, gender: x.gender, education: x.education,
      rivals: file.candidates.filter((o) => o.id !== x.id).slice(0, 5).map((o) => ({ name: o.latin, partyEn: o.partyEn, votes: o.votes, elected: o.elected, href: horCandidateHref(o.id, o.latin) })),
      office: x.elected ? officeLink(houseOfficeFor(c)) : null,
    };
  }
  const h = localHead(p.id);
  if (!h) return wardChairProfile(p.id);
  const file = await readLocalLevel(h.level.slug);
  if (!file) return 'gone';
  const post = file.posts.find((q) => q.post === h.head.post);
  const list: LocalCandidate[] = post?.candidates ?? [];
  const i = list.findIndex((c) => c.id === p.id);
  const x = list[i];
  if (!x) return null;
  const total = list.reduce((s, c) => s + c.votes, 0);
  return {
    kind: 'l', id: x.id, href: localHeadHref(x), name: x.en, nameNe: x.ne, latinByOnNepal: !!x.enByOnNepal,
    partyEn: x.partyEn, partyNe: x.partyNe, role: `${h.head.post} of ${h.level.name} ${h.level.type}`,
    race: { title: `${h.level.name} ${h.level.type}`, href: `/elections/local-2022/${h.level.slug}`, district: h.level.district, province: h.level.province },
    election: `Local elections, ${LOCAL_ELECTION.date}`,
    votes: x.votes, unopposed: x.unopposed, elected: x.elected, place: i + 1, of: list.length, share: pct(x.votes, total),
    age: x.age, gender: x.gender,
    rivals: list.filter((o) => o.id !== x.id).slice(0, 5).map((o) => ({ name: o.en, partyEn: o.partyEn, votes: o.votes, elected: o.elected, href: null })),
    office: officeLink(headOffice(h.level, h.head.post)),
  };
}

const officeLink = (o: { title: string; href: string } | null) => (o ? { title: o.title, href: o.href } : null);

/** A ward chair elected in 2022. */
async function wardChairProfile(id: number): Promise<Profile | null | 'gone'> {
  const found = await wardChairById(id);
  if (!found || found === 'gone') return found;
  const { chair: w, office } = found;
  const l = office.level!;
  const file = await readLocalLevel(l.slug);
  if (!file) return 'gone';
  const list: LocalCandidate[] = file.wardChairs.find((x) => x.ward === w.ward)?.candidates ?? [];
  const i = list.findIndex((c) => c.id === id);
  const total = list.reduce((s, c) => s + c.votes, 0);
  return {
    kind: 'l', id, href: wardChairHref(w), name: w.en, nameNe: w.ne, latinByOnNepal: w.enByOnNepal,
    partyEn: w.partyEn, partyNe: w.partyNe, role: `Ward ${w.ward} chair, ${l.name} ${l.type}`,
    race: { title: `${l.name} ${l.type}, ward ${w.ward}`, href: `/elections/local-2022/${l.slug}`, district: l.district, province: l.province },
    election: `Local elections, ${LOCAL_ELECTION.date}`,
    votes: w.votes, unopposed: w.unopposed, elected: true, place: i + 1, of: list.length || w.candidates, share: pct(w.votes, total),
    age: w.age, gender: w.gender,
    rivals: list.filter((o) => o.id !== id).slice(0, 5).map((o) => ({ name: o.en, partyEn: o.partyEn, votes: o.votes, elected: o.elected, href: null })),
    office: officeLink(office),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p || p === 'gone') return { title: 'Candidate', robots: { index: false } };
  return {
    alternates: { canonical: `https://onnepal.com${p.href}` },
    title: `${p.name}, ${p.role}`,
    // Ward chairs' profiles are thin (a name, a ward and a vote count): there for readers and links, not for search.
    ...(p.kind === 'l' && p.role.startsWith('Ward ') ? { robots: { index: false } } : {}),
    description: `${p.name} (${p.nameNe}), ${p.partyEn}: ${p.elected ? 'elected' : 'not elected'} in the ${p.election}${p.unopposed ? ', unopposed' : ` with ${fmt(p.votes)} votes`}. Results from the Election Commission, and news about them.`,
  };
}

export default async function CandidatePage({ params }: Props) {
  const slug = (await params).slug;
  const p = await load(slug);
  if (p === 'gone') throw new Error('The race file could not be read');
  if (!p) notFound();
  // One address for each candidate: an old or misspelt name part goes to the current one.
  if (`/candidates/${slug}` !== p.href) permanentRedirect(p.href);

  const facts: Array<[string, React.ReactNode]> = [
    ['Party', <>{p.partyEn}{p.partyEn !== p.partyNe && <span lang="ne" className="block text-xs text-[var(--ink-500)]">{p.partyNe}</span>}</>],
    [p.kind === 'h' ? 'Constituency' : 'Local level', <Link key="r" href={p.race.href} className="underline underline-offset-4">{p.race.title}</Link>],
    ['Result', p.elected ? (p.unopposed ? 'Elected unopposed' : 'Elected') : `Not elected (${ordinal(p.place)} of ${p.of})`],
    ...(p.office ? [['Office', <Link key="o" href={p.office.href} className="underline underline-offset-4">{p.office.title}</Link>] as [string, React.ReactNode]] : []),
    ...(!p.unopposed ? [['Votes', `${fmt(p.votes)} (${p.share})`] as [string, React.ReactNode]] : []),
    ...(p.age != null ? [['Age at the election', String(p.age)] as [string, React.ReactNode]] : []),
    ...(p.gender ? [['Gender', p.gender === 'man' ? 'Man' : p.gender === 'woman' ? 'Woman' : 'Other'] as [string, React.ReactNode]] : []),
    ...(p.education ? [['Education, as given to the Commission', <span key="e" lang="ne">{p.education}</span>] as [string, React.ReactNode]] : []),
    ['District', <Link key="d" href={`/district/${districtSlug(p.race.district)}`} className="underline underline-offset-4">{p.race.district}, {p.race.province} Province</Link>],
  ];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections">Elections</Link> · {p.election}</div>
        <h1 className="page-hero-title">{p.name}</h1>
        <p className="page-hero-sub"><span lang="ne">{p.nameNe}</span> · {p.role}</p>
      </div>

      <div className="page-shell pb-24 space-y-10 max-w-4xl">
        <section>
          <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="border-t border-[var(--ink-200)] pt-2">
                <dt className="t-meta">{k}</dt>
                <dd className="mt-0.5 text-[var(--ink-900)]">{v}</dd>
              </div>
            ))}
          </dl>
          {p.latinByOnNepal && <p className="t-meta mt-3">The Election Commission gives this name in Nepali only; the Latin spelling is OnNepal&rsquo;s and may differ from the one the candidate uses.</p>}
        </section>

        {p.rivals.length > 0 && (
          <section>
            <h2 className="t-display mb-3" style={{ fontSize: 22 }}>In the same race</h2>
            <ul className="text-sm space-y-1">
              {p.rivals.map((r) => (
                <li key={`${r.name}-${r.votes}`} className="flex justify-between gap-4 border-b border-[var(--ink-100)] py-1">
                  <span>{r.href ? <Link href={r.href} className="underline underline-offset-4 decoration-[var(--ink-300)]">{r.name}</Link> : r.name} <span className="text-[var(--ink-500)]">{r.partyEn}</span>{r.elected ? ' · elected' : ''}</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(r.votes)}</span>
                </li>
              ))}
            </ul>
            <p className="t-meta mt-2"><Link href={p.race.href} className="underline underline-offset-4">Every candidate in {p.race.title}</Link></p>
          </section>
        )}

        <CandidateNews subject={subjectFor(p.kind, p.id)} name={p.name} />

        <p className="t-meta">
          {ELECTIONS_NOTE} Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>.
        </p>
      </div>
    </main>
  );
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}
