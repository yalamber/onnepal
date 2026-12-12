import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getRiversForPage, type RiversSnapshot } from '@/lib/db/queries/open-data';
import { COPERNICUS_NOTICE, OFFICIAL_FLOODS, RIVERS_NOTE, dayAndMonth, formatFlow, riverToday, trendWords } from '@/lib/rivers';
import { RIVER_BASINS } from '@/lib/rivers/points';
import { RIVER_NORMALS, riverRows, type RiverRow } from '@/lib/rivers/rows';
import { RiverSpark } from '@/components/data/river-spark';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/rivers' },
  title: 'River Flow in Nepal: 20 Rivers Today and the Week Ahead',
  description: 'Modelled flow on the Koshi, Narayani, Karnali, Bagmati and 16 more of Nepal\'s rivers, against what is usual for the time of year, with a seven-day forecast. From the Copernicus flood model through Open-Meteo; not gauge readings or flood warnings.',
};

export const revalidate = 1800;

const FLAG = { rise: 'A rise in the forecast', watch: 'Possible high flow', high: 'High flow forecast', 'very-high': 'Very high flow forecast' } as const;

function RiverCard({ row }: { row: RiverRow }) {
  const { point, flow, summary, normal } = row;
  const usual = summary.usual?.usual ?? null;
  const level = summary.outlook?.level;
  const flagged = level && level !== 'quiet';
  return (
    <li className="flex flex-col rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="t-display" style={{ fontSize: 20 }}>{point.river}</h3>
        <span className="t-deva text-sm text-[var(--ink-500)]" lang="ne">{point.riverNe}</span>
      </div>
      <p className="text-xs text-[var(--ink-500)]">near {point.place}</p>
      <p className="mt-3" style={{ fontVariantNumeric: 'tabular-nums' }}>
        <span className="t-display" style={{ fontSize: 28 }}>{formatFlow(summary.flow)}</span>{' '}
        <span className="text-sm text-[var(--ink-500)]">m³/s</span>
      </p>
      <p className="text-sm text-[var(--ink-700)]">
        {[summary.usual?.text, summary.trend ? trendWords(summary.trend) : null].filter(Boolean).join(', ') || 'modelled flow'}
      </p>
      <div className="mt-3"><RiverSpark days={flow.days} forecast={flow.forecast} usual={usual} /></div>
      {flagged && summary.outlook && (
        <p className="mt-3 rounded-[var(--r-sm)] border border-[var(--ink-900)] px-3 py-2 text-sm text-[var(--ink-900)]">
          <strong className="font-semibold">{FLAG[level as keyof typeof FLAG]}.</strong> {summary.outlook.text}
        </p>
      )}
      {usual != null && (
        <p className="t-meta mt-auto pt-3">
          Usual now: {formatFlow(usual)} · typical yearly peak: {formatFlow(normal!.yearlyPeak)}
        </p>
      )}
    </li>
  );
}

export default async function RiversPage() {
  const now = new Date();
  const today = riverToday(now);
  const db = getDb(getD1Database());
  const snap = await getRiversForPage(db, now).catch((e) => {
    console.error('[data/rivers] failed', e);
    return null as RiversSnapshot | null;
  });
  const rows = riverRows(snap?.flows, today);
  const flagged = rows.filter((r) => r.summary.outlook && r.summary.outlook.level !== 'quiet');
  const high = flagged.filter((r) => r.summary.outlook!.level !== 'rise');
  const judged = rows.filter((r) => r.summary.outlook).length;
  const asOf = rows[0]?.summary.date;

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · River flow</div>
        <h1 className="page-hero-title">How the rivers <em>are running.</em></h1>
        <p className="page-hero-sub">
          Modelled flow on 20 of Nepal&rsquo;s rivers{asOf ? ` for ${dayAndMonth(asOf)}` : ''}, against what is usual for the time of year, and the week ahead.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <p className="max-w-3xl rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper-2)] px-4 py-3 text-sm text-[var(--ink-700)]">
          {RIVERS_NOTE} A model can be well out on any one river, and it knows nothing of a landslide dam or a glacial lake. For warnings, and for water levels measured at the gauges, go to the{' '}
          <a href={OFFICIAL_FLOODS.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{OFFICIAL_FLOODS.name}</a>.
        </p>

        {rows.length === 0 ? (
          <p className="text-[var(--ink-500)]">The river flows couldn&rsquo;t be loaded right now. Try again in a few minutes.</p>
        ) : (
          <>
            <section aria-labelledby="rivers-ahead">
              <h2 id="rivers-ahead" className="t-display mb-3" style={{ fontSize: 24 }}>The week ahead</h2>
              {flagged.length === 0 ? (
                <p className="text-[var(--ink-700)] max-w-3xl">
                  {judged > 0
                    ? `On none of the ${judged} rivers does the model's forecast for the next week reach the stretch's typical yearly peak, or twice its usual for the time of year. That is all this says: it is not a statement that a river is safe.`
                    : 'The forecast for each river is drawn below.'}
                </p>
              ) : (
                <>
                <p className="text-[var(--ink-700)] max-w-3xl mb-3">
                  {high.length > 0
                    ? `The model's forecast reaches the typical yearly peak, in some or most of its runs, on ${high.length === 1 ? 'one river' : `${high.length} rivers`}. They are listed first.`
                    : `No river's forecast reaches its typical yearly peak. On ${flagged.length === 1 ? 'one' : flagged.length}, the forecast or the highest of its runs is at least twice the usual for the time of year:`}
                </p>
                <ul className="space-y-2 max-w-3xl">
                  {[...high, ...flagged.filter((r) => !high.includes(r))].map((r) => (
                    <li key={r.point.id} className="text-[var(--ink-900)]">
                      <strong className="font-semibold">{r.point.river} near {r.point.place}:</strong> {r.summary.outlook!.text}
                    </li>
                  ))}
                </ul>
                </>
              )}
            </section>

            {RIVER_BASINS.map((basin) => {
              const inBasin = rows.filter((r) => r.point.basin === basin);
              if (inBasin.length === 0) return null;
              return (
                <section key={basin} aria-label={basin}>
                  <h2 className="t-eyebrow mb-4">{basin === 'Rivers of the hills' ? basin : `${basin} basin`}</h2>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {inBasin.map((r) => <RiverCard key={r.point.id} row={r} />)}
                  </ul>
                </section>
              );
            })}

            <p className="text-sm text-[var(--ink-500)] max-w-3xl">
              Each line is the last 30 days, then the forecast for the next 7 (dashed, with the highest of the model&rsquo;s runs shaded above it), drawn from zero.
              The dotted line is the usual for the time of year. &ldquo;Usual&rdquo; and &ldquo;typical yearly peak&rdquo; are the model&rsquo;s own flows at the same spot from {RIVER_NORMALS.from} to {RIVER_NORMALS.to}, not measurements:
              the usual follows the monthly means, and the typical yearly peak is the middle one of those years&rsquo; highest days, so about half of years go higher. Flows are means for a whole day (the model&rsquo;s days run on UTC); a river&rsquo;s highest moment in a day is higher than its mean.{' '}
              <Link href="/map#o=rivers" className="text-[var(--accent)] underline underline-offset-4">See the rivers on the map</Link>.
            </p>
          </>
        )}

        <section>
          <SourceLine
            slug="rivers"
            note={`Global Flood Awareness System (GloFAS v4), read through Open-Meteo. One cell of its 5 km grid per river, chosen by OnNepal near the place named; flows are simulated daily means in cubic metres a second. ${COPERNICUS_NOTICE}`}
          />
        </section>
      </div>
    </main>
  );
}
