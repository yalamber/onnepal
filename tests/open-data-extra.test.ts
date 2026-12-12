import { describe, test, expect } from 'vitest';
import {
  pointInNepal, nearestPlace, parseNocFuel, parseNepalWeather, parseWorldBank,
  parseFirmsCsv, formatIndicator, WEATHER_PLACES, WB_SOCIETY, withCurrentDefs, SOCIETY_GROUPS, INDICATOR_CHART,
} from '@/lib/open-data-extra';

describe('pointInNepal', () => {
  test('inside: Kathmandu, Pokhara, Dhangadhi, Namche', () => {
    expect(pointInNepal(85.324, 27.7172)).toBe(true);
    expect(pointInNepal(83.9856, 28.2096)).toBe(true);
    expect(pointInNepal(80.65, 28.75)).toBe(true);
    expect(pointInNepal(86.714, 27.8069)).toBe(true);
  });
  test('outside: Gorakhpur (India), Lhasa side of Tibet, Darjeeling, Delhi', () => {
    expect(pointInNepal(83.37, 26.76)).toBe(false);
    expect(pointInNepal(86.0, 29.0)).toBe(false);
    expect(pointInNepal(88.26, 27.04)).toBe(false);
    expect(pointInNepal(77.2, 28.6)).toBe(false);
  });
});

describe('pointInNepal: official 2020 border', () => {
  test('Kalapani–Lipulekh–Limpiyadhura area is inside', () => {
    expect(pointInNepal(80.86, 30.18)).toBe(true); // Gunji
    expect(pointInNepal(80.77, 30.34)).toBe(true); // Kuti
  });
  test('still outside: Pithoragarh', () => {
    expect(pointInNepal(80.22, 29.58)).toBe(false);
  });
});

describe('nearestPlace', () => {
  test('names the closest reference town', () => {
    expect(nearestPlace(27.72, 85.33)?.slug).toBe('kathmandu');
    expect(nearestPlace(28.2, 83.99)?.name).toBe('Pokhara');
  });
});

const noc = (date: string, depot: string, slug: string, price: string) => ({
  price, price_date: `${date} 00:00:00`, fuel_type: { slug }, location: { name: depot },
});

describe('parseNocFuel', () => {
  const payload = {
    success: true,
    data: [
      noc('2026-11-01', 'Kathmandu', 'petrol', '195.00'),
      noc('2026-12-01', 'Kathmandu', 'petrol', '200.00'),
      noc('2026-11-01', 'Kathmandu', 'lp-gas', '2060.00'),
      noc('2026-11-15', 'Kathmandu', 'lp-gas', '1030.00'), // entry error between two 2060s
      noc('2026-12-01', 'Kathmandu', 'lp-gas', '2060.00'),
      noc('2026-12-01', 'Kathmandu', 'diesel', '200.00'),
      noc('2026-12-01', 'Biratnagar', 'petrol', '197.50'),
      noc('2026-12-01', 'Amlekhgunj', 'aviation-fuel-duty-free', '1697.00'), // USD/kL: not shown
      noc('2026-08-03', 'Banbasa', 'petrol', '160.00'), // depot NOC stopped updating
      noc('2026-12-20', 'Kathmandu', 'petrol', '210.00'), // future-dated: ignored
      noc('2026-12-01', 'Kathmandu', 'petrol', 'abc'),
    ],
  };

  test('current price per depot, Kathmandu first', () => {
    const r = parseNocFuel(payload, '2026-12-09')!;
    expect(r.effectiveDate).toBe('2026-12-01');
    expect(r.depots[0]).toEqual({ depot: 'Kathmandu', prices: { petrol: 200, lpg: 2060, diesel: 200 } });
    expect(r.depots[1]).toEqual({ depot: 'Biratnagar', prices: { petrol: 197.5 } });
    expect(r.depots).toHaveLength(2);
  });

  test('Kathmandu revisions: newest first, spikes dropped, carry-forward', () => {
    const r = parseNocFuel(payload, '2026-12-09')!;
    expect(r.revisions).toEqual([
      { date: '2026-12-01', prices: { petrol: 200, lpg: 2060, diesel: 200 }, changed: ['petrol'] },
      { date: '2026-11-01', prices: { petrol: 195, lpg: 2060 }, changed: [] },
    ]);
  });

  test('null on junk', () => {
    expect(parseNocFuel(null, '2026-12-09')).toBeNull();
    expect(parseNocFuel({ data: [] }, '2026-12-09')).toBeNull();
  });
});

