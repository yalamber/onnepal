import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh } from '@/lib/db/queries/daily';
import { CURRENCY_UNITS, withToday } from '@/lib/forex-pages';
import { getKalimatiFresh, getQuakesFresh, getHistory, getUsdHistoryFresh, getForexDays, getGoldHistoryFresh, getAirHistoryFresh, historyKeyForStaple,
  getFuelFresh, getNepalWeatherFresh, getEconomyForPage, getFiresForPage, getRiversForPage, getBigQuakesForPage, getSocietyForPage, getNeighboursForPage } from '@/lib/db/queries/open-data';
import { BIG_QUAKES_CHANGES, BIG_QUAKES_MIN_MAG, BIG_QUAKES_NOTE, BIG_QUAKES_SINCE, ISC_GEM } from '@/lib/big-quakes';
import { COPERNICUS_NOTICE, OFFICIAL_FLOODS, RIVERS_NOTE, riverToday } from '@/lib/rivers';
import { RIVER_NORMALS, riverRows } from '@/lib/rivers/rows';
import { DATASET_SOURCES, HEADLINE_STAPLES } from '@/lib/open-data';
import type { Database } from '@/lib/db';
import { EMERGENCY, HOSPITALS, HOSPITALS_BUILT, HOSPITALS_NOTE } from '@/lib/hospitals';
import { WB_SOCIETY, withCurrentDefs } from '@/lib/open-data-extra';
import { NEIGHBOUR_INDICATORS, NEIGHBOURS_NOTE, NEIGHBOURS_WHO } from '@/lib/neighbours';
import { VEG_NAMES_NOTE, vegEnglish, vegUnit } from '@/lib/veg-names';
import { DATASET_TABLES, INDICATOR_UNITS, aboutRows, csvFileName, csvRequest, datasetTable, hasTable, toCsv } from '@/lib/data-csv';
import { DATA_SOURCES } from '@/lib/sources';
import { PRELIMINARY_NOTE, SOURCE_ERRORS_NOTE, TOURISM, TOURISM_CHANGES, TOURISM_NOTE } from '@/lib/tourism';
import { SCHOOLS, SCHOOLS_AS_PRINTED, SCHOOLS_CHANGES, SCHOOLS_GAPS, SCHOOLS_NOTE } from '@/lib/schools';
import { AREA_NOTE, POPULATION, POPULATION_CHANGES, POPULATION_NOTE, density, nationalTotals, provinceTotals } from '@/lib/population';

// Public read-only dataset API: /api/data/<slug>. Envelope:
// { dataset, updatedAt, source: {name,url,license}, data }.
// Unknown slugs return a 404 JSON response.
// /api/data/<slug>.csv (or ?format=csv) gives a table of the same answer for a
// spreadsheet; ?table=<key> picks another of the dataset's tables (src/lib/data-csv.ts).

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=300, s-maxage=300',
  'Access-Control-Allow-Origin': '*',
};

type DatasetResult = { updatedAt: number | null; data: unknown } | null;

