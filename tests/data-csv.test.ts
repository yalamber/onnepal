import { describe, expect, test } from 'vitest';
import { DATASET_TABLES, aboutRows, csvCell, csvFileName, csvHref, csvRequest, datasetTable, hasTable, toCsv } from '@/lib/data-csv';
import { DATASET_SOURCES } from '@/lib/open-data';

describe('writing a CSV cell', () => {
  test('plain values are written as they are; nothing for null', () => {
    expect(csvCell('Kathmandu')).toBe('Kathmandu');
    expect(csvCell(149.61)).toBe('149.61');
    expect(csvCell(-3)).toBe('-3');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(true)).toBe('true');
  });
  test('commas, quotes and line breaks are quoted', () => {
    expect(csvCell('Tomato, big (Indian)')).toBe('"Tomato, big (Indian)"');
    expect(csvCell('the "old" strip')).toBe('"the ""old"" strip"');
    expect(csvCell('one\ntwo')).toBe('"one\ntwo"');
  });
  test('text a spreadsheet would run as a formula is made plain text', () => {
    expect(csvCell('=HYPERLINK("http://x","Bir Hospital")')).toBe('"\'=HYPERLINK(""http://x"",""Bir Hospital"")"');
    expect(csvCell('+977 1 4221119')).toBe("'+977 1 4221119");
    expect(csvCell('@home')).toBe("'@home");
    expect(csvCell('-cmd')).toBe("'-cmd");
    expect(csvCell(' =1+1')).toBe("' =1+1");
  });
  test('a semicolon is quoted: spreadsheets in many countries split on it', () => {
    expect(csvCell('x;=1+1;')).toBe('"x;=1+1;"');
  });
  test('ordinary names and negative numbers are left alone', () => {
    expect(csvCell('Bir Hospital')).toBe('Bir Hospital');
    expect(csvCell(-364699)).toBe('-364699');
    expect(csvCell('7 km WNW of Dhārchula')).toBe('7 km WNW of Dhārchula');
  });
  test('a number that is not a number is left empty', () => {
    expect(csvCell(NaN)).toBe('');
    expect(csvCell(Infinity)).toBe('');
  });
});

describe('a whole file', () => {
  const file = toCsv(
    { key: 't', title: 'T', columns: ['name', 'value'], rows: [['A, B', 1], ['काठमाडौं', null]] },
    [['Source', 'Somebody (https://example.org)'], ['Licence', 'CC BY 4.0']],
  );
  test('starts with a byte-order mark so Excel reads Devanagari, and uses CRLF', () => {
    expect(file.charCodeAt(0)).toBe(0xfeff);
    expect(file.endsWith('\r\n')).toBe(true);
    expect(file.includes('\n') && !/[^\r]\n/.test(file)).toBe(true);
  });
  test('the source and licence travel at the top, then a blank line, then the table', () => {
    expect(file.slice(1).split('\r\n')).toEqual([
      'Source,Somebody (https://example.org)',
      'Licence,CC BY 4.0',
      '',
      'name,value',
      '"A, B",1',
      'काठमाडौं,',
      '',
    ]);
  });
});

describe('which address asks for which table', () => {
  test('.csv on the dataset\'s name, or ?format=csv', () => {
    expect(csvRequest('population.csv', null, null)).toEqual({ slug: 'population', csv: true, table: null });
    expect(csvRequest('population', 'csv', 'provinces')).toEqual({ slug: 'population', csv: true, table: 'provinces' });
    expect(csvRequest('population', null, null)).toEqual({ slug: 'population', csv: false, table: null });
    // The extension in any case; the name itself as typed, so it is known or unknown exactly as for the JSON.
    expect(csvRequest('population.CSV', null, null)).toEqual({ slug: 'population', csv: true, table: null });
    expect(csvRequest('POPULATION.csv', null, null)).toEqual({ slug: 'POPULATION', csv: true, table: null });
  });
  test('the address of each table', () => {
    expect(csvHref('population')).toBe('/api/data/population.csv');
    expect(csvHref('population', 'districts')).toBe('/api/data/population.csv');
    expect(csvHref('population', 'provinces')).toBe('/api/data/population.csv?table=provinces');
  });
  test('a table a dataset does not have is known without fetching anything', () => {
    expect(hasTable('population', null)).toBe(true);
    expect(hasTable('population', 'provinces')).toBe(true);
    expect(hasTable('population', 'nope')).toBe(false);
    expect(hasTable('constructor', null)).toBe(false);
    expect(hasTable('population', 'constructor')).toBe(false);
  });
  test('file names say what is in them', () => {
    expect(csvFileName('population', 'districts', true)).toBe('onnepal-population.csv');
    expect(csvFileName('population', 'provinces', false)).toBe('onnepal-population-provinces.csv');
  });
});

