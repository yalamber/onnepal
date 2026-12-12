import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getAirHistoryFresh, getFuelCached, getGoldHistoryFresh, getHistory, getQuakes, getUsdHistoryFresh, historyKeyForStaple } from '@/lib/db/queries/open-data';
import { HEADLINE_STAPLES } from '@/lib/open-data';
import { kathmanduToday } from '@/lib/calendar/bs';
import { addDays, changeWords, dayWords, meanOver, weekChange, type DayPoint, type WeekChange } from '@/lib/week';

export const metadata: Metadata = {
  title: 'Nepal This Week in Numbers: Dollar, Gold, Vegetables, Air, Earthquakes',
  description: 'How Nepal\'s daily numbers moved over the last seven days: the dollar against the rupee, gold and silver, staple vegetables at Kalimati, Kathmandu\'s air, earthquakes and fire hotspots. Each with its dates and source.',
  alternates: { canonical: 'https://onnepal.com/data/week' },
};

export const revalidate = 900;

const rupees = (n: number) => `रू ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const quiet = <T,>(what: string, fallback: T) => (e: unknown) => { console.error(`[data/week] ${what} failed`, e); return fallback; };

function Line({ label, href, value, children }: { label: string; href: string; value: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-[var(--ink-100)] py-3.5">
      <Link href={href} className="w-44 shrink-0 font-medium text-[var(--ink-900)] underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{label}</Link>
      <span className="t-display w-36 shrink-0" style={{ fontSize: 22, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      <span className="text-[var(--ink-700)] min-w-[14rem] flex-1">{children}</span>
    </li>
  );
}

/** "down रू 2.03 (1.4%) since 5 December". */
function Moved({ c, amount, today }: { c: WeekChange; amount: (n: number) => string; today: string }) {
  // The latest figure can be a day or two old (markets close): say which day it is for when it is not today's.
  return <>{changeWords(c, amount)} since {dayWords(c.earlier.day)}{c.latest.day !== today && <span className="text-[var(--ink-500)]"> (latest figure: {dayWords(c.latest.day)})</span>}</>;
}

export default async function WeekPage() {
  const now = new Date();
  const today = kathmanduToday(now);
  const db = getDb(getD1Database());
  const staples = Object.entries(HEADLINE_STAPLES);
  const [usd, gold, air, quakes, fireDays, fuel, ...stapleDays] = await Promise.all([
    getUsdHistoryFresh(db, now).catch(quiet('usd', [])),
    getGoldHistoryFresh(db, now).catch(quiet('gold', [])),
    getAirHistoryFresh(db, now).catch(quiet('air', [])),
    getQuakes(db).catch(quiet('quakes', null)),
    getHistory(db, 'fires', 16).catch(quiet('fires', [])),
    getFuelCached(db).catch(quiet('fuel', null)),
    ...staples.map(([, en]) => getHistory(db, historyKeyForStaple(en), 16).catch(quiet('veg', []))),
  ]);

  const dollar = weekChange(usd.map((p) => ({ day: p.date, value: p.sell })), today);
  const goldWeek = weekChange(gold.map((p) => ({ day: p.day, value: p.tola })), today);
  const silverWeek = weekChange(gold.flatMap((p) => (p.silver == null ? [] : [{ day: p.day, value: p.silver }])), today);
  const vegWeeks = staples.map(([, en], i) => ({
    en,
    week: weekChange(stapleDays[i].flatMap((h) => (typeof h.payload.avg === 'number' ? [{ day: h.day, value: h.payload.avg }] : [])), today),
  }));

  // Air: the mean of the seven days up to yesterday (today is not over) against the seven before.
  const airPoints: DayPoint[] = air.map((p) => ({ day: p.day, value: p.aqi }));
  const airNow = meanOver(airPoints, addDays(today, -7), addDays(today, -1));
  const airBefore = meanOver(airPoints, addDays(today, -14), addDays(today, -8));

  const weekStart = now.getTime() - 7 * 86_400_000;
  const recent = (quakes?.quakes ?? []).filter((q) => q.timeMs >= weekStart && q.timeMs <= now.getTime());
  const largest = [...recent].sort((a, b) => b.mag - a.mag)[0];

  const fireWeek = fireDays.filter((h) => h.day >= addDays(today, -7) && h.day <= addDays(today, -1) && typeof h.payload.count === 'number');
  const fireTotal = fireWeek.reduce((sum, h) => sum + (h.payload.count as number), 0);

  const lastRevision = fuel?.revisions?.map((r) => r.date).sort().at(-1) ?? null;
  const fuelDate = fuel?.effectiveDate && (!lastRevision || fuel.effectiveDate > lastRevision) ? fuel.effectiveDate : lastRevision;

  const anything = dollar || goldWeek || airNow || quakes || fireWeek.length > 0;

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Open data · This week</div>
        <h1 className="page-hero-title">The week, <em>in numbers.</em></h1>
        <p className="page-hero-sub">
          How Nepal&rsquo;s daily numbers moved over the last seven days, to {dayWords(today)}. Each line says which days it compares and links to its figures and source.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12 max-w-4xl">
        {!anything && <p className="text-[var(--ink-500)]">The week&rsquo;s figures are not available just now. Check back shortly.</p>}

        {(dollar || goldWeek || silverWeek) && (
          <section aria-labelledby="week-money">
            <h2 id="week-money" className="t-eyebrow mb-2">Money</h2>
            <ul>
              {dollar && <Line label="US dollar" href="/data/forex" value={rupees(dollar.latest.value)}><Moved c={dollar} amount={rupees} today={today} />. Nepal Rastra Bank&rsquo;s selling rate.</Line>}
              {goldWeek && <Line label="Fine gold, a tola" href="/data/gold" value={rupees(goldWeek.latest.value)}><Moved c={goldWeek} amount={rupees} today={today} />.</Line>}
              {silverWeek && <Line label="Silver, a tola" href="/data/gold" value={rupees(silverWeek.latest.value)}><Moved c={silverWeek} amount={rupees} today={today} />.</Line>}
            </ul>
          </section>
        )}

        {vegWeeks.some((v) => v.week) && (
          <section aria-labelledby="week-market">
            <h2 id="week-market" className="t-eyebrow mb-2">Kalimati market, wholesale average</h2>
            <ul>
              {vegWeeks.map((v) => v.week && (
                <Line key={v.en} label={v.en} href="/data/vegetables" value={rupees(v.week.latest.value)}><Moved c={v.week} amount={rupees} today={today} />.</Line>
              ))}
            </ul>
          </section>
        )}

        {(airNow || quakes || fireWeek.length >= 5) && (
          <section aria-labelledby="week-land">
            <h2 id="week-land" className="t-eyebrow mb-2">Air, earth and fire</h2>
            <ul>
              {airNow && (
                <Line label="Kathmandu's air" href="/data/air" value={`AQI ${Math.round(airNow.mean)}`}>
                  The average over the seven days to {dayWords(addDays(today, -1))}
                  {airBefore ? <>, against {Math.round(airBefore.mean)} over the seven days before</> : null}. A model&rsquo;s estimate, not a monitor&rsquo;s reading.
                </Line>
              )}
              {quakes && (
                <Line label="Earthquakes" href="/data/earthquakes" value={String(recent.length)}>
                  {recent.length === 0
                    ? 'None of magnitude 4 or more in or around Nepal in the last seven days, in the USGS catalogue.'
                    : <>of magnitude 4 or more in or around Nepal in the last seven days; the largest was magnitude {largest.mag.toFixed(1)}{largest.place ? `, ${largest.place}` : ''}.</>}
                </Line>
              )}
              {fireWeek.length >= 5 && (
                <Line label="Fire hotspots" href="/data/fires" value={fireTotal.toLocaleString('en-US')}>
                  seen by satellite inside Nepal over the {fireWeek.length} days from {dayWords(fireWeek[0].day)} to {dayWords(fireWeek.at(-1)!.day)}. Not every hotspot is a wildfire.
                </Line>
              )}
            </ul>
          </section>
        )}

        {fuelDate && (
          <section aria-labelledby="week-fuel">
            <h2 id="week-fuel" className="t-eyebrow mb-2">Fuel</h2>
            <p className="text-[var(--ink-700)]">
              {fuelDate >= addDays(today, -7)
                ? <>Nepal Oil Corporation&rsquo;s prices changed this week, on {dayWords(fuelDate)}.</>
                : <>No change in Nepal Oil Corporation&rsquo;s prices this week; the current ones date from {dayWords(fuelDate)}.</>}{' '}
              <Link href="/data/fuel" className="underline underline-offset-4">Fuel prices</Link>
            </p>
          </section>
        )}

        <p className="t-meta">
          A change is from the figure seven days before the latest one, or the nearest day before that, and is left out when the site holds no figure that far back.
          Every figure&rsquo;s source and licence is on its own page and in the <Link href="/data/sources" className="underline underline-offset-4">sources table</Link>.
        </p>
      </div>
    </main>
  );
}
