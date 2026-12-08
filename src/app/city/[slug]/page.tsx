import type { Metadata } from 'next';
import Link from 'next/link';
import { MapPin, ExternalLink, ArrowRight } from 'lucide-react';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getPublishedVoices, type VoiceListItem } from '@/lib/db/queries/voices';
import { cityFromSlug } from '@/lib/helpers/city';
import { NEPAL_CITIES, diasporaCityBySlug } from '@/lib/nepal-cities';
import { missionsForDiasporaCity, MOFA_URL } from '@/lib/embassies';

interface Props { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const city = cityFromSlug(slug);
  return {
    title: `${city} — OnNepal`,
    description: `${city} on OnNepal: local voices and guides, Nepal's live numbers, and community links.`,
  };
}

export default async function CityPage({ params }: Props) {
  const { slug } = await params;
  // Resolve slug → canonical city name. Unknown slugs render an inline
  // "city not tracked" page (200, not notFound() — vinext turns the thrown
  // NEXT_NOT_FOUND digest into a worker 500).
  const known = NEPAL_CITIES.find((c) => c.slug === slug);
  const abroad = known ? null : diasporaCityBySlug(slug);
  if (!known && !abroad) return <UnknownCity slug={slug} />;
  const city = (known ?? abroad)!.name;

  const db = getDb(getD1Database());
  const [voices, guides] = await Promise.all([
    getPublishedVoices(db, { city, limit: 3 }).catch((e) => { console.error('[city] voices failed', e); return [] as VoiceListItem[]; }),
    abroad
      ? getPublishedVoices(db, { category: 'Guide', limit: 3 }).catch((e) => { console.error('[city] guides failed', e); return [] as VoiceListItem[]; })
      : Promise.resolve([] as VoiceListItem[]),
  ]);
  const missions = abroad ? missionsForDiasporaCity(abroad.slug) : [];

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
            : <>Local voices from {city}, and Nepal&rsquo;s live numbers — rates, prices, air, festivals — one tab away.</>}
        </p>
        <div className="flex flex-wrap gap-3 mt-6">
          <Link href="/data" className="btn btn-primary">Today&rsquo;s numbers →</Link>
          {abroad
            ? <Link href="/diaspora" className="btn btn-ghost">Diaspora hub</Link>
            : <Link href={`/voices?city=${encodeURIComponent(city)}`} className="btn btn-ghost">Voices from {city}</Link>}
        </div>
      </div>

      <div className="page-shell pb-24 space-y-14">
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
                  {missions.map((m) => (
                    <li key={m.id}>
                      <a
                        href={m.website ?? MOFA_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-3 p-4 rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors group"
                      >
                        <span>
                          <span className="t-meta block">{m.flag} {m.country}{m.type === 'consulate-general' ? ' · Consulate General' : ''}</span>
                          <span className="t-display block mt-1" style={{ fontSize: 18, lineHeight: 1.25 }}>{m.name}</span>
                          {m.note && <span className="t-meta block mt-1.5">{m.note}</span>}
                        </span>
                        <ExternalLink className="h-4 w-4 text-[var(--ink-300)] group-hover:text-[var(--accent)] shrink-0 mt-1 transition-colors" />
                      </a>
                    </li>
                  ))}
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

/**
 * Rendered for /city/<slug> with an unrecognised slug. Returns 200 (not 404)
 * deliberately — friendlier, and avoids the vinext notFound() bug.
 */
function UnknownCity({ slug }: { slug: string }) {
  const guess = cityFromSlug(slug);
  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <div className="text-center max-w-lg">
        <div className="t-eyebrow justify-center mb-4">
          <MapPin className="h-3.5 w-3.5" />
          <span>Not in our list yet</span>
        </div>
        <h1 className="t-display" style={{ fontSize: 44, lineHeight: 1.05 }}>
          We don&rsquo;t track <em>{guess || 'that city'}</em> yet.
        </h1>
        <p className="text-[var(--ink-500)] mt-4">
          OnNepal covers 80+ cities in Nepal and 20+ Nepali community hubs abroad.
          Pick one from the full list.
        </p>
        <div className="flex gap-3 justify-center mt-8">
          <Link href="/cities" className="btn btn-primary">See all cities</Link>
          <Link href="/data" className="btn btn-ghost">Today&rsquo;s numbers</Link>
        </div>
      </div>
    </main>
  );
}