async function loadDataset(slug: string, db: Database, now: Date): Promise<DatasetResult> {
  switch (slug) {
    case 'forex': {
      const [snap, history, stored] = await Promise.all([
        getNumbersFresh(db, now),
        getUsdHistoryFresh(db, now),
        getForexDays(db),
      ]);
      // Every currency for the last 90 published days, oldest first, from the days the site keeps.
      const days = withToday(stored, snap?.numbers.forex).slice(-90).map((d) => ({
        date: d.date,
        rates: Object.fromEntries(Object.entries(d.rates).map(([iso, [buy, sell]]) => [iso, { buy, sell }])),
      }));
      return {
        updatedAt: snap?.fetchedAt ?? null,
        // `units`: how much of each currency a rate is for (10 yen, 100 won), today's table or not.
        data: { rates: snap?.numbers.forex ?? null, usdHistory: history, units: CURRENCY_UNITS, days },
      };
    }
    case 'gold': {
      const [snap, history] = await Promise.all([
        getNumbersFresh(db, now),
        getGoldHistoryFresh(db, now),
      ]);
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: { today: snap?.numbers.gold ?? null, history },
      };
    }
    case 'vegetables': {
      const headline = Object.values(HEADLINE_STAPLES);
      const [snap, ...histories] = await Promise.all([
        getKalimatiFresh(db, now),
        ...headline.map((en) => getHistory(db, historyKeyForStaple(en), 90)),
      ]);
      const history = Object.fromEntries(headline.map((en, i) => [historyKeyForStaple(en), histories[i]]));
      // `nameEn` is set for the staples only (it is their history key); `en` and `unitEn` are OnNepal's English for every row we have a name for.
      return { updatedAt: snap?.fetchedAt ?? null, data: { namesNote: VEG_NAMES_NOTE, prices: (snap?.rows ?? []).map((r) => ({ ...r, en: vegEnglish(r.name), unitEn: vegUnit(r.unit) })), history } };
    }
    case 'earthquakes': {
      const [snap, big] = await Promise.all([getQuakesFresh(db, now), getBigQuakesForPage(db, now).catch(() => null)]);
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: {
          quakes: snap?.quakes ?? [],
          // Magnitude 6 and above since 1900. Events marked "isc-gem" are from the ISC-GEM
          // catalogue (CC BY-SA 3.0), so this list is offered under that licence too.
          largest: { since: BIG_QUAKES_SINCE, minMagnitude: BIG_QUAKES_MIN_MAG, note: BIG_QUAKES_NOTE, updatedAt: big?.fetchedAt ?? null, license: ISC_GEM.license, licenseUrl: ISC_GEM.licenseUrl, sources: ['USGS earthquake catalogue (public domain)', `${ISC_GEM.citation} (${ISC_GEM.by}; ${ISC_GEM.license})`], changes: BIG_QUAKES_CHANGES,
            // As the changes say: no depth for the events from the older catalogue, where it is often an assumed value.
            quakes: (big?.quakes ?? []).map((q) => (q.source === 'isc-gem' ? { ...q, depthKm: null } : q)) },
        },
      };
    }
    case 'air': {
      const [snap, history] = await Promise.all([
        getNumbersFresh(db, now),
        getAirHistoryFresh(db, now),
      ]);
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: { kathmandu: snap?.numbers.kathmandu ?? null, history },
      };
    }
    case 'fuel': {
      const snap = await getFuelFresh(db, now);
      if (!snap) return { updatedAt: null, data: null };
      const { fetchedAt, ...data } = snap;
      return { updatedAt: fetchedAt, data };
    }
    case 'weather': {
      const snap = await getNepalWeatherFresh(db, now);
      return { updatedAt: snap?.fetchedAt ?? null, data: { places: snap?.places ?? [] } };
    }
    case 'economy': {
      const snap = await getEconomyForPage(db, now);
      return { updatedAt: snap?.fetchedAt ?? null, data: { country: 'NPL', indicators: snap?.indicators ?? [] } };
    }
    case 'society': {
      const snap = await getSocietyForPage(db, now);
      return { updatedAt: snap?.fetchedAt ?? null, data: { country: 'NPL', indicators: withCurrentDefs(snap?.indicators ?? [], WB_SOCIETY) } };
    }
    case 'fires': {
      const [snap, history] = await Promise.all([getFiresForPage(db, now), getHistory(db, 'fires', 365)]);
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: { hotspots: snap?.hotspots ?? [], dailyCounts: history.map((h) => ({ day: h.day, count: h.payload.count })) },
      };
    }
    case 'rivers': {
      const snap = await getRiversForPage(db, now);
      const rows = riverRows(snap?.flows, riverToday(now));
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: {
          kind: 'model', note: RIVERS_NOTE, official: OFFICIAL_FLOODS, notice: COPERNICUS_NOTICE,
          days: 'Daily means for the model\'s own days, which are UTC days.',
          yardsticks: `"Usual" and "typical yearly peak" are the model's own flows at the same cell, ${RIVER_NORMALS.from} to ${RIVER_NORMALS.to}: the usual follows the monthly means; the typical yearly peak is the middle one of those years' highest daily means, so about half of years go higher.`,
          rivers: rows.map(({ point, flow, summary, normal }) => ({
            ...point, date: summary.date, flow: summary.flow, unit: 'm³/s', line: summary.line,
            vsUsual: summary.usual, trend: summary.trend, outlook: summary.outlook,
            days: flow.days, forecast: flow.forecast, normal,
          })),
        },
      };
    }
    case 'neighbours': {
      const snap = await getNeighboursForPage(db);
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: {
          note: NEIGHBOURS_NOTE, countriesAre: NEIGHBOURS_WHO,
          changes: 'Indicator names and notes are in OnNepal\'s words; the id is the World Bank\'s code, and its own definition is the one that holds. Each figure is the latest year with a value for that country.',
          // `unit` says how the site shows a figure; `countedIn` says what the number is.
          indicators: NEIGHBOUR_INDICATORS.map((d) => ({ id: d.id, label: d.label, unit: d.unit, countedIn: INDICATOR_UNITS[d.unit] ?? d.unit, note: d.note ?? null })),
          countries: (snap?.rows ?? []).map((r) => ({ iso3: r.iso3, name: r.name, figures: r.cells })),
        },
      };
    }
    case 'hospitals': {
      // A committed list built from OpenStreetMap, so offered under its licence (ODbL).
      return {
        updatedAt: Date.parse(`${HOSPITALS_BUILT}T00:00:00Z`),
        data: { note: HOSPITALS_NOTE, emergency: Object.fromEntries(EMERGENCY.map(([what, number]) => [what.toLowerCase(), number])), count: HOSPITALS.length, hospitals: HOSPITALS },
      };
    }
    case 'tourism': {
      // A committed table, transcribed from the ministry's yearly edition and the tourism board's monthly releases.
      return {
        updatedAt: Date.parse(`${TOURISM.built}T00:00:00Z`),
        data: {
          edition: TOURISM.edition, note: TOURISM_NOTE, preliminary: PRELIMINARY_NOTE, sourceErrors: SOURCE_ERRORS_NOTE, changes: TOURISM_CHANGES,
          yearly: TOURISM.yearly, monthly: TOURISM.monthly, nationality: TOURISM.nationality, earnings: TOURISM.earnings,
        },
      };
    }
    case 'schools': {
      // A committed table, transcribed from the education ministry's Flash I reports.
      return {
        updatedAt: Date.parse(`${SCHOOLS.built}T00:00:00Z`),
        data: { note: SCHOOLS_NOTE, gaps: SCHOOLS_GAPS, asPrinted: SCHOOLS_AS_PRINTED, changes: SCHOOLS_CHANGES, years: SCHOOLS.years, districts: SCHOOLS.districts },
      };
    }
    case 'population': {
      // A committed table, not a live fetch: it changes only when UNFPA publishes a new year.
      const all = nationalTotals(POPULATION.districts);
      return {
        updatedAt: Date.parse(`${POPULATION.built}T00:00:00Z`),
        data: {
          year: POPULATION.year, kind: 'projection', note: POPULATION_NOTE, changes: POPULATION_CHANGES, areaNote: AREA_NOTE,
          national: { ...all, perKm2: Math.round(density(all) * 10) / 10 },
          provinces: provinceTotals(POPULATION.districts).map((p) => ({ ...p, perKm2: Math.round(density(p) * 10) / 10 })),
          districts: POPULATION.districts.map((d) => ({ ...d, perKm2: Math.round(density(d) * 10) / 10 })),
        },
      };
    }
    default:
      return null;
  }
}

