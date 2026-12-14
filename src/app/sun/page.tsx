import type { Metadata } from 'next';
import Link from 'next/link';
import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';
import { SUN_NOTE, daylightWords, nepalClock, nepalDayMonth } from '@/lib/sun-moon';
import { SUN_YEARS, moonPhasesOf, sunExtremes, sunYear, sunYearAsked } from '@/lib/sun-year';
import { firstParam, kathmanduToday } from '@/lib/calendar/bs';
import '@/components/calendar/calendar.css';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Sunrise, Sunset and Full Moons in Nepal for the Year',
  description: 'Sunrise and sunset in Kathmandu, Pokhara and 60 other towns of Nepal through the year, the longest and shortest days, and every new and full moon (औंसी, पूर्णिमा) in Nepal time.',
  alternates: { canonical: 'https://onnepal.com/sun' },
};

export const dynamic = 'force-dynamic';

const TOWNS = NEPAL_CITIES.flatMap((c) => { const at = cityCoords(c.slug); return at ? [{ ...c, ...at }] : []; });
const dateWords = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export default async function SunPage({ searchParams }: { searchParams: Promise<{ town?: string | string[]; year?: string | string[] }> }) {
  const raw = await searchParams;
  const town = TOWNS.find((t) => t.slug === firstParam(raw.town)) ?? TOWNS.find((t) => t.slug === 'kathmandu')!;
  const year = sunYearAsked(firstParam(raw.year), Number(kathmanduToday(new Date()).slice(0, 4)));
  const rows = sunYear(year, town.lat, town.lon);
  const e = sunExtremes(year, town.lat, town.lon);
  const moons = moonPhasesOf(year);
  const years = Array.from({ length: SUN_YEARS.last - SUN_YEARS.first + 1 }, (_, i) => SUN_YEARS.first + i);

  return (
    <main>
      <ToolsFrame path="/sun">
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Sun and moon · {year}</div>
        <h1 className="page-hero-title">{town.name}, <em>sunrise to sunset.</em></h1>
        <p className="page-hero-sub">Sunrise and sunset through {year}, the longest and shortest days, and every new and full moon, in Nepal time.</p>
      </div>

      <div className="page-shell pb-24 space-y-10 max-w-4xl">
        <form className="cal-form" method="get" action="/sun">
          <label className="cal-field">
            Town
            <select name="town" defaultValue={town.slug}>
              {[...TOWNS].sort((a, b) => a.name.localeCompare(b.name)).map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
            </select>
          </label>
          <label className="cal-field">
            Year
            <select name="year" defaultValue={year}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
          </label>
          <button type="submit" className="btn btn-primary">Show</button>
        </form>

        {e.longest && e.shortest && e.earliest && e.latest && (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Longest day', daylightWords(e.longest.daylightMinutes!), dateWords(e.longest.date)],
              ['Shortest day', daylightWords(e.shortest.daylightMinutes!), dateWords(e.shortest.date)],
              ['Earliest sunrise', nepalClock(e.earliest.sunrise!), dateWords(e.earliest.date)],
              ['Latest sunset', nepalClock(e.latest.sunset!), dateWords(e.latest.date)],
            ].map(([label, value, note]) => (
              <div key={label} className="rounded-[var(--r-md)] border border-[var(--ink-200)] px-4 py-3">
                <dt className="t-meta">{label}</dt>
                <dd className="mt-1"><span className="t-display block" style={{ fontSize: 22 }}>{value}</span><span className="text-sm text-[var(--ink-700)]">{note}</span></dd>
              </div>
            ))}
          </dl>
        )}

        <div className="grid gap-10 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby="sun-rows">
            <h2 id="sun-rows" className="t-eyebrow mb-3">Sunrise and sunset in {town.name}</h2>
            <table className="w-full text-sm">
              <caption className="sr-only">Sunrise, sunset and daylight in {town.name} on the 1st and 15th of each month of {year}, Nepal time</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)]">
                  <th scope="col" className="t-meta font-normal py-2">Day</th>
                  <th scope="col" className="t-meta font-normal py-2 text-right">Sunrise</th>
                  <th scope="col" className="t-meta font-normal py-2 text-right">Sunset</th>
                  <th scope="col" className="t-meta font-normal py-2 text-right">Daylight</th>
                </tr>
              </thead>
              <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
                {rows.map((r) => (
                  <tr key={r.date} className="border-b border-[var(--ink-100)]">
                    <th scope="row" className="py-1.5 text-left font-normal text-[var(--ink-700)]">{dateWords(r.date)}</th>
                    <td className="py-1.5 text-right">{r.sunrise ? nepalClock(r.sunrise) : '–'}</td>
                    <td className="py-1.5 text-right">{r.sunset ? nepalClock(r.sunset) : '–'}</td>
                    <td className="py-1.5 text-right text-[var(--ink-700)]">{r.daylightMinutes != null ? daylightWords(r.daylightMinutes) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section aria-labelledby="sun-moons">
            <h2 id="sun-moons" className="t-eyebrow mb-3">New and full moons in {year}</h2>
            <table className="w-full text-sm">
              <caption className="sr-only">Every new and full moon in {year}, Nepal time</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)]">
                  <th scope="col" className="t-meta font-normal py-2">Day</th>
                  <th scope="col" className="t-meta font-normal py-2">Moon</th>
                  <th scope="col" className="t-meta font-normal py-2 text-right">At</th>
                </tr>
              </thead>
              <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
                {moons.map((m) => (
                  <tr key={m.at} className="border-b border-[var(--ink-100)]">
                    <th scope="row" className="py-1.5 text-left font-normal text-[var(--ink-700)]">{nepalDayMonth(m.at)}</th>
                    <td className="py-1.5">{m.phase === 'full' ? 'Full' : 'New'} <span className="t-deva text-[var(--ink-500)]" lang="ne">{m.phase === 'full' ? 'पूर्णिमा' : 'औंसी'}</span></td>
                    <td className="py-1.5 text-right text-[var(--ink-700)]">{nepalClock(m.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <p className="t-meta max-w-3xl">
          Worked out on OnNepal from published formulas (NOAA&rsquo;s for the sun, Meeus&rsquo;s for the moon), tested against published times to within three minutes for the sun and twenty for a new or full moon; nothing is fetched. {SUN_NOTE} A new or full moon is the instant shown; the lunar day (tithi) the Nepali calendar names can differ, so for a festival&rsquo;s day see <Link href="/festivals" className="underline underline-offset-4">the festival calendar</Link>.
        </p>
      </div>
    </ToolsFrame>
    </main>
  );
}
