import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OFFICES_NOTE, currentTerm, levelOffices, officeBySlug, type Office } from '@/lib/offices';
import { fmt } from '@/components/elections/tables';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const o = officeBySlug((await params).slug);
  if (!o) return { title: 'Office not found', robots: { index: false } };
  const t = await currentTerm(o);
  const who = t && t !== 'gone' ? `${t.person.name} (${t.partyEn}) was elected on ${formatDay(t.from)}. ` : '';
  return {
    alternates: { canonical: `https://onnepal.com${o.href}` },
    title: o.title,
    description: `${o.title} (${o.titleNe}): ${who}Who holds the office, with the election result and its source.`,
  };
}

export default async function OfficePage({ params }: Props) {
  const o = officeBySlug((await params).slug);
  if (!o) notFound();
  const t = await currentTerm(o);
  if (t === 'gone') throw new Error('The ward chairs file could not be read');
  const siblings = o.level ? levelOffices(o.level).filter((x) => x.slug !== o.slug) : [];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/offices">Who holds office</Link> · {o.tier === 'federal' ? 'House of Representatives' : 'Local government'}</div>
        <h1 className="page-hero-title">{o.title}</h1>
        <p className="page-hero-sub"><span lang="ne">{o.titleNe}</span></p>
      </div>

      <div className="page-shell pb-24 space-y-10 max-w-4xl">
        <section aria-labelledby="holder">
          <h2 id="holder" className="t-display mb-3" style={{ fontSize: 22 }}>Elected</h2>
          {t ? (
            <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-5">
              <p className="t-display" style={{ fontSize: 24 }}>
                <Link href={t.person.href} className="underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{t.person.name}</Link>
              </p>
              <p lang="ne" className="text-sm text-[var(--ink-500)]">{t.person.nameNe}</p>
              <dl className="mt-4 grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
                <Fact k="Party">{t.partyEn}{t.partyEn !== t.partyNe && <span lang="ne" className="block text-xs text-[var(--ink-500)]">{t.partyNe}</span>}</Fact>
                <Fact k="How">{t.how === 'elected-unopposed' ? 'Elected unopposed' : `Elected with ${fmt(t.votes)} votes`}</Fact>
                <Fact k="Election">{t.election}</Fact>
                <Fact k="Source"><a href={t.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{t.source.label}</a> · <Link href={o.place.href} className="underline underline-offset-4">every candidate</Link></Fact>
              </dl>
              {t.person.latinByOnNepal && <p className="t-meta mt-3">The Election Commission gives this name in Nepali only; the Latin spelling is OnNepal&rsquo;s.</p>}
            </div>
          ) : (
            <p className="text-sm text-[var(--ink-700)]">No one is recorded for this office.</p>
          )}
          <p className="mt-4 text-sm text-[var(--ink-700)] max-w-3xl" role="note">{OFFICES_NOTE}</p>
        </section>

        <section aria-labelledby="where">
          <h2 id="where" className="t-display mb-3" style={{ fontSize: 22 }}>Where</h2>
          <p className="text-sm">
            <Link href={o.place.href} className="underline underline-offset-4">{o.place.name}</Link>{' '}
            · <Link href={`/district/${o.place.districtSlug}`} className="underline underline-offset-4">{o.place.district} district</Link>, {o.place.province} Province
          </p>
        </section>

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

/** "Ward 3 chair" or "Deputy mayor", for a list of a local level's offices. */
function shortName(o: Office): string {
  if (o.ref.kind === 'ward-chair') return `Ward ${o.ref.ward} chair`;
  if (o.ref.kind === 'house') return o.title;
  return o.ref.post;
}

function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
}
