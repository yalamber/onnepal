import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { listApprovedChanges } from '@/lib/db/queries/office-changes';
import { CHANGES_NOTE, leftPhrase, type TimelineTerm } from '@/lib/offices/changes';
import { OFFICES_NOTE, currentTerm, levelOffices, officeBySlug, officeTimeline, type Office } from '@/lib/offices';
import { SuggestChange } from '@/components/offices/suggest-change';
import { fmt } from '@/components/elections/tables';

// Read on every request: an approved change, or its take-down, shows at once.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const o = officeBySlug(slug);
  if (!o) return null;
  const t = await currentTerm(o);
  if (t === 'gone') throw new Error('The ward chairs file could not be read');
  const line = officeTimeline(t, await listApprovedChanges(getDb(getD1Database()), o.slug));
  return { o, t, line };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const got = await load((await params).slug);
  if (!got) return { title: 'Office not found', robots: { index: false } };
  const { o, line } = got;
  return {
    alternates: { canonical: `https://onnepal.com${o.href}` },
    title: o.title,
    description: o.ref.kind === 'named'
      ? `${o.title} (${o.titleNe}): who holds the office and who has held it, as recorded with sources.`
      : `${o.title} (${o.titleNe}): who holds the office and who has held it, from the election result and changes recorded with their sources.`,
    // A named office with nothing recorded yet is an empty page: not for search engines until it has a holder. A ward
    // chair's office is a name and a vote count: there for readers and links, not for search.
    ...((o.ref.kind === 'named' && line.terms.length === 0) || o.ref.kind === 'ward-chair' ? { robots: { index: false } } : {}),
  };
}

export default async function OfficePage({ params }: Props) {
  const got = await load((await params).slug);
  if (!got) notFound();
  const { o, t, line } = got;
  const siblings = o.level ? levelOffices(o.level).filter((x) => x.slug !== o.slug) : [];
  const now = line.current;
  const lastEnded = !now && line.terms.length ? line.terms[line.terms.length - 1] : null;

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/offices">Who holds office</Link> · {o.tier === 'local' ? 'Local government' : o.tier === 'province' ? 'Province' : 'Federal'}</div>
        <h1 className="page-hero-title">{o.title}</h1>
        <p className="page-hero-sub"><span lang="ne">{o.titleNe}</span></p>
      </div>

      <div className="page-shell pb-24 space-y-10 max-w-4xl">
        <section aria-labelledby="holder">
          <h2 id="holder" className="t-display mb-3" style={{ fontSize: 22 }}>{!now ? 'Who holds the office' : line.changed ? 'Holds the office, as recorded' : t ? 'Elected' : 'Holds the office'}</h2>
          {now ? (
            <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-5">
              <p className="t-display" style={{ fontSize: 24 }}>
                {now.href ? <Link href={now.href} className="underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{now.name}</Link> : now.name}
              </p>
              {now.nameNe && <p lang="ne" className="text-sm text-[var(--ink-500)]">{now.nameNe}</p>}
              <dl className="mt-4 grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
                {now.party && <Fact k="Party">{now.party}</Fact>}
                <Fact k="How">{t && now.href === t.person.href && t.votes != null ? `Elected with ${fmt(t.votes)} votes` : now.how}</Fact>
                <Fact k="Since">{day(now.from)}</Fact>
                {t && now.href === t.person.href && <Fact k="Election">{t.election}</Fact>}
                <Fact k="Source"><Sources term={now} />{t && now.href === t.person.href && <> · <Link href={o.place.href} className="underline underline-offset-4">every candidate</Link></>}</Fact>
              </dl>
              {t && now.href === t.person.href && t.person.latinByOnNepal && <p className="t-meta mt-3">The Election Commission gives this name in Nepali only; the Latin spelling is OnNepal&rsquo;s.</p>}
            </div>
          ) : lastEnded ? (
            <p className="text-sm text-[var(--ink-900)]">No one is recorded as holding the office since {day(lastEnded.to!)}, when {lastEnded.name} {leftPhrase(lastEnded.endedKey)}.</p>
          ) : (
            <p className="text-sm text-[var(--ink-700)]">Not recorded yet. If you know who holds it, suggest it below with a source.</p>
          )}
          <p className="mt-4 text-sm text-[var(--ink-700)] max-w-3xl" role="note">{line.changed || !t ? CHANGES_NOTE : OFFICES_NOTE}</p>
        </section>

        {(line.changed || line.terms.length > 1) && (
          <section aria-labelledby="record">
            <h2 id="record" className="t-display mb-3" style={{ fontSize: 22 }}>The record</h2>
            <ol className="space-y-3 text-sm">
              {[...line.terms].reverse().map((x, i) => (
                <li key={`${line.terms.length - i}`} className="border-t border-[var(--ink-100)] pt-2">
                  <p><span className="font-medium">{x.href ? <Link href={x.href} className="underline underline-offset-4">{x.name}</Link> : x.name}</span>{x.party && <span className="text-[var(--ink-500)]"> · {x.party}</span>}</p>
                  <p className="text-[var(--ink-700)]">{x.how}, {day(x.from)}{x.to ? ` · ${x.ended ?? 'Left'}, ${day(x.to)}` : ' · holds it now, as recorded'}</p>
                  <p className="t-meta">Source: <Sources term={x} /></p>
                </li>
              ))}
            </ol>
          </section>
        )}

        <SuggestChange office={o.slug} />

        {o.place.district && (
          <section aria-labelledby="where">
            <h2 id="where" className="t-display mb-3" style={{ fontSize: 22 }}>Where</h2>
            <p className="text-sm">
              <Link href={o.place.href} className="underline underline-offset-4">{o.place.name}</Link>{' '}
              · <Link href={`/district/${o.place.districtSlug}`} className="underline underline-offset-4">{o.place.district} district</Link>, {o.place.province} Province
            </p>
          </section>
        )}

        {siblings.length > 0 && (
          <section aria-labelledby="others">
            <h2 id="others" className="t-display mb-3" style={{ fontSize: 22 }}>Other offices in {o.place.name}</h2>
            <ul className="text-sm grid sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-1">
              {siblings.map((s) => <li key={s.slug}><Link href={s.href} className="underline underline-offset-4 decoration-[var(--ink-300)]">{shortName(s)}</Link></li>)}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

function Fact({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-[var(--ink-200)] pt-2">
      <dt className="t-meta">{k}</dt>
      <dd className="mt-0.5 text-[var(--ink-900)]">{children}</dd>
    </div>
  );
}

function Sources({ term }: { term: TimelineTerm }) {
  return (
    <>
      {term.sources.map((s, i) => (
        <span key={`${s.url}-${i}`}>{i > 0 ? ', ' : ''}<a href={s.url} target="_blank" rel="nofollow ugc noopener noreferrer" className="underline underline-offset-4">{s.site === 'result.election.gov.np' ? 'Election Commission of Nepal' : s.site}</a></span>
      ))}
    </>
  );
}

/** "Ward 3 chair" or "Deputy mayor", for a list of a local level's offices. */
function shortName(o: Office): string {
  if (o.ref.kind === 'ward-chair') return `Ward ${o.ref.ward} chair`;
  if (o.ref.kind === 'head' || o.ref.kind === 'deputy') return o.ref.post;
  return o.title;
}

function day(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
}