describe('the tables each dataset offers', () => {
  test('no title has a comma: they are listed in a row, separated by commas', () => {
    for (const tables of Object.values(DATASET_TABLES)) for (const t of tables) expect(t.title).not.toMatch(/,/);
  });
  test('every dataset has at least one table, the first being the one a plain .csv gives', () => {
    expect(Object.keys(DATASET_TABLES).sort()).toEqual(Object.keys(DATASET_SOURCES).sort());
    for (const [slug, tables] of Object.entries(DATASET_TABLES)) {
      expect(tables.length, slug).toBeGreaterThan(0);
      expect(new Set(tables.map((t) => t.key)).size, slug).toBe(tables.length);
      for (const t of tables) expect(/^[a-z][a-z0-9-]*$/.test(t.key), `${slug}:${t.key}`).toBe(true);
    }
  });
  test('every table can be built from an empty answer without throwing', () => {
    for (const [slug, tables] of Object.entries(DATASET_TABLES)) {
      for (const t of tables) {
        for (const empty of [null, {}, { rates: null, history: null, prices: null, places: 'x', indicators: [null], rivers: [{}], hospitals: [null] }]) {
          const built = datasetTable(slug, t.key, empty);
          expect(built, `${slug}:${t.key}`).not.toBeNull();
          expect(built!.columns.length, `${slug}:${t.key}`).toBeGreaterThan(1);
          for (const row of built!.rows) expect(row.length, `${slug}:${t.key}`).toBe(built!.columns.length);
        }
      }
    }
  });
  test('an unknown dataset or table is no table', () => {
    expect(datasetTable('nope', null, {})).toBeNull();
    expect(datasetTable('population', 'nope', {})).toBeNull();
  });

  test('forex: today\'s rates, and the dollar\'s history', () => {
    const data = { rates: { date: '2026-12-12', rates: [{ iso3: 'INR', name: 'Indian Rupee', unit: 100, buy: 160, sell: 160.15 }] }, usdHistory: [{ date: '2026-11-12', buy: 149.61, sell: 150.21 }] };
    expect(datasetTable('forex', null, data)).toMatchObject({ key: 'rates', columns: ['date', 'currency', 'name', 'units', 'buy_npr', 'sell_npr'], rows: [['2026-12-12', 'INR', 'Indian Rupee', 100, 160, 160.15]] });
    expect(datasetTable('forex', 'usd-history', data)!.rows).toEqual([['2026-11-12', 149.61, 150.21]]);
  });
  test('forex: every currency day by day, a row each, with the amount a rate is for', () => {
    const data = {
      rates: null, // the amounts do not depend on today's table having been read
      units: { USD: 1, JPY: 10 },
      days: [
        { date: '2026-12-11', rates: { USD: { buy: 148.13, sell: 148.73 }, CHF: { buy: 180, sell: 181 } } },
        { date: '2026-12-12', rates: { USD: { buy: 147.58, sell: 148.18 }, JPY: { buy: 9.15, sell: 9.19 } } },
      ],
    };
    expect(datasetTable('forex', 'days', data)).toMatchObject({
      columns: ['date', 'currency', 'units', 'buy_npr', 'sell_npr'],
      rows: [
        ['2026-12-11', 'USD', 1, 148.13, 148.73],
        ['2026-12-11', 'CHF', null, 180, 181], // a currency we hold no amount for: not guessed
        ['2026-12-12', 'USD', 1, 147.58, 148.18],
        ['2026-12-12', 'JPY', 10, 9.15, 9.19],
      ],
    });
    expect(datasetTable('forex', 'days', {})!.rows).toEqual([]);
  });
  test('gold and air: a row a day', () => {
    expect(datasetTable('gold', null, { history: [{ day: '2026-10-01', tola: 293300, silver: 4425 }] })).toMatchObject({ columns: ['day', 'fine_gold_npr_per_tola', 'silver_npr_per_tola'], rows: [['2026-10-01', 293300, 4425]] });
    const air = datasetTable('air', null, { history: [{ day: '2026-09-11', aqi: 84, pm25: 19.2 }] })!;
    expect(air).toMatchObject({ columns: ['day', 'mean_us_aqi', 'mean_pm25_ug_m3'], rows: [['2026-09-11', 84, 19.2]] });
    expect(air.notes![0][1]).toMatch(/mean of the model's hourly values/);
  });
  test('vegetables: the price table, and the staples\' history', () => {
    const data = { namesNote: 'English names are OnNepal\'s.', prices: [{ name: 'गोलभेडा', nameEn: 'Tomato, big (Indian)', en: 'Tomato, big (Indian)', unit: 'केजी', unitEn: 'kg', min: 60, max: 70, avg: 65 }, { name: 'भिण्डी', nameEn: null, en: 'Okra', unit: 'के.जी.', unitEn: 'kg', min: 80, max: 90, avg: 85 }, { name: 'नयाँ', nameEn: null, en: null, unit: 'मुठा', unitEn: null, min: 1, max: 2, avg: 1.5 }], history: { 'veg:tomato-big-indian': [{ day: '2026-12-08', payload: { avg: 65, min: 60, max: 70 } }] } };
    expect(datasetTable('vegetables', null, data)).toMatchObject({
      columns: ['item_en', 'item_ne', 'unit_en', 'unit_ne', 'min_npr', 'max_npr', 'avg_npr'],
      rows: [['Tomato, big (Indian)', 'गोलभेडा', 'kg', 'केजी', 60, 70, 65], ['Okra', 'भिण्डी', 'kg', 'के.जी.', 80, 90, 85], [null, 'नयाँ', null, 'मुठा', 1, 2, 1.5]],
      notes: [['Names', 'English names are OnNepal\'s.']],
    });
    expect(datasetTable('vegetables', 'history', data)).toMatchObject({ columns: ['item_key', 'day', 'min_npr', 'max_npr', 'avg_npr'], rows: [['tomato-big-indian', '2026-12-08', 60, 70, 65]] });
  });
  test('fuel: a column for each fuel sold, in one order, each saying what the price is for', () => {
    const data = { effectiveDate: '2026-12-01', depots: [{ depot: 'Kathmandu', prices: { lpg: 2060, petrol: 200 } }, { depot: 'Pokhara', prices: { atf: 249, petrol: 201, 'new fuel': 5 } }], revisions: [{ date: '2026-09-20', prices: { lpg: 2060, kerosene: 200, petrol: 200 }, changed: ['diesel', 'lpg'] }] };
    expect(datasetTable('fuel', null, data)).toMatchObject({
      columns: ['effective_date', 'depot', 'petrol_npr_per_litre', 'lpg_npr_per_14_2kg_cylinder', 'jet_fuel_duty_paid_npr_per_litre', 'new_fuel_npr'],
      rows: [['2026-12-01', 'Kathmandu', 200, 2060, null, null], ['2026-12-01', 'Pokhara', 201, null, 249, 5]],
    });
    expect(datasetTable('fuel', 'revisions', data)).toMatchObject({ columns: ['date', 'petrol_npr_per_litre', 'kerosene_npr_per_litre', 'lpg_npr_per_14_2kg_cylinder', 'changed'], rows: [['2026-09-20', 200, 200, 2060, 'diesel lpg']] });
  });
  test('weather: now, and the days ahead', () => {
    const data = { places: [{ slug: 'kathmandu', name: 'Kathmandu', lat: 27.7172, lon: 85.324, tempC: 17.8, weatherCode: 1, aqi: 169, pm25: 47.6, forecast: [{ day: '2026-12-12', code: 53, maxC: 18, minC: 8, rainPct: 75, rainMm: 2, snowCm: 0 }] }] };
    expect(datasetTable('weather', null, data)!.rows).toEqual([['Kathmandu', 27.7172, 85.324, 17.8, 1, 169, 47.6]]);
    expect(datasetTable('weather', 'forecast', data)).toMatchObject({ columns: ['town', 'day', 'wmo_weather_code', 'max_c', 'min_c', 'precipitation_chance_pct', 'precipitation_mm', 'snow_cm'], rows: [['Kathmandu', '2026-12-12', 53, 18, 8, 75, 2, 0]] });
  });
  test('earthquakes: times in UTC; the list since 1900 names its catalogue and carries its own licence', () => {
    const data = {
      quakes: [{ mag: 4.3, place: '10 km N of X', timeMs: Date.parse('2026-12-10T03:04:05Z'), depthKm: 19.657, url: 'https://u/1', id: 'us1', lon: 80.4532, lat: 29.8794 }],
      largest: { license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/', sources: ['USGS', 'ISC-GEM'], changes: 'Changes by OnNepal: dates given by Nepal\'s calendar.', note: 'Incomplete.', updatedAt: 1797054131000, quakes: [{ id: 'iscgem904745', mag: 8, timeMs: -1134832594180, name: 'Bihar–Nepal earthquake', place: null, depthKm: null, lat: 27.275, lon: 86.941, url: 'https://u/2', source: 'isc-gem' }] },
    };
    const recent = datasetTable('earthquakes', null, data)!;
    expect(recent.rows).toEqual([['2026-12-10T03:04:05Z', 4.3, '10 km N of X', 19.657, 29.8794, 80.4532, 'us1', 'https://u/1']]);
    expect(recent.licence).toBe('Public domain (US government work)');
    const largest = datasetTable('earthquakes', 'largest', data)!;
    expect(largest.rows).toEqual([['1934-01-15T08:43:25Z', 8, 'Bihar–Nepal earthquake', null, null, 27.275, 86.941, 'isc-gem', 'iscgem904745', 'https://u/2']]);
    expect(largest.licence).toBe('CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/)');
    // Both catalogues are the source, the list has its own age, and the changes are the file's, not the page's.
    expect(largest.source).toBe('USGS; ISC-GEM');
    expect(largest.updatedAt).toBe(1797054131000);
    expect(largest.notes!.map((n) => n[0])).toEqual(['Note', 'Changes']);
    expect(largest.notes![1][1]).toMatch(/Times \(UTC\) and magnitudes are the catalogue's/);
    expect(largest.notes![1][1]).not.toMatch(/Nepal's calendar|one decimal/);
  });
  test('fires: each hotspot, and the count a day', () => {
    const data = { hotspots: [{ lat: 27.59616, lon: 85.51283, timeMs: Date.parse('2026-12-09T07:19:00Z'), frp: 7, confidence: 'nominal', night: false, near: { slug: 'banepa', name: 'Banepa', km: 4 } }], dailyCounts: [{ day: '2026-12-04', count: 33 }] };
    expect(datasetTable('fires', null, data)!.rows).toEqual([['2026-12-09T07:19:00Z', 27.59616, 85.51283, 7, 'nominal', false, 'Banepa', 4]]);
    expect(datasetTable('fires', 'daily-counts', data)!.rows).toEqual([['2026-12-04', 33]]);
  });
  test('rivers: today\'s flow against the usual, and each day; both say it is a model', () => {
    const data = { note: 'A model, not gauges.', notice: 'Contains modified Copernicus information.', days: 'UTC days.', yardsticks: 'The model\'s own.', official: { name: 'Department of Hydrology and Meteorology', href: 'https://hydrology.gov.np/' }, rivers: [{ id: 'koshi', river: 'Koshi', riverNe: 'कोशी', place: 'Chatara', basin: 'Koshi', lat: 26.875, lon: 87.125, date: '2026-12-12', flow: 1.86, vsUsual: { level: 'usual', ratio: 1.13, usual: 1.6451 }, trend: 'steady', outlook: { level: 'quiet', text: 'The forecast stays under twice the usual.' }, days: [{ date: '2026-11-12', flow: 1010.58 }], forecast: [{ date: '2026-12-13', median: 483.17, max: 487.65 }], normal: { yearlyPeak: 8824 } }] };
    const main = datasetTable('rivers', null, data)!;
    expect(main.columns).toEqual(['river', 'river_ne', 'place', 'basin', 'lat', 'lon', 'date', 'flow_m3s', 'usual_m3s', 'trend', 'typical_yearly_peak_m3s', 'outlook', 'outlook_in_words']);
    // The usual keeps its decimals: 1.86 against "2" would read as below usual when it is above.
    expect(main.rows).toEqual([['Koshi', 'कोशी', 'Chatara', 'Koshi', 26.875, 87.125, '2026-12-12', 1.86, 1.65, 'steady', 8824, 'quiet', 'The forecast stays under twice the usual.']]);
    expect(main.notes).toEqual([
      ['Note', 'A model, not gauges.'], ['Notice', 'Contains modified Copernicus information.'], ['Days', 'UTC days.'], ['Yardsticks', 'The model\'s own.'],
      ['Outlook', 'A sentence on what the forecast was tested against; it never says a river is safe.'],
      ['Official', 'Department of Hydrology and Meteorology (https://hydrology.gov.np/)'],
    ]);
    expect(datasetTable('rivers', 'daily', data)!.notes).toEqual(main.notes);
    expect(datasetTable('rivers', 'daily', data)!.rows).toEqual([
      ['Koshi', 'Chatara', '2026-11-12', 'modelled', 1010.58, null],
      ['Koshi', 'Chatara', '2026-12-13', 'forecast', 483.17, 487.65],
    ]);
  });
  test('economy and society: one row for each indicator and year', () => {
    const data = { indicators: [
      { id: 'SH.DYN.MORT', group: 'Health', label: 'Deaths before age five', unit: 'per-1000', note: 'Per 1,000 live births', series: [{ year: 2023, value: 26.2 }, { year: 2024, value: 25.1 }] },
      { id: 'SP.POP.TOTL', label: 'Population', unit: 'people-m', note: '', series: [{ year: 2023, value: 29694614 }] },
      { id: 'NY.GDP.MKTP.CD', label: 'GDP', unit: 'usd-bn', note: 'Current US dollars', series: [{ year: 2025, value: 45489810283.1132 }] },
      { id: 'X', label: 'New', unit: 'furlongs', series: [{ year: 2025, value: 1 }] },
    ] };
    const t = datasetTable('society', null, data)!;
    expect(t.columns).toEqual(['code', 'indicator', 'unit', 'definition', 'year', 'value']);
    // The unit is what the number is counted in, never the code for how the site shows it.
    expect(t.rows).toEqual([
      ['SH.DYN.MORT', 'Deaths before age five', 'per 1,000', 'Per 1,000 live births', 2023, 26.2],
      ['SH.DYN.MORT', 'Deaths before age five', 'per 1,000', 'Per 1,000 live births', 2024, 25.1],
      ['SP.POP.TOTL', 'Population', 'people', null, 2023, 29694614],
      ['NY.GDP.MKTP.CD', 'GDP', 'US dollars', 'Current US dollars', 2025, 45489810283.1132],
      ['X', 'New', 'furlongs', null, 2025, 1],
    ]);
    expect(t.notes![0][1]).toMatch(/OnNepal's words/);
    expect(datasetTable('economy', null, data)!.rows).toHaveLength(5);
  });
  test('neighbours: one row for each country and indicator, each with its own year', () => {
    const data = {
      note: 'Latest year for each country.', countriesAre: 'India and China, and the other members of SAARC.',
      indicators: [{ id: 'NY.GDP.PCAP.CD', label: 'GDP per person', unit: 'usd', note: 'Current US dollars' }, { id: 'SP.POP.TOTL', label: 'Population', unit: 'people-m', note: null }],
      countries: [
        { iso3: 'NPL', name: 'Nepal', figures: { 'NY.GDP.PCAP.CD': { value: 1535.88, year: 2025 }, 'SP.POP.TOTL': { value: 29618118, year: 2025 } } },
        { iso3: 'AFG', name: 'Afghanistan', figures: { 'NY.GDP.PCAP.CD': { value: 416.9, year: 2024 }, 'SP.POP.TOTL': null } },
      ],
    };
    const t = datasetTable('neighbours', null, data)!;
    expect(t.columns).toEqual(['country', 'iso3', 'code', 'indicator', 'unit', 'definition', 'year', 'value']);
    expect(t.rows).toEqual([
      ['Nepal', 'NPL', 'NY.GDP.PCAP.CD', 'GDP per person', 'US dollars', 'Current US dollars', 2025, 1535.88],
      ['Nepal', 'NPL', 'SP.POP.TOTL', 'Population', 'people', null, 2025, 29618118],
      ['Afghanistan', 'AFG', 'NY.GDP.PCAP.CD', 'GDP per person', 'US dollars', 'Current US dollars', 2024, 416.9],
      ['Afghanistan', 'AFG', 'SP.POP.TOTL', 'Population', 'people', null, null, null],
    ]);
    expect(t.notes!.map((n) => n[0])).toEqual(['Note', 'Countries', 'Changes']);
  });
  test('population: districts and provinces, with the note that it is a projection', () => {
    const row = { name: 'Achham', province: 'Sudurpashchim', total: 234175, female: 126330, male: 107845, under15: 84936, working: 134487, over65: 14752, areaKm2: 1703, perKm2: 137.5 };
    const data = { year: 2023, note: 'A projection.', changes: 'Changes.', areaNote: 'Areas are ours.', districts: [row], provinces: [{ ...row, name: 'Sudurpashchim', districts: 9, province: undefined }] };
    const districts = datasetTable('population', null, data)!;
    expect(districts.columns).toEqual(['district', 'province', 'year', 'people', 'female', 'male', 'under_15', 'aged_15_to_64', 'aged_65_and_over', 'area_km2', 'people_per_km2']);
    expect(districts.rows).toEqual([['Achham', 'Sudurpashchim', 2023, 234175, 126330, 107845, 84936, 134487, 14752, 1703, 137.5]]);
    expect(districts.notes).toEqual([['Note', 'A projection.'], ['Changes', 'Changes.'], ['Areas', 'Areas are ours.']]);
    expect(datasetTable('population', 'provinces', data)!.rows[0].slice(0, 3)).toEqual(['Sudurpashchim', 9, 2023]);
  });
  test('hospitals: name, Nepali name where mapped, district and position', () => {
    const data = { note: 'Not a register.', hospitals: [{ name: 'Bir Hospital', nameNe: 'वीर अस्पताल', lat: 27.70497, lon: 85.31363, district: 'Kathmandu' }, { name: 'X Hospital', lat: 28, lon: 84, district: 'Kaski' }] };
    const t = datasetTable('hospitals', null, data)!;
    expect(t.rows).toEqual([['Bir Hospital', 'वीर अस्पताल', 'Kathmandu', 27.70497, 85.31363], ['X Hospital', null, 'Kaski', 28, 84]]);
    expect(t.notes).toEqual([['Note', 'Not a register.']]);
  });
});

describe('the rows that open a file', () => {
  const source = { name: 'Somebody', url: 'https://example.org', license: 'CC BY 4.0, attributed', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' };
  const table = { key: 't', title: 'T', columns: ['a'], rows: [] };
  test('what it is, whose, on what terms, what to bear in mind, the notes, where from and how fresh', () => {
    expect(aboutRows({ slug: 'air', table: { ...table, notes: [['Changes', 'A mean.']] }, source, mind: 'A model.', updatedAt: Date.parse('2026-12-12T06:00:00Z') })).toEqual([
      ['Dataset', 'air: T'],
      ['Source', 'Somebody (https://example.org)'],
      ['Licence', 'CC BY 4.0, attributed (https://creativecommons.org/licenses/by/4.0/)'],
      ['Bear in mind', 'A model.'],
      ['Changes', 'A mean.'],
      ['From', 'https://onnepal.com/data/air'],
      ['Updated', '2026-12-12T06:00:00.000Z'],
    ]);
  });
  test('a table with its own source, licence and age says those, not the dataset\'s', () => {
    const rows = aboutRows({ slug: 'earthquakes', table: { ...table, source: 'USGS; ISC-GEM', licence: 'CC BY-SA 3.0 (https://x)', updatedAt: Date.parse('2026-12-05T00:00:00Z') }, source, updatedAt: Date.parse('2026-12-12T06:00:00Z') });
    expect(Object.fromEntries(rows)).toMatchObject({ Source: 'USGS; ISC-GEM', Licence: 'CC BY-SA 3.0 (https://x)', Updated: '2026-12-05T00:00:00.000Z' });
  });
  test('no licence address, no brackets; no time, "unknown"', () => {
    const rows = Object.fromEntries(aboutRows({ slug: 'forex', table, source: { name: 'NRB', url: 'https://www.nrb.org.np', license: 'Official reference rates, attributed' }, updatedAt: null }));
    expect(rows.Licence).toBe('Official reference rates, attributed');
    expect(rows.Updated).toBe('unknown');
    expect('Bear in mind' in rows).toBe(false);
  });
  test('every dataset under a Creative Commons or ODbL licence gives the licence\'s address', () => {
    for (const [slug, s] of Object.entries(DATASET_SOURCES)) {
      // Earthquakes name CC BY-SA only for the list since 1900, whose own table carries that licence's address.
      if (slug !== 'earthquakes' && /CC BY|ODbL/.test(s.license)) expect(s.licenseUrl, slug).toMatch(/^https:\/\//);
    }
  });
});
