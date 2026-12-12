import { describe, expect, it } from 'vitest';
import {
  CURRENCY_PAGES, amountRows, changeOver, currencyBySlug, currencyPath, dateWords, isFlat, mergeDays, parseNrbDays,
  rateStats, rupeeRows, seriesOf, unitWords, withToday, type ForexDay,
} from '@/lib/forex-pages';
import { KEEP_CURRENCIES } from '@/lib/nepal-data';
import { CURRENCY_NE, currencySummaryNe } from '@/lib/nepali-summary';
import { DIASPORA_CITIES, countryCurrency } from '@/lib/nepal-cities';

const day = (date: string, usd: [number, number], extra: Record<string, [number, number]> = {}): ForexDay => ({ date, rates: { USD: usd, ...extra } });

describe('the currencies with a page', () => {
  it('are exactly the ones the site keeps from Nepal Rastra Bank, each with a Nepali name', () => {
    expect(CURRENCY_PAGES.map((c) => c.iso3).sort()).toEqual([...KEEP_CURRENCIES].sort());
    for (const c of CURRENCY_PAGES) {
      expect(CURRENCY_NE[c.iso3], c.iso3).toBeTruthy();
      expect(c.slug).toBe(c.iso3.toLowerCase());
    }
    expect(new Set(CURRENCY_PAGES.map((c) => c.slug)).size).toBe(CURRENCY_PAGES.length);
  });

  it('are found by address, in either case, and nothing else is', () => {
    expect(currencyBySlug('usd')?.iso3).toBe('USD');
    expect(currencyBySlug('USD')?.iso3).toBe('USD');
    expect(currencyBySlug('npr')).toBeNull();
    expect(currencyBySlug('constructor')).toBeNull();
    expect(currencyPath('QAR')).toBe('/data/forex/qar');
    expect(currencyPath('XYZ')).toBeNull();
  });

  it('cover every currency a city abroad converts in, and name only countries we have cities for', () => {
    const countries = new Set(DIASPORA_CITIES.map((c) => c.country));
    for (const country of countries) {
      const iso = countryCurrency(country);
      if (iso) expect(currencyPath(iso), `${country}: ${iso}`).not.toBeNull();
    }
    for (const c of CURRENCY_PAGES) for (const country of c.countries) expect(countryCurrency(country), `${c.iso3}: ${country}`).toBe(c.iso3);
  });
});

describe('unitWords', () => {
  it('says how much of the currency a rate is for', () => {
    expect(unitWords(currencyBySlug('usd')!, 1)).toBe('1 US dollar');
    expect(unitWords(currencyBySlug('jpy')!, 10)).toBe('10 Japanese yen');
    expect(unitWords(currencyBySlug('inr')!, 100)).toBe('100 Indian rupees');
    expect(unitWords(currencyBySlug('krw')!, 100)).toBe('100 South Korean won');
    expect(unitWords(currencyBySlug('usd')!, 1000)).toBe('1,000 US dollars');
  });
});

describe('parseNrbDays', () => {
  const answer = {
    data: {
      payload: [
        { date: '2026-12-11', rates: [
          { currency: { iso3: 'USD', name: 'U.S. Dollar', unit: 1 }, buy: '148.13', sell: '148.73' },
          { currency: { iso3: 'JPY', name: 'Japanese Yen', unit: 10 }, buy: '9.20', sell: '9.24' },
          { currency: { iso3: 'CNY', name: 'Chinese Yuan', unit: 1 }, buy: '20.5', sell: '20.6' },
        ] },
        { date: '2026-12-10', rates: [{ currency: { iso3: 'USD', name: 'U.S. Dollar', unit: 1 }, buy: '147.76', sell: '148.36' }] },
        { date: 'not a date', rates: [{ currency: { iso3: 'USD' }, buy: '1', sell: '1' }] },
        { date: '2026-12-09', rates: [{ currency: { iso3: 'USD' }, buy: 'abc', sell: '0' }] },
      ],
    },
    pagination: { page: 1, pages: 2 },
  };

  it('keeps the kept currencies of each day, oldest day first, and drops what it cannot read', () => {
    const { days, pages } = parseNrbDays(answer, KEEP_CURRENCIES);
    expect(days).toEqual([
      { date: '2026-12-10', rates: { USD: [147.76, 148.36] } },
      { date: '2026-12-11', rates: { USD: [148.13, 148.73], JPY: [9.2, 9.24] } },
    ]);
    expect(pages).toBe(2);
  });

  it('gives nothing for an answer of another shape, and never throws', () => {
    for (const bad of [null, undefined, 'x', 5, {}, { data: null }, { data: { payload: 'no' } }, { data: { payload: [null, 5, { date: '2026-12-10' }] } }]) {
      expect(parseNrbDays(bad, KEEP_CURRENCIES)).toEqual({ days: [], pages: 1 });
    }
  });
});

