import type { Metadata } from 'next';
import Link from 'next/link';
import { diffFromNepal } from '@/lib/nepal-time';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getPublishedVoices, type VoiceListItem } from '@/lib/db/queries/voices';
import { getNumbers, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getQuakes, type QuakesSnapshot } from '@/lib/db/queries/open-data';
import { cityFromSlug } from '@/lib/helpers/city';
import { NEPAL_CITIES, diasporaCityBySlug, cityCoords, countryCurrency } from '@/lib/nepal-cities';
import { missionsForDiasporaCity } from '@/lib/embassies';
import { showsWorkerHelp } from '@/lib/mission-contacts';
import { MissionCard } from '@/components/missions/mission-card';
import { WorkerHelp } from '@/components/missions/worker-help';
import { CityBoard } from '@/components/city/city-board';
import { PhotoFigure } from '@/components/photo-figure';
import { MemberPhotoStrip, PageHeroPhoto } from '@/components/photos/place-photos';
import { cityPhoto } from '@/lib/photos';
import { photoUrl } from '@/lib/photos/credit';
import { fetchCityConditions, weatherLabel, quakesNear } from '@/lib/open-data';
import { aqiLabel } from '@/lib/nepal-data';
import { fetchNepalWeather, type ForecastDay } from '@/lib/open-data-extra';
import { cityFacts } from '@/lib/city-facts';
import { treksNearCity } from '@/lib/treks/near';
import { currencyPath } from '@/lib/forex-pages';
import { ROADS, pairPath, roadsFrom, townName } from '@/lib/distances';
import { NEAR_KM, awayLine, placesInWords, sightsNearTown } from '@/lib/sights/near';
import { kindLine, sightMapHref, wikipediaUrl } from '@/lib/sights/rules';
import { SUN_NOTE, sunMoonToday } from '@/lib/sun-moon';
import { districtSlug } from '@/lib/districts/rules';
import { kathmanduDayIso } from '@/lib/festivals';
import { CityMap } from '@/components/city/city-map';
import { Converter } from '@/components/city/converter';
import './../city.css';

// Local conditions come from Open-Meteo at render time; one rate-limited
// refresh per revalidation window, never per request.
// Hourly: the forecast and the rate do not need more, and each render asks Open-Meteo.
export const revalidate = 3600;

interface Props { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const city = cityFromSlug(slug);
  const inNepal = NEPAL_CITIES.some((c) => c.slug === slug);
  const abroad = inNepal ? null : diasporaCityBySlug(slug);
  const photo = cityPhoto(slug);
  // With a photo, the page's own card for sharing; without one, the site's default stands.
  // The page's own card for sharing replaces the site's, so it carries the title and description too.
  const social = (title: string, description: string) => (photo
    ? {
      openGraph: { title, description, url: `https://onnepal.com/city/${slug}`, siteName: 'OnNepal', type: 'website' as const, images: [{ url: photoUrl(photo.key, 1600), width: photo.w, height: photo.h, alt: photo.caption }] },
      twitter: { card: 'summary_large_image' as const, title, description, images: [photoUrl(photo.key, 1600)] },
    }
    : {});
  if (inNepal) {
    const f = cityFacts(slug);
    // Said only where the page has them, and as "places" only where there are several.
    const sights = sightsNearTown(slug);
    const count = sights.items.length + sights.rest.length;
    const named = placesInWords(sights.items.slice(0, 3).map((x) => x.sight.name));
    const title = count > 1 ? `${city}: places to see, weather, map and treks` : `${city}: weather, map and nearby treks`;
    const description = `${city}${f ? `, ${f.district} district, ${f.province} Province` : ', Nepal'}: ${count > 1 ? `places to see nearby (${named}${count > 3 ? ' and more' : ''}), ` : ''}today's weather and air quality, a five-day forecast, a map with clinics and trekking routes, and treks nearby.`;
    return {
      title,
      description,
      alternates: { canonical: `https://onnepal.com/city/${slug}` },
      ...social(title, description),
    };
  }
  if (abroad) {
    const title = `Nepalis in ${city}: rupee rate, converter, embassy and guides`;
    const description = `For Nepalis in ${city}, ${abroad.country}: today's rupee rate and a converter, the time difference with Nepal, the Nepali mission that serves you, festival dates and paperwork guides.`;
    return {
      title,
      description,
      alternates: { canonical: `https://onnepal.com/city/${slug}` },
      ...social(title, description),
    };
  }
  return { title: `${city}`, robots: { index: false } };
}