describe('parseNepalWeather', () => {
  test('one place: Open-Meteo answers with a single object instead of a list', () => {
    const one = [{ slug: 'pokhara', name: 'Pokhara', lat: 28.2096, lon: 83.9856 }];
    const wxOne = { current: { temperature_2m: 15.7, weather_code: 0 }, daily: { time: ['2026-12-10', '2026-12-11'], weather_code: [0, 3], temperature_2m_max: [19.4, 18.2], temperature_2m_min: [7.1, 6.8], precipitation_probability_max: [0, 20] } };
    const aqOne = { current: { us_aqi: 132, pm2_5: 48 } };
    const r = parseNepalWeather(one, wxOne, aqOne);
    expect(r).toHaveLength(1);
    expect(r[0].tempC).toBe(15.7);
    expect(r[0].aqi).toBe(132);
    expect(r[0].forecast).toHaveLength(2);
    expect(r[0].forecast[1]).toMatchObject({ day: '2026-12-11', code: 3, maxC: 18, minC: 7, rainPct: 20 });
  });
  const places = WEATHER_PLACES.slice(0, 2);
  const wx = places.map((_, i) => ({
    current: { temperature_2m: 10.04 + i, weather_code: 3 },
    daily: {
      time: ['2026-12-09', '2026-12-10'],
      weather_code: [0, 61],
      temperature_2m_max: [20.4, 18.6],
      temperature_2m_min: [3.5, null],
      precipitation_probability_max: [0, 80],
    },
  }));

  test('one row per place with forecast; incomplete days skipped', () => {
    const aq = places.map(() => ({ current: { us_aqi: 151.6, pm2_5: 80.04 } }));
    const r = parseNepalWeather(places, wx, aq);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ slug: places[0].slug, tempC: 10, weatherCode: 3, aqi: 152, pm25: 80 });
    // Rows carry their coordinates so the map can place them.
    expect(r.map((p) => [p.lat, p.lon])).toEqual(places.map((p) => [p.lat, p.lon]));
    expect(r[0].forecast).toEqual([{ day: '2026-12-09', code: 0, maxC: 20, minC: 4, rainPct: 0 }]);
  });

  test('air failure leaves nulls; misaligned weather rejects', () => {
    expect(parseNepalWeather(places, wx, null)[1]).toMatchObject({ aqi: null, pm25: null, tempC: 11 });
    expect(parseNepalWeather(places, wx.slice(0, 1), null)).toEqual([]);
    expect(parseNepalWeather(places, { error: true }, null)).toEqual([]);
  });
});

describe('parseWorldBank', () => {
  test('groups by indicator in display order, ascending, nulls dropped', () => {
    const payload = [
      { page: 1 },
      [
        { indicator: { id: 'SP.POP.TOTL' }, date: '2025', value: 29_600_000 },
        { indicator: { id: 'SP.POP.TOTL' }, date: '2024', value: 29_300_000 },
        { indicator: { id: 'NY.GDP.MKTP.CD' }, date: '2025', value: 45.49e9 },
        { indicator: { id: 'NY.GDP.MKTP.CD' }, date: '2024', value: null },
        { indicator: { id: 'UNKNOWN' }, date: '2025', value: 1 },
      ],
    ];
    const r = parseWorldBank(payload);
    expect(r.map((i) => i.id)).toEqual(['NY.GDP.MKTP.CD', 'SP.POP.TOTL']);
    expect(r[1].series).toEqual([{ year: 2024, value: 29_300_000 }, { year: 2025, value: 29_600_000 }]);
    expect(parseWorldBank([{ message: 'error' }])).toEqual([]);
  });

  test('formatIndicator', () => {
    expect(formatIndicator('usd-bn', 45.49e9)).toBe('US$45.5 bn');
    expect(formatIndicator('usd', 1447.2)).toBe('US$1,447');
    expect(formatIndicator('pct', 32.31)).toBe('32.3%');
    expect(formatIndicator('people-m', 29_651_054)).toBe('29.65 million');
  });
});

describe('parseFirmsCsv', () => {
  const csv = [
    'latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight',
    '27.70000,85.30000,330.1,0.4,0.4,2026-12-08,0742,N20,nominal,2.0NRT,290.0,4.5,D',
    '28.70000,80.65000,340.0,0.4,0.4,2026-12-08,1955,N20,high,2.0NRT,291.0,12.25,N',
    '26.76000,83.37000,330.0,0.4,0.4,2026-12-08,0740,N20,nominal,2.0NRT,290.0,3.0,D',
    '15.94036,100.50279,334.09,0.53,0.5,2026-12-07,0612,N20,nominal,2.0NRT,298.3,3.82,D',
    '',
  ].join('\n');

  test('keeps only hotspots inside Nepal, newest first, with nearest town', () => {
    const r = parseFirmsCsv(csv);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ lat: 28.7, lon: 80.65, frp: 12.25, confidence: 'high', night: true });
    expect(r[0].timeMs).toBe(Date.parse('2026-12-08T19:55:00Z'));
    expect(r[0].near?.slug).toBe('dhangadhi');
    expect(r[1].near?.slug).toBe('kathmandu');
  });

  test('[] for an unexpected body', () => {
    expect(parseFirmsCsv('<html>error</html>')).toEqual([]);
  });
});

