import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DISTRICTS, districtBySlug, districtMapHref, districtTowns, districtTreks, localLevelSummary, LOCAL_LEVEL_TYPES } from '@/lib/districts';
import { AREA_NOTE, POPULATION_NOTE, POPULATION_YEAR, density, districtPopulation, formatDensity, roundPeople, share, womenPer100Men } from '@/lib/population';
import { DistrictMap } from '@/components/district/district-map';
import '@/components/map/map.css';
import '../../city/city.css';

interface Props { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const d = districtBySlug(slug);
  if (!d) return { title: 'District not found', robots: { index: false } };
  const title = `${d.name} District, ${d.province} Province: map, local levels and numbers`;
  const description = `${d.name} district in ${d.province} Province, Nepal: a map, its ${d.localLevels.length} local levels (${localLevelSummary(d.localLevels)}), people and density, hospitals and other places mapped in it, and its treks.`;
  return { title, description, alternates: { canonical: `https://onnepal.com/district/${slug}` } };
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export default async function DistrictPage({ params }: Props) {
  const { slug } = await params;
  const d = districtBySlug(slug);
  if (!d) notFound();
  const people = districtPopulation(d.name);
  const treks = districtTreks(d.name);
  const towns = districtTowns(d.name);
  const neighbours = DISTRICTS.filter((o) => o.province === d.province && o.slug !== d.slug);
  const m = d.mapped;
  // Only what has been mapped is listed: "0 pharmacies" would read as "there are none", which the map cannot know.
  const some = (...parts: Array<[number, string, string]>) => parts.filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many)).join(', ');
  const mapped = ([
    [some([m.hospitals, 'hospital', 'hospitals'], [m.clinics, 'clinic or health post', 'clinics and health posts']), ['districts', 'health']],
    [some([m.pharmacies, 'pharmacy', 'pharmacies']), ['districts', 'pharmacy']],
    [some([m.banks, 'bank branch', 'bank branches'], [m.atms, 'cash machine', 'cash machines']), ['districts', 'money']],
    [some([m.fuel, 'petrol pump', 'petrol pumps']), ['districts', 'fuel']],
    [some([m.police, 'police office or post', 'police offices and posts']), ['districts', 'police']],
  ] as Array<[string, string[]]>).filter(([text]) => text);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> District · {d.province} Province</div>
        <h1 className="page-hero-title">{d.name} <em>district.</em></h1>
        <p className="page-hero-sub">
          {localLevelSummary(d.localLevels).replace(/^./, (c) => c.toUpperCase())}
          {people ? `, and about ${roundPeople(people.total)} people by the United Nations' projection for ${POPULATION_YEAR}.` : '.'}
        </p>
      </div>

      <div className="page-shell pb-24 space-y-14">
        <section aria-label={`Map of ${d.name} district`}>
          <DistrictMap slug={d.slug} bbox={d.bbox} />
          <p className="city-note">
            The district&rsquo;s edge (the heavy line), its local levels, health facilities and peaks. Click one for details.{' '}
            <Link href={districtMapHref(d, ['districts', 'locallevels'])}>Open the full map here</Link> for satellite, terrain, measuring and route drawing.
          </p>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-14">
          {people && (
            <section className="city-section" aria-labelledby="district-people-h">
              <h2 id="district-people-h">People</h2>
              <dl className="city-facts">
                <div><dt>People</dt><dd>about {roundPeople(people.total)}</dd></div>
                <div><dt>Per km²</dt><dd>{formatDensity(density(people))}</dd></div>
                <div><dt>Under 15</dt><dd>{share(people.under15, people.total)}</dd></div>
                <div><dt>65 and over</dt><dd>{share(people.over65, people.total)}</dd></div>
                <div><dt>Women per 100 men</dt><dd>{womenPer100Men(people)}</dd></div>
                <div><dt>Area</dt><dd>{people.areaKm2.toLocaleString('en-US')} km²</dd></div>
              </dl>
              <p className="city-note">
                {POPULATION_NOTE} {AREA_NOTE.split(', so ')[0]}. <Link href="/data/population">All 77 districts compared</Link>
              </p>
            </section>
          )}

          <section className="city-section" aria-labelledby="district-mapped-h">
            <h2 id="district-mapped-h">On the map in {d.name}</h2>
            <ul className="city-treks">
              {mapped.map(([text, layers]) => (
                <li key={text}>
                  <span style={{ fontSize: 15, color: 'var(--ink-900)' }}>{text}</span>
                  <Link href={districtMapHref(d, layers)} style={{ fontWeight: 400, fontSize: 13 }}>Show on the map</Link>
                </li>
              ))}
            </ul>
            <p className="city-note">
              {mapped.length === 0 ? 'OpenStreetMap has little mapped here yet. ' : ''}Counted from OpenStreetMap, which is not a complete register: these are the ones mapped so far, and there are more on the ground. What is not listed has not been mapped; that does not mean there is none.
            </p>
          </section>
        </div>

        <section className="city-section" aria-labelledby="district-levels-h">
          <h2 id="district-levels-h">The {d.localLevels.length} local levels</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-10 gap-y-8">
            {LOCAL_LEVEL_TYPES.map((type) => {
              const ofType = d.localLevels.filter((l) => l.type === type);
              if (ofType.length === 0) return null;
              return (
                <div key={type}>
                  <h3 className="t-meta mb-2">{ofType.length === 1 ? type : type.replace(/City$/, 'Cities').replace(/Municipality$/, 'Municipalities')}</h3>
                  <ul className="text-[15px] leading-7 text-[var(--ink-900)]">
                    {ofType.map((l) => <li key={l.name}>{l.name}</li>)}
                  </ul>
                </div>
              );
            })}
          </div>
          <p className="city-note">Names and boundaries from Open Knowledge Nepal (MIT), after the Survey Department. Spellings in English vary from one source to another.</p>
        </section>

        {treks.length > 0 && (
          <section className="city-section" aria-labelledby="district-treks-h">
            <h2 id="district-treks-h">Treks through {d.name}</h2>
            <ul className="city-treks">
              {treks.map((t) => (
                <li key={t.slug}>
                  <Link href={`/treks/${t.slug}`}>{t.name}</Link>
                  <span>{t.lengthKm} km{t.highM != null ? `, up to ${t.highM.toLocaleString('en-US')} m` : ''}{t.districts.length > 1 ? `, also in ${t.districts.filter((x) => x !== d.name).join(', ')}` : ''}{t.traced ? ', traced by OnNepal' : ''}</span>
                </li>
              ))}
            </ul>
            <p className="city-note">Trekking routes whose mapped line passes through the district. Lengths are for the whole route. <Link href="/treks">All treks</Link></p>
          </section>
        )}

        {(towns.length > 0 || neighbours.length > 0) && (
          <section className="city-section" aria-labelledby="district-more-h">
            <h2 id="district-more-h">Nearby</h2>
            {towns.length > 0 && (
              <p className="city-links"><span className="text-[var(--ink-500)]">Towns in {d.name}:</span> {towns.map((t) => <Link key={t.slug} href={`/city/${t.slug}`}>{t.name}</Link>)}</p>
            )}
            <p className="city-links"><span className="text-[var(--ink-500)]">Also in {d.province}:</span> {neighbours.map((o) => <Link key={o.slug} href={`/district/${o.slug}`}>{o.name}</Link>)}</p>
            <p className="city-links"><Link href="/districts">All 77 districts</Link></p>
          </section>
        )}
      </div>
    </main>
  );
}