export default async function CityPage({ params }: Props) {
  const { slug } = await params;
  // Resolve slug → canonical city name; unknown slugs are a 404 (./not-found.tsx).
  const known = NEPAL_CITIES.find((c) => c.slug === slug);
  const abroad = known ? null : diasporaCityBySlug(slug);
  if (!known && !abroad) notFound();
  const city = (known ?? abroad)!.name;

  const db = getDb(getD1Database());
  const coords = cityCoords(slug);
  // Sunrise and sunset, for towns in Nepal (the times are given in Nepal's clock).
  const sky = known && coords ? sunMoonToday(kathmanduDayIso(new Date()), coords.lat, coords.lon) : null;
  const [voices, guides, wx, numbersSnap, quakesSnap] = await Promise.all([
    getPublishedVoices(db, { city, limit: 3 }).catch((e) => { console.error('[city] voices failed', e); return [] as VoiceListItem[]; }),
    abroad
      ? getPublishedVoices(db, { category: 'Guide', limit: 3 }).catch((e) => { console.error('[city] guides failed', e); return [] as VoiceListItem[]; })
      : Promise.resolve([] as VoiceListItem[]),
    // Nepal cities get the forecast as well (one request); cities abroad just the current conditions.
    coords
      ? known
        ? fetchNepalWeather([{ slug, name: city, lat: coords.lat, lon: coords.lon }]).then((r) => r[0] ?? null)
        : fetchCityConditions(coords.lat, coords.lon)
      : Promise.resolve(null),
    // Cached snapshots only — the cron keeps them fresh.
    abroad ? getNumbers(db).catch(() => null as NumbersSnapshot | null) : Promise.resolve(null),
    !abroad && coords ? getQuakes(db).catch(() => null as QuakesSnapshot | null) : Promise.resolve(null),
  ]);
  const missions = abroad ? missionsForDiasporaCity(abroad.slug) : [];
  const photo = cityPhoto(slug);
  const conditions = wx && wx.tempC != null ? { tempC: wx.tempC, weatherCode: wx.weatherCode ?? 0, aqi: wx.aqi } : null;
  const forecast: ForecastDay[] = wx && 'forecast' in wx ? wx.forecast.slice(0, 5) : [];
  const facts = known ? cityFacts(slug) : null;
  const nearbyTreks = known ? treksNearCity(slug) : [];
  // The nearest by road, and the hubs, so a hub's list does not leave out Kathmandu.
  const roadsAll = known ? roadsFrom(slug) : [];
  const roads = roadsAll.filter((r, i) => i < 5 || ROADS.hubs.includes(r.slug)).slice(0, 10);
  const roadless = known && Object.hasOwn(ROADS.noRoad, slug);
  const partOf = slug === 'thamel' ? 'kathmandu' : slug === 'patan' ? 'lalitpur' : null;
  const nearbySights = known ? sightsNearTown(slug) : { items: [], rest: [] };
  const sightCount = nearbySights.items.length + nearbySights.rest.length;

  // Diaspora: the corridor currency's NRB rate ("what your earnings are worth today").
  const currency = abroad ? countryCurrency(abroad.country) : null;
  const rate = currency && numbersSnap?.numbers.forex
    ? numbersSnap.numbers.forex.rates.find((r) => r.iso3 === currency) ?? null
    : null;
  // Time difference vs Nepal (stable under ISR, unlike a rendered clock).
  const vsNepal = abroad ? tzDiffLabel(abroad.tz) : null;

  // Nepal cities: recent quakes within 150 km (last 30 days).
  const now = Date.now();
  const nearbyQuakes = quakesSnap && coords
    ? quakesNear(quakesSnap.quakes, coords.lat, coords.lon, 150).filter((q) => now - q.timeMs < 30 * 86_400_000)
    : [];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow">
          <span className="dot" /> {abroad ? <>Nepali community · {abroad.flag} {abroad.country}</> : <>Nepal · {city}</>}
        </div>
        <h1 className="page-hero-title">
          {abroad ? <>Nepalis in <em>{city}.</em></> : <><em>{city}.</em></>}
        </h1>
        <p className="page-hero-sub">
          {abroad
            ? <>The thread back home from {city}: today&rsquo;s rupee rate, festival countdowns, your embassy, and the paperwork guides.</>
            : <>{facts ? `${facts.district} district, ${facts.province} Province${facts.elevationM != null ? `, ${facts.elevationM.toLocaleString('en-US')} m above sea level` : ''}. ` : ''}{sightCount > 1 ? 'Places to see, weather, air, a map and the treks nearby.' : 'Weather, air, a map and the treks nearby.'}</>}
        </p>
        {(conditions || rate || vsNepal || nearbyQuakes.length > 0) && (
          <div className="nn-strip mt-5" role="list" aria-label={`Live numbers for ${city}`}>
            {conditions && (
              <div className="nn-chip" title={`${city} now — Open-Meteo (CC BY 4.0)`}>
                <span className="nn-chip-label">{city} now</span>
                <span className="nn-chip-value">{conditions.tempC}°C · {weatherLabel(conditions.weatherCode)}</span>
              </div>
            )}
            {conditions?.aqi != null && (() => {
              const a = aqiLabel(conditions.aqi);
              return (
                <div className={`nn-chip nn-aqi-${a.tone}`} title={`${city} US AQI — Open-Meteo (CC BY 4.0)`}>
                  <span className="nn-chip-label">AQI</span>
                  <span className="nn-chip-value">{conditions.aqi} · {a.label}</span>
                </div>
              );
            })()}
            {rate && currency && (
              <Link href="/data/forex" className="nn-chip" title={`${rate.name} — NRB reference rate (sell), per ${rate.unit}`}>
                <span className="nn-chip-label">{currency}{rate.unit > 1 ? ` ${rate.unit}` : ' 1'}</span>
                <span className="nn-chip-value">रू {rate.sell.toFixed(2)}</span>
              </Link>
            )}
            {vsNepal && (
              <Link href={`/time/${abroad!.slug}`} className="nn-chip" title={`Both clocks, and good hours to call (${abroad!.tz})`}>
                <span className="nn-chip-label">Time</span>
                <span className="nn-chip-value">{vsNepal}</span>
              </Link>
            )}
            {nearbyQuakes.length > 0 && (
              <Link href="/data/earthquakes" className="nn-chip" title={nearbyQuakes[0].place}>
                <span className="nn-chip-label">Quake · M{nearbyQuakes[0].mag.toFixed(1)}</span>
                <span className="nn-chip-value">near {city}, {Math.max(1, Math.floor((now - nearbyQuakes[0].timeMs) / 86_400_000))}d ago</span>
              </Link>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-3 mt-6">
          <Link href="/data" className="btn btn-primary">Today&rsquo;s numbers →</Link>
          {abroad
            ? <Link href="/diaspora" className="btn btn-ghost">Diaspora hub</Link>
            : <Link href={`/voices?city=${encodeURIComponent(city)}`} className="btn btn-ghost">Voices from {city}</Link>}
        </div>
      </div>

      <div className="page-shell pb-24 space-y-14">
        <PageHeroPhoto place={`city:${slug}`}>{photo && <PhotoFigure photo={photo} priority />}</PageHeroPhoto>

        {known && coords && (
          <section className="city-section" aria-labelledby="city-map-h">
            <h2 id="city-map-h">{city} on the map</h2>
            <CityMap lat={coords.lat} lon={coords.lon} />
            <p className="city-note">
              Municipality boundaries, places to see, hospitals and clinics, trekking routes and peaks. Click one for details.{' '}
              {/* The map reads its view from the address: a plain link, so it opens here. */}
              <a href={`/map#map=12/${coords.lat.toFixed(4)}/${coords.lon.toFixed(4)}/0/0&o=provinces,locallevels,sights,health,treks,peaks`}>Open the full map here</a> for
              satellite, terrain, measuring and route drawing.
            </p>
          </section>
        )}

        {known && (facts || forecast.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-14">
            {facts && (
              <section className="city-section" aria-labelledby="city-facts-h">
                <h2 id="city-facts-h">Where it is</h2>
                <dl className="city-facts">
                  {facts.municipality && <div><dt>Municipality</dt><dd>{facts.municipality}</dd></div>}
                  <div><dt>District</dt><dd><Link href={`/district/${districtSlug(facts.district)}`} className="underline underline-offset-4 decoration-[var(--ink-300)]">{facts.district}</Link></dd></div>
                  <div><dt>Province</dt><dd>{facts.province}</dd></div>
                  {facts.elevationM != null && <div><dt>Elevation</dt><dd>{facts.elevationM.toLocaleString('en-US')} m</dd></div>}
                  {sky?.sunrise && sky.sunset && <div><dt>Sunrise and sunset today</dt><dd>{sky.sunrise} · {sky.sunset}</dd></div>}
                  {sky?.daylight && <div><dt>Daylight</dt><dd>{sky.daylight}</dd></div>}
                </dl>
                <p className="city-note">
                  Boundaries from Open Knowledge Nepal. Elevation is read from a terrain model at one point in the town, so a
                  hill town&rsquo;s bazaar, bus park and viewpoint can each differ from it by a hundred metres or more.
                  {sky ? ` Sunrise and sunset are worked out for a level horizon: ${SUN_NOTE.split('; ')[1]}` : ''}
                </p>
              </section>
            )}
            {forecast.length > 0 && (
              <section className="city-section" aria-labelledby="city-forecast-h">
                <h2 id="city-forecast-h">{forecast.length}-day forecast</h2>
                <table className="city-forecast">
                  <thead>
                    <tr><th scope="col">Day</th><th scope="col">Sky</th><th scope="col" className="num">High / low</th><th scope="col" className="num">Rain</th></tr>
                  </thead>
                  <tbody>
                    {forecast.map((d) => (
                      <tr key={d.day}>
                        <td>{new Date(`${d.day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}</td>
                        <td>{weatherLabel(d.code)}</td>
                        <td className="num">{d.maxC}° / {d.minC}°</td>
                        <td className="num">{d.rainPct == null ? '—' : `${d.rainPct}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="city-note">Open-Meteo forecast (CC BY 4.0). <Link href="/data/weather">Weather across Nepal</Link></p>
              </section>
            )}
          </div>
        )}

        {known && coords && nearbySights.items.length > 0 && (
          <section className="city-section" aria-labelledby="city-sights-h">
            <h2 id="city-sights-h">{sightCount > 1 ? `Places to see near ${city}` : `A place to see near ${city}`}</h2>
            <ul className="city-treks">
              {nearbySights.items.map(({ sight, exact }) => (
                <li key={sight.id}>
                  <span className="city-sight-name">
                    <a href={sightMapHref(sight)} title="Show on the map">{sight.name}</a>
                    {sight.ne && <>{' '}<span className="t-deva" lang="ne">{sight.ne}</span></>}
                  </span>
                  <span>
                    {kindLine(sight)}
                    {awayLine(sight, exact) ? `, ${awayLine(sight, exact)}` : ''}
                    {sight.rough ? ' (position approximate)' : ''}
                    {' · '}<a href={wikipediaUrl(sight.wiki)} aria-label={`${sight.name} on Wikipedia`}>Wikipedia</a>
                  </span>
                </li>
              ))}
            </ul>
            {nearbySights.rest.length > 0 && (
              <details className="city-more">
                <summary>{nearbySights.rest.length} more within {NEAR_KM} km</summary>
                <p>
                  {nearbySights.rest.map(({ sight }, i) => (
                    <span key={sight.id}>{i > 0 && ' · '}<a href={sightMapHref(sight)}>{sight.name}</a></span>
                  ))}
                </p>
              </details>
            )}
            <p className="city-note">
              Temples, monasteries, palaces, forts, museums, lakes, waterfalls, caves and other places within about {NEAR_KM} km of the centre of {city}, in a straight line: World Heritage sites that are close by first, then the nearest.
              Not a complete list: these are the ones with a position in Wikidata and an article in English Wikipedia. A name opens the map there.{' '}
              <a href={`/map#map=12/${coords.lat.toFixed(4)}/${coords.lon.toFixed(4)}/0/0&b=streets&o=sights`}>See them on the map</a> · <Link href="/sights">All places to see</Link>
            </p>
          </section>
        )}

        {known && roads.length > 0 && (
          <section className="city-section" aria-labelledby="city-roads-h">
            <h2 id="city-roads-h">By road from {city}</h2>
            <ul className="city-treks">
              {roads.map((r) => (
                <li key={r.slug}>
                  <Link href={pairPath(slug, r.slug) ?? '/distance'}>{townName(r.slug)}</Link>
                  <span>about {r.km.toLocaleString('en-US')} km</span>
                </li>
              ))}
            </ul>
            <p className="city-note">
              Measured along roads mapped in OpenStreetMap; each links to the road on a map. Not an official figure, and no driving time is given.{' '}
              <Link href={roadsAll.length > roads.length ? `/distance?from=${slug}#table` : '/distance'}>{roadsAll.length > roads.length && ROADS.hubs.includes(slug) ? `All ${roadsAll.length} distances from ${city}` : 'All road distances'}</Link>
            </p>
          </section>
        )}

        {(roadless || partOf) && (
          <p className="city-note">
            {roadless
              ? <>No road the routing engine can drive reaches {city}, so no road distance is given. <Link href={pairPath('kathmandu', slug) ?? '/distance'}>Why, and how far it is in a straight line</Link>.</>
              : <>Road distances for {city} are those of <Link href={`/city/${partOf}`}>{townName(partOf!)}</Link>, which it is part of.</>}
          </p>
        )}

        {known && nearbyTreks.length > 0 && (
          <section className="city-section" aria-labelledby="city-treks-h">
            <h2 id="city-treks-h">Treks near {city}</h2>
            <ul className="city-treks">
              {nearbyTreks.map(({ trek, km }) => (
                <li key={trek.slug}>
                  <Link href={`/treks/${trek.slug}`}>{trek.name}</Link>
                  <span>{trek.lengthKm} km{trek.highM != null ? `, up to ${trek.highM.toLocaleString('en-US')} m` : ''}, {km < 1 ? 'passes through or beside the town' : `about ${km} km away`}{trek.traced ? ', traced by OnNepal' : ''}</span>
                </li>
              ))}
            </ul>
            <p className="city-note">
              Trekking routes whose line comes within about 40 km of {city}: those mapped in OpenStreetMap, and a few traced by OnNepal along its paths (marked). Distances are in a straight line to the nearest mapped part of the route, which is not always where the trek starts.{' '}
              <Link href="/treks">All treks</Link>
            </p>
          </section>
        )}

        {abroad && (
          <section className="city-section" aria-labelledby="city-money-h">
            <h2 id="city-money-h">{rate && currency ? `${currency} and Nepali rupees` : 'Rates and dates'}</h2>
            {rate && currency && numbersSnap?.numbers.forex && (
              <Converter currency={currency} quote={{ buy: rate.buy, sell: rate.sell, unit: rate.unit }} rateDate={numbersSnap.numbers.forex.date} />
            )}
            <p className="city-links">
              {currency && currencyPath(currency) && <Link href={currencyPath(currency)!}>{currency} to Nepali rupees: round amounts and the rate day by day</Link>}
              <Link href="/data/forex">All rates and 30-day trends</Link>
              <a href="/festivals.ics">Add Nepal&rsquo;s festivals to your calendar</a>
              <Link href="/festivals">Festival dates</Link>
            </p>
          </section>
        )}

        {abroad && missions.length > 0 && (
          <section>
            <h2 className="t-eyebrow mb-2">Consular corner</h2>
            <p className="text-[var(--ink-500)] text-sm mb-6 max-w-xl">
              The mission that serves {city}, and the processes every Nepali abroad eventually
              faces. Details drift — always confirm with the mission before visiting.
            </p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div>
                <div className="t-eyebrow mb-3">Your mission{missions.length > 1 ? 's' : ''}</div>
                <ul className="space-y-3">
                  {missions.map((m) => <MissionCard key={m.id} mission={m} />)}
                </ul>
                <p className="t-meta mt-3">
                  <Link href="/embassies" className="underline underline-offset-4">All Nepali embassies & consulates →</Link>
                </p>
              </div>
              {guides.length > 0 && (
                <div>
                  <div className="t-eyebrow mb-3">Process guides</div>
                  <ul className="space-y-3">
                    {guides.map((g) => (
                      <li key={g.id}>
                        <Link
                          href={`/voices/${g.slug}`}
                          className="block p-4 rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors"
                        >
                          <span className="t-display block" style={{ fontSize: 18, lineHeight: 1.25 }}>{g.title}</span>
                          {g.excerpt && <span className="t-meta block mt-1.5 line-clamp-2">{g.excerpt}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="t-meta mt-3">
                    <Link href="/diaspora" className="underline underline-offset-4">All guides on the diaspora hub →</Link>
                  </p>
                </div>
              )}
            </div>
            {showsWorkerHelp(abroad.country) && (
              <div className="mt-8"><WorkerHelp /></div>
            )}
          </section>
        )}

        {abroad && <CityBoard slug={abroad.slug} city={city} />}

        <MemberPhotoStrip place={`city:${slug}`} placeName={city} headingClass="t-eyebrow" />

        {abroad && voices.length === 0 && (
          <section>
            <h2 className="t-eyebrow mb-2">Voices from {city}</h2>
            <p className="text-[var(--ink-500)] max-w-xl">
              Nobody has written about life in {city} yet. A story, a guide to the paperwork, what the first month was
              like: <Link href={`/voices/post/new?city=${encodeURIComponent(city)}`} className="text-[var(--accent)] underline underline-offset-4">write the first one</Link>.
              It is read before it is published.
            </p>
          </section>
        )}

        {voices.length > 0 && (
          <section>
            <h2 className="t-eyebrow mb-4">Voices from {city}</h2>
            <ul className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {voices.map((v) => (
                <li key={v.id}>
                  <Link href={`/voices/${v.slug}`} className="block">
                    {v.category && <span className="pill pill-saffron mb-3" style={{ display: 'inline-flex' }}>{v.category}</span>}
                    <h3 className="t-display mt-2" style={{ fontSize: 24, lineHeight: 1.2 }}>{v.title}</h3>
                    {v.excerpt && <p className="text-[var(--ink-700)] mt-2 line-clamp-3">{v.excerpt}</p>}
                    <div className="t-meta mt-3">
                      {v.authorName || v.authorUsername || 'Anonymous'}
                      {v.publishedAt ? ` · ${new Date(v.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="t-display" style={{ fontSize: 22 }}>Nepal&rsquo;s numbers, wherever you are.</h2>
            <p className="text-[var(--ink-500)] mt-1">
              Exchange rates, gold, vegetable prices, earthquakes, air quality — live, attributed, open.
            </p>
          </div>
          <Link href="/data" className="btn btn-primary">
            Open the data portal <ArrowRight className="h-4 w-4 ml-1 inline" />
          </Link>
        </section>
      </div>
    </main>
  );
}

/** "2h 45m behind Nepal" / "same time as Nepal" for a city abroad: the short form for a chip. */
function tzDiffLabel(tz: string): string {
  try {
    const diff = diffFromNepal(tz, new Date());
    if (diff === 0) return 'same time as Nepal';
    const abs = Math.abs(diff);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `${h ? `${h}h` : ''}${h && m ? ' ' : ''}${m ? `${m}m` : ''} ${diff > 0 ? 'ahead of' : 'behind'} Nepal`;
  } catch {
    return '';
  }
}