describe('the second World Bank set: health, schools, land', () => {
  const row = (id: string, date: string, value: number | null) => ({ indicator: { id }, date, value });
  test('parsed against its own list, in its order, with groups', () => {
    const payload = [{}, [row('SH.STA.MMRT', '2023', 142), row('SH.DYN.MORT', '2024', 25.1), row('SH.DYN.MORT', '2000', 78.7), row('NY.GDP.MKTP.CD', '2024', 1), row('SM.POP.NETM', '2025', -364699), row('SE.ADT.LITR.ZS', '2019', null)]];
    const got = parseWorldBank(payload, WB_SOCIETY);
    expect(got.map((i) => i.id)).toEqual(['SH.DYN.MORT', 'SH.STA.MMRT', 'SM.POP.NETM']); // not the economy's GDP, nor a series with no values
    expect(got[0]).toMatchObject({ group: 'Health', better: 'lower', series: [{ year: 2000, value: 78.7 }, { year: 2024, value: 25.1 }] });
    expect(parseWorldBank(payload).map((i) => i.id)).toEqual(['NY.GDP.MKTP.CD']); // the economy page is unchanged
  });
  test('every indicator has a group the page shows, a unit it can chart, and an id like the World Bank\'s', () => {
    expect(new Set(WB_SOCIETY.map((i) => i.id)).size).toBe(WB_SOCIETY.length);
    for (const i of WB_SOCIETY) {
      expect(SOCIETY_GROUPS as readonly string[], i.id).toContain(i.group);
      expect(INDICATOR_CHART[i.unit], i.id).toBeDefined();
      expect(i.id).toMatch(/^[A-Z0-9.]+$/);
    }
    // Good and bad are marked only where not in dispute.
    expect(WB_SOCIETY.filter((i) => i.better).map((i) => i.id).sort()).toEqual(['SE.ADT.LITR.ZS', 'SH.DYN.MORT', 'SH.H2O.BASW.ZS', 'SH.STA.BASS.ZS', 'SH.STA.MMRT']);
  });
  test('stored series are shown under today\'s wording, and a series no longer listed is dropped', () => {
    const stored = [
      { id: 'SH.STA.MMRT', label: 'An old label', unit: 'per-100k' as const, note: 'An old note', series: [{ year: 2023, value: 142 }] },
      { id: 'ST.INT.ARVL', label: 'Tourist arrivals', unit: 'people' as const, series: [{ year: 2020, value: 230000 }] },
      { id: 'SH.DYN.MORT', label: 'x', unit: 'per-1000' as const, series: [] },
    ];
    const got = withCurrentDefs(stored, WB_SOCIETY);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ id: 'SH.STA.MMRT', label: 'Women dying in pregnancy or childbirth', group: 'Health', better: 'lower', series: [{ year: 2023, value: 142 }] });
    expect(got[0].note).toMatch(/within 42 days/);
  });
  test('the wording keeps to the World Bank\'s definitions where a plain word would narrow them', () => {
    const note = (id: string) => WB_SOCIETY.find((i) => i.id === id)!.note;
    expect(note('SL.TLF.CACT.FE.ZS')).toMatch(/modelled ILO estimate/);
    expect(note('SM.POP.NETM')).toMatch(/projections for the latest years/);
    expect(INDICATOR_CHART['per-1000'].suffix).toBe('per 1,000 live births');
  });
  test('the new units read naturally, a net outflow with a true minus', () => {
    expect(formatIndicator('per-1000', 25.1)).toBe('25.1 per 1,000');
    expect(formatIndicator('per-100k', 142.4)).toBe('142 per 100,000');
    expect(formatIndicator('births', 1.961)).toBe('1.96 births');
    expect(formatIndicator('people', -364699)).toBe('−364,699');
    expect(formatIndicator('people', 1197191)).toBe('1,197,191');
    expect(formatIndicator('tonnes', 0.536)).toBe('0.54 tonnes');
  });
});