function unknownTable(slug: string, table: string | null) {
  return NextResponse.json(
    { error: `Unknown table '${table}' for '${slug}'. Tables: ${(DATASET_TABLES[slug] ?? []).map((t) => t.key).join(', ')}` },
    { status: 404, headers: CACHE_HEADERS },
  );
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const query = request.nextUrl.searchParams;
  const { slug, csv, table: tableKey } = csvRequest((await params).slug, query.get('format'), query.get('table'));
  const source = Object.hasOwn(DATASET_SOURCES, slug) ? DATASET_SOURCES[slug] : undefined;
  // A table the dataset does not have is refused before anything is fetched.
  if (csv && source && !hasTable(slug, tableKey)) return unknownTable(slug, tableKey);
  try {
    const db = getDb(getD1Database());
    const result = await loadDataset(slug, db, new Date());
    if (!result || !source) {
      return NextResponse.json(
        { error: `Unknown dataset '${slug}'. Datasets: ${Object.keys(DATASET_SOURCES).join(', ')}` },
        { status: 404, headers: CACHE_HEADERS },
      );
    }
    if (csv) {
      const table = datasetTable(slug, tableKey, result.data);
      if (!table) return unknownTable(slug, tableKey);
      const mind = DATA_SOURCES.find((r) => r.href === `/data/${slug}`)?.mind;
      const body = toCsv(table, aboutRows({ slug, table, source, mind, updatedAt: result.updatedAt }));
      return new NextResponse(body, {
        headers: {
          ...CACHE_HEADERS,
          // A table with nothing in it is a store that has not filled yet: do not keep that for long.
          ...(table.rows.length === 0 ? { 'Cache-Control': 'public, max-age=60, s-maxage=60' } : {}),
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${csvFileName(slug, table.key, table.key === DATASET_TABLES[slug][0].key)}"`,
        },
      });
    }
    return NextResponse.json(
      { dataset: slug, updatedAt: result.updatedAt, source, data: result.data },
      { headers: CACHE_HEADERS },
    );
  } catch (err) {
    console.error(`[api/data/${slug}] failed`, err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
