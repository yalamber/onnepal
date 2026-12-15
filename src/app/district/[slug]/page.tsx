import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ALSO_WRITTEN, DISTRICTS, DISTRICTS_BUILT, canonicalDistrictSlug, districtBySlug, districtMapHref, districtTowns, districtTreks, localLevelSummary, LOCAL_LEVEL_TYPES } from '@/lib/districts';
import { AREA_NOTE, POPULATION, POPULATION_CHANGES, POPULATION_LICENCE_URL, POPULATION_NOTE, POPULATION_YEAR, density, districtPopulation, formatDensity, roundPeople, share, womenPer100Men } from '@/lib/population';
import { constituenciesIn, horCandidateHref, localLevelsIn, paConstituenciesIn } from '@/lib/elections';
import { districtSchools } from '@/lib/schools';
import { EMERGENCY, HOSPITALS_NOTE, hospitalLabel, hospitalMapHref, hospitalsIn } from '@/lib/hospitals';
import { DistrictMap } from '@/components/district/district-map';
import '@/components/map/map.css';
import '../../city/city.css';

interface Props { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const d = districtBySlug(canonicalDistrictSlug(slug, SLUGS) ?? '');
  if (!d) return { title: 'District not found', robots: { index: false } };
  const other = ALSO_WRITTEN[d.slug];
  const title = `${d.name}${other ? ` (${other[0]})` : ''} District, ${d.province} Province: map, local levels and numbers`;
  const description = `${d.name} district${other ? `, also written ${other.join(' or ')},` : ''} in ${d.province} Province, Nepal: a map, its ${d.localLevels.length} local levels (${localLevelSummary(d.localLevels)}), people and density, and the health facilities and other places mapped in it${districtTreks(d.name).length > 0 ? ', with the treks that pass through' : ''}.`;
  return { title, description, alternates: { canonical: `https://onnepal.com/district/${d.slug}` } };
}

