import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PROVINCE_LIST, districtMapHref, districtTowns, provinceBySlug, provinceTreks } from '@/lib/districts';
import { POPULATION, POPULATION_CHANGES, POPULATION_LICENCE_URL, POPULATION_NOTE, POPULATION_YEAR, density, districtPopulation, formatDensity, nationalTotals, provinceTotals, roundPeople, share, womenPer100Men } from '@/lib/population';
import { hospitalsIn } from '@/lib/hospitals';
import { provinceGov } from '@/lib/government/provinces';
import { DistrictMap } from '@/components/district/district-map';
import '@/components/map/map.css';
import '../../city/city.css';

interface Props { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = provinceBySlug(slug);
  if (!p) return { title: 'Province not found', robots: { index: false } };
  const title = `${p.name} Province, Nepal: map, districts and numbers`;
  const description = `${p.name} Province of Nepal: a map, its ${p.districts.length} districts with people and density, its capital ${p.capital}, its hospitals, and the treks that pass through it.`;
  return { title, description, alternates: { canonical: `https://onnepal.com/province/${p.slug}` } };
}

export default async function ProvincePage({ params }: Props) {
  const { slug } = await params;
  const p = provinceBySlug(slug);
  if (!p) notFound();
  if (p.slug !== slug) redirect(`/province/${p.slug}`);

  const totals = provinceTotals(POPULATION.districts).find((t) => t.name === p.name);
  const nepal = nationalTotals(POPULATION.districts);
  const localLevels = p.districts.reduce((a, d) => a + d.localLevels.length, 0);
  const hospitals = p.districts.reduce((a, d) => a + hospitalsIn(d.name).length, 0);
  const treks = provinceTreks(p.name);
  const towns = p.districts.flatMap((d) => districtTowns(d.name));
  const rows = p.districts
    .map((d) => ({ d, people: districtPopulation(d.name) }))
    .sort((a, b) => (b.people?.total ?? 0) - (a.people?.total ?? 0));

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Province · प्रदेश</div>
        <h1 className="page-hero-title">{p.name} Province</h1>
        <p className="page-hero-sub">
          {p.districts.length} districts and {localLevels} local levels{totals ? `, with about ${roundPeople(totals.total)} people by the United Nations' projection for ${POPULATION_YEAR}` : ''}. Its capital is {p.capital}.
        </p>
        {(() => {
          const g = provinceGov(p.slug);
          return g?.cm ? <p className="text-sm mt-3">Chief Minister: <Link href={`/government/provinces#${p.slug}`} className="underline underline-offset-4">{g.cm.name}</Link>, as the province&rsquo;s Office of the Chief Minister lists it{g.members.length ? `, with ${g.members.length - 1} others in the cabinet` : ''}.</p> : null;
        })()}
      </div>

      <div className="page-shell pb-24 space-y-14">
        <section aria-label={`Map of ${p.name} Province`}>
          {/* Keyed: moving from one province's page to another's must start a new map, which reads its frame once. */}
          <DistrictMap key={p.slug} kind="provinces" slug={p.slug} bbox={p.bbox} />
          <p className="city-note">
            The province&rsquo;s edge (the heavy line), its districts and peaks.{' '}
            <Link href={districtMapHref(p, ['provinces', 'districts'])}>Open the full map here</Link> for satellite, terrain, measuring and route drawing.
          </p>
        </section>

        {totals && (
          <section className="city-section" aria-labelledby="province-people-h">
            <h2 id="province-people-h">People</h2>
            <dl className="city-facts">
              <div><dt>People</dt><dd>about {roundPeople(totals.total)}</dd></div>
              <div><dt>Share of Nepal</dt><dd>{share(totals.total, nepal.total)}</dd></div>
              <div><dt>Per km²</dt><dd>{formatDensity(density(totals))}</dd></div>
              <div><dt>Under 15</dt><dd>{share(totals.under15, totals.total)}</dd></div>
              <div><dt>65 and over</dt><dd>{share(totals.over65, totals.total)}</dd></div>
              <div><dt>Women per 100 men</dt><dd>{womenPer100Men(totals)}</dd></div>
              <div><dt>Area</dt><dd>{totals.areaKm2.toLocaleString('en-US')} km²</dd></div>
              <div><dt>Hospitals mapped</dt><dd><Link href={`/data/hospitals#${p.slug}`} className="underline underline-offset-4 decoration-[var(--ink-300)]">{hospitals}</Link></dd></div>
            </dl>
            <p className="city-note">
              {POPULATION_NOTE} Area is measured from the map&rsquo;s own shapes. Source: <a href={POPULATION.source} target="_blank" rel="noopener noreferrer">UNFPA, Common Operational Dataset on Population Statistics</a>,{' '}
              <a href={POPULATION_LICENCE_URL} target="_blank" rel="license noopener noreferrer">CC BY 3.0 IGO</a>. {POPULATION_CHANGES} Hospitals are those mapped and named as such in OpenStreetMap, not a register.{' '}
              <Link href="/data/population">All provinces and districts compared</Link>
            </p>
          </section>
        )}

        <section className="city-section" aria-labelledby="province-districts-h">
          <h2 id="province-districts-h">The {p.districts.length} districts</h2>
          <ul className="city-treks">
            {rows.map(({ d, people }) => (
              <li key={d.slug}>
                <Link href={`/district/${d.slug}`}>{d.name}</Link>
                <span>
                  {d.localLevels.length} local levels{people ? `, about ${roundPeople(people.total)} people, ${formatDensity(density(people))} per km²` : ''}
                </span>
              </li>
            ))}
          </ul>
          <p className="city-note">Most people first. <Link href="/districts">All 77 districts</Link></p>
        </section>

        {treks.length > 0 && (
          <section className="city-section" aria-labelledby="province-treks-h">
            <h2 id="province-treks-h">Treks in {p.name}</h2>
            <ul className="city-treks">
              {treks.map((t) => (
                <li key={t.slug}>
                  <Link href={`/treks/${t.slug}`}>{t.name}</Link>
                  <span>{t.lengthKm} km{t.highM != null ? `, up to ${t.highM.toLocaleString('en-US')} m` : ''}{t.provinces.length > 1 ? `, also in ${t.provinces.filter((x) => x !== p.name).join(', ')}` : ''}{t.traced ? ', traced by OnNepal' : ''}</span>
                </li>
              ))}
            </ul>
            <p className="city-note">Trekking routes whose mapped line passes through the province, longest first. Lengths are for the whole route. <Link href="/treks">All treks</Link></p>
          </section>
        )}

        <section className="city-section" aria-labelledby="province-more-h">
          <h2 id="province-more-h">More places</h2>
          {towns.length > 0 && (
            <p className="city-links"><span className="text-[var(--ink-500)]">Towns with a page:</span> {towns.map((t) => <Link key={t.slug} href={`/city/${t.slug}`}>{t.name}</Link>)}</p>
          )}
          <p className="city-links"><span className="text-[var(--ink-500)]">Other provinces:</span> {PROVINCE_LIST.filter((o) => o.slug !== p.slug).map((o) => <Link key={o.slug} href={`/province/${o.slug}`}>{o.name}</Link>)}</p>
        </section>
      </div>
    </main>
  );
}