describe('mergeDays and withToday', () => {
  const stored = [day('2026-12-09', [147, 147.6]), day('2026-12-10', [147.5, 148.1], { EUR: [160, 160.6] })];

  it('adds new days, lets the newer answer correct a day, and keeps the order', () => {
    const merged = mergeDays(stored, [day('2026-12-10', [147.76, 148.36]), day('2026-12-11', [148.13, 148.73])]);
    expect(merged.map((d) => d.date)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11']);
    // The corrected day keeps a currency the newer answer did not carry.
    expect(merged[1].rates).toEqual({ USD: [147.76, 148.36], EUR: [160, 160.6] });
  });

  it('keeps only the latest days asked for', () => {
    expect(mergeDays(stored, [day('2026-12-11', [1, 1])], 2).map((d) => d.date)).toEqual(['2026-12-10', '2026-12-11']);
  });

  it('says whether anything changed, so an unchanged store is not rewritten', () => {
    expect(mergeDays(stored, [day('2026-12-10', [147.5, 148.1])])).toBe(stored);
    expect(mergeDays(stored, [])).toBe(stored);
  });

  it('lays today’s published rates over the stored days', () => {
    const today = { date: '2026-12-12', rates: [{ iso3: 'USD', name: 'U.S. Dollar', unit: 1, buy: 147.58, sell: 148.18 }] };
    const days = withToday(stored, today);
    expect(days.at(-1)).toEqual({ date: '2026-12-12', rates: { USD: [147.58, 148.18] } });
    expect(withToday(stored, null)).toBe(stored);
    expect(withToday([], today)).toHaveLength(1);
  });
});

describe('seriesOf, rateStats and changeOver', () => {
  const days = [
    day('2026-11-10', [146.0, 146.6]),
    day('2026-11-12', [149.0, 149.6]),
    day('2026-12-10', [147.76, 148.36]),
    day('2026-12-11', [148.13, 148.73], { INR: [160, 160.15] }),
    day('2026-12-12', [147.58, 148.18], { INR: [160, 160.15] }),
  ];

  it('gives one currency’s days, oldest first, skipping days without it', () => {
    expect(seriesOf(days, 'INR').map((p) => p.date)).toEqual(['2026-12-11', '2026-12-12']);
    expect(seriesOf(days, 'USD')).toHaveLength(5);
    expect(seriesOf(days, 'XYZ')).toEqual([]);
  });

  it('compares the latest rate with the day before, and finds the highest and lowest', () => {
    const s = rateStats(seriesOf(days, 'USD'))!;
    expect(s.latest.date).toBe('2026-12-12');
    expect(s.previous?.date).toBe('2026-12-11');
    expect(s.dayChange).toBeCloseTo(-0.55, 2);
    expect(s.high).toEqual({ date: '2026-11-12', buy: 149.0, sell: 149.6 });
    expect(s.low).toEqual({ date: '2026-11-10', buy: 146.0, sell: 146.6 });
    expect(s.from).toBe('2026-11-10');
    expect(s.days).toBe(5);
  });

  it('has no comparison with one day, and nothing at all with none', () => {
    const one = rateStats(seriesOf(days.slice(0, 1), 'USD'))!;
    expect(one.previous).toBeNull();
    expect(one.dayChange).toBeNull();
    expect(rateStats([])).toBeNull();
  });

  it('measures a change against the last rate published on or before that many days ago, and only if the days reach that far', () => {
    const usd = seriesOf(days, 'USD');
    const month = changeOver(usd, 30)!; // 12 Nov is 30 days before 12 Dec
    expect(month.since.date).toBe('2026-11-12');
    expect(month.change).toBeCloseTo(-1.42, 2);
    expect(month.pct).toBeCloseTo(-0.95, 2);
    expect(changeOver(usd, 31)!.since.date).toBe('2026-11-10'); // nothing on the 11th: the last one before it
    expect(changeOver(usd, 90)).toBeNull();
    expect(changeOver([], 30)).toBeNull();
  });

  it('knows a rate that has not moved', () => {
    expect(isFlat(seriesOf(days, 'INR'))).toBe(true);
    expect(isFlat(seriesOf(days, 'USD'))).toBe(false);
    expect(isFlat(seriesOf(days.slice(0, 1), 'USD'))).toBe(false); // one day shows nothing
  });
});

describe('amountRows and rupeeRows', () => {
  const usd = { buy: 147.58, sell: 148.18, unit: 1 };
  const jpy = { buy: 9.15, sell: 9.19, unit: 10 };

  it('turns round amounts into rupees at the buying rate', () => {
    const rows = amountRows(currencyBySlug('usd')!, usd);
    expect(rows[0]).toEqual({ amount: 1, npr: 147.58 });
    expect(rows.find((r) => r.amount === 1000)).toEqual({ amount: 1000, npr: 147580 });
    // Yen in amounts people hold, not one yen at a time.
    expect(amountRows(currencyBySlug('jpy')!, jpy)[0]).toEqual({ amount: 100, npr: 91.5 });
  });

  it('turns round rupee amounts into the currency at the selling rate', () => {
    const rows = rupeeRows(usd);
    expect(rows.find((r) => r.npr === 100000)).toEqual({ npr: 100000, amount: 674.85 });
    expect(rupeeRows(jpy).find((r) => r.npr === 1000)).toEqual({ npr: 1000, amount: 1088.14 });
  });

  it('gives nothing for a rate that is not a rate', () => {
    expect(amountRows(currencyBySlug('usd')!, { buy: 0, sell: 0, unit: 1 })).toEqual([]);
    expect(rupeeRows({ buy: 0, sell: 0, unit: 1 })).toEqual([]);
  });
});

describe('words', () => {
  it('writes a date in full', () => {
    expect(dateWords('2026-12-11')).toBe('11 December 2026');
    expect(dateWords('2026-12-11', false)).toBe('11 December');
    expect(dateWords('nonsense')).toBe('nonsense');
  });

  it('says the rate in Nepali, with the amount the rate is for', () => {
    expect(currencySummaryNe({ iso3: 'USD', unit: 1, buy: 147.58, sell: 148.18 })).toBe('नेपाल राष्ट्र बैंकले तोकेको आजको विनिमय दर: अमेरिकी डलर १ को खरिद दर रू १४७.५८ र बिक्री दर रू १४८.१८ छ।');
    expect(currencySummaryNe({ iso3: 'JPY', unit: 10, buy: 9.15, sell: 9.19 })).toContain('जापानी येन १० को खरिद दर रू ९.१५');
    expect(currencySummaryNe({ iso3: 'XYZ', unit: 1, buy: 1, sell: 1 })).toBeNull();
  });
});