const SLUGS = DISTRICTS.map((d) => d.slug);

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export default async function DistrictPage({ params }: Props) {
  const { slug } = await params;
  // /district/Kaski and /district/chitwan lead to the page; anything else is not a district.
  const canonical = canonicalDistrictSlug(slug, SLUGS);
  if (!canonical) notFound();
  if (canonical !== slug) redirect(`/district/${canonical}`);
  const d = districtBySlug(canonical);
  if (!d) notFound();
  const other = ALSO_WRITTEN[d.slug];
  const people = districtPopulation(d.name);
  const treks = districtTreks(d.name);
  const towns = districtTowns(d.name);
  const hospitals = hospitalsIn(d.name);
  const seats = constituenciesIn(d.name);
  const palikas = localLevelsIn(d.name);
  const paSeats = paConstituenciesIn(d.name);
  const schools = districtSchools(d.name);
  const neighbours = DISTRICTS.filter((o) => o.province === d.province && o.slug !== d.slug);
  const builtOn = new Date(`${DISTRICTS_BUILT}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const m = d.mapped;
  // Only what has been mapped is listed: "0 pharmacies" would read as "there are none", which the map cannot know.
  const some = (...parts: Array<[number, string, string]>) => parts.filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many)).join(', ');
  const mapped = ([
    // One figure: OpenStreetMap's "hospital" tag is used for many health posts, so the split would mislead.
    [m.hospitals + m.clinics > 0 ? `${plural(m.hospitals + m.clinics, 'health facility', 'health facilities')} (hospitals, health posts and clinics)` : '', ['districts', 'health']],
    [some([m.pharmacies, 'pharmacy', 'pharmacies']), ['districts', 'pharmacy']],
    [some([m.banks, 'bank branch', 'bank branches'], [m.atms, 'cash machine', 'cash machines']), ['districts', 'money']],
    [some([m.fuel, 'petrol pump', 'petrol pumps']), ['districts', 'fuel']],
    [some([m.police, 'police office or post', 'police offices and posts']), ['districts', 'police']],
  ] as Array<[string, string[]]>).filter(([text]) => text);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> District · <Link href={`/province/${d.province.toLowerCase()}`} className="underline underline-offset-4">{d.province} Province</Link></div>
        <h1 className="page-hero-title">{d.name} district</h1>
        <p className="page-hero-sub">
          {other ? `Also written ${other.join(' or ')}. ` : ''}{localLevelSummary(d.localLevels).replace(/^./, (c) => c.toUpperCase())}
          {people ? `, and about ${roundPeople(people.total)} people by the United Nations' projection for ${POPULATION_YEAR}.` : '.'}
        </p>
      </div>

      <div className="page-shell pb-24 space-y-14">
        <section aria-label={`Map of ${d.name} district`}>
          {/* Keyed: moving from one district's page to another's must start a new map, which reads its frame once. */}
          <DistrictMap key={d.slug} slug={d.slug} bbox={d.bbox} />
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
                {POPULATION_NOTE} {AREA_NOTE} Source: <a href={POPULATION.source} target="_blank" rel="noopener noreferrer">UNFPA, Common Operational Dataset on Population Statistics</a>,{' '}
                <a href={POPULATION_LICENCE_URL} target="_blank" rel="license noopener noreferrer">CC BY 3.0 IGO</a>. {POPULATION_CHANGES}{' '}
                <Link href="/data/population">All 77 districts compared</Link>
              </p>
            </section>
          )}

          {(seats.length > 0 || paSeats.length > 0 || palikas.length > 0) && (
            <section className="city-section" aria-labelledby="district-elections-h">
              <h2 id="district-elections-h">Elected</h2>
              {seats.length > 0 && (
                <>
                  <p className="city-note" style={{ marginTop: 0 }}>House of Representatives, 5 March 2026:</p>
                  <ul className="city-treks">
                    {seats.map((c) => (
                      <li key={c.slug}>
                        <Link href={`/elections/house-2026/${c.slug}`}>{c.nameEn}</Link>
                        {c.winner && <>: <Link href={horCandidateHref(c.winner.id, c.winner.latin)}>{c.winner.latin}</Link>, {c.winner.partyEn}</>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {paSeats.length > 0 && (
                <p className="city-note">
                  Provincial assembly, 20 November 2022, elected directly:{' '}
                  {paSeats.map((c, i) => <span key={c.slug}>{i > 0 ? '; ' : ''}<Link href={`/elections/provincial-2022/${c.slug}`}>{c.nameEn}</Link>{c.winner && <>: {c.winner.latin}, {c.winner.partyEn}</>}</span>)}.
                </p>
              )}
              {palikas.length > 0 && (
                <p className="city-note">
                  Mayors and chairs of its {palikas.length} local levels, elected in May 2022:{' '}
                  {palikas.map((l, i) => <span key={l.slug}>{i > 0 ? ', ' : ''}<Link href={`/elections/local-2022/${l.slug}`}>{l.name}</Link></span>)}.
                  Source: Election Commission of Nepal.
                </p>
              )}
            </section>
          )}

          {schools && (
            <section className="city-section" aria-labelledby="district-schools-h">
              <h2 id="district-schools-h">Schools</h2>
              <dl className="city-facts">
                <div><dt>Schools</dt><dd>{schools.schools.toLocaleString('en-US')}</dd></div>
                <div><dt>Community</dt><dd>{schools.community.toLocaleString('en-US')}</dd></div>
                <div><dt>Private</dt><dd>{schools.institutional.toLocaleString('en-US')}</dd></div>
                <div><dt>Teaching grade 9 or above</dt><dd>{schools.secondary.toLocaleString('en-US')}</dd></div>
              </dl>
              <p className="city-note">
                School year {schools.year} ({schools.yearAd}), the latest the education ministry&rsquo;s Flash report gives by district. Source: Center for Education and Human Resource Development, Flash I report.{' '}
                <Link href="/data/schools">Schools in every district and province</Link>
              </p>
            </section>
          )}

          <section className="city-section" aria-labelledby="district-mapped-h">
            <h2 id="district-mapped-h">On the map in {d.name}</h2>
            <ul className="city-treks">
              {mapped.map(([text, layers]) => (
                <li key={text}>
                  <span style={{ fontSize: 15, color: 'var(--ink-900)' }}>{text}</span>
                  <Link href={districtMapHref(d, layers)} style={{ fontWeight: 400, fontSize: 13 }} aria-label={`Show the ${text.replace(/^[\d,]+ /, '')} on the map`}>Show on the map</Link>
                </li>
              ))}
            </ul>
            <p className="city-note">
              {mapped.length === 0 ? 'OpenStreetMap has little mapped here yet. ' : ''}Counted from OpenStreetMap as it stood on {builtOn}: rough figures, not a register. Its tags are not checked, some places are mapped twice and others not at all, and what is not listed has not been mapped, which does not mean there is none. © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (ODbL).
            </p>
          </section>
        </div>

        {hospitals.length > 0 && (
          <section className="city-section" aria-labelledby="district-hospitals-h">
            <h2 id="district-hospitals-h">Hospitals mapped in {d.name}</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-1.5 text-[15px] leading-6">
              {hospitals.map((h) => (
                <li key={`${h.name}-${h.lat}-${h.lon}`}>
                  <Link href={hospitalMapHref(h)} className="text-[var(--ink-900)] underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{hospitalLabel(h)}</Link>
                </li>
              ))}
            </ul>
            <p className="city-note">
              {HOSPITALS_NOTE} In an emergency: {EMERGENCY.map(([what, number]) => `${what.toLowerCase()} ${number}`).join(', ')}. <Link href="/data/hospitals">Hospitals in every district</Link>
            </p>
          </section>
        )}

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
            <h2 id="district-more-h">More places</h2>
            {towns.length > 0 && (
              <p className="city-links"><span className="text-[var(--ink-500)]">Towns in {d.name}:</span> {towns.map((t) => <Link key={t.slug} href={`/city/${t.slug}`}>{t.name}</Link>)}</p>
            )}
            <p className="city-links"><span className="text-[var(--ink-500)]">Also in <Link href={`/province/${d.province.toLowerCase()}`}>{d.province} Province</Link>:</span> {neighbours.map((o) => <Link key={o.slug} href={`/district/${o.slug}`}>{o.name}</Link>)}</p>
            <p className="city-links"><Link href={`/districts/compare?a=${d.slug}`}>Compare {d.name} with another district</Link> <Link href="/districts">All 77 districts</Link></p>
          </section>
        )}
      </div>
    </main>
  );
}
