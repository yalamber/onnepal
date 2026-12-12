import { describe, expect, it } from 'vitest';
import {
  CURRENCY_PAGES, CURRENCY_UNITS, amountRows, backfillDue, changeOver, currencyBySlug, currencyPath, dateWords, isFlat, mergeDays, parseNrbDays,
  rateStats, rupeeRows, seriesOf, unitWords, withToday, type ForexDay,
} from '@/lib/forex-pages';
import { KEEP_CURRENCIES } from '@/lib/nepal-data';
import { CURRENCY_NE, currencySummaryNe } from '@/lib/nepali-summary';
import { DIASPORA_CITIES, countryCurrency } from '@/lib/nepal-cities';
import { matchEntries, moneyQuery, searchSite, siteEntries } from '@/lib/site-search';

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

  it('hold the amount the bank quotes each for, as its table of 12 December 2026 had them', () => {
    const quoted: Record<string, number> = { INR: 100, USD: 1, EUR: 1, GBP: 1, AUD: 1, CAD: 1, SGD: 1, JPY: 10, SAR: 1, QAR: 1, AED: 1, MYR: 1, KRW: 100, HKD: 1, KWD: 1, BHD: 1, OMR: 1 };
    expect(CURRENCY_UNITS).toEqual(quoted);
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

  it('reads the bank’s refusal (a 200 with no days) as no days', () => {
    expect(parseNrbDays({ status: { code: 400 }, errors: { validation: { per_page: ['The per page may not be greater than 100.'] } }, data: { payload: null }, pagination: null }, KEEP_CURRENCIES)).toEqual({ days: [], pages: 1 });
  });

  it('leaves out a rate quoted for another amount than the one held for the currency', () => {
    const odd = { data: { payload: [{ date: '2026-12-11', rates: [
      { currency: { iso3: 'JPY', unit: 100 }, buy: '92.0', sell: '92.4' }, // yen are held per 10
      { currency: { iso3: 'USD', unit: 1 }, buy: '148.13', sell: '148.73' },
    ] }] } };
    expect(parseNrbDays(odd, KEEP_CURRENCIES).days).toEqual([{ date: '2026-12-11', rates: { USD: [148.13, 148.73] } }]);
    expect(withToday([], { date: '2026-12-12', rates: [{ iso3: 'JPY', unit: 100, buy: 92, sell: 92.4 }, { iso3: 'USD', unit: 1, buy: 147.58, sell: 148.18 }] })).toEqual([{ date: '2026-12-12', rates: { USD: [147.58, 148.18] } }]);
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

  it('takes days in any order, and the same day twice', () => {
    const merged = mergeDays([], [day('2026-12-11', [3, 3]), day('2026-12-09', [1, 1]), day('2026-12-10', [2, 2]), day('2026-12-09', [1.5, 1.5])]);
    expect(merged.map((d) => [d.date, d.rates.USD[0]])).toEqual([['2026-12-09', 1.5], ['2026-12-10', 2], ['2026-12-11', 3]]);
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

  it('does not measure across a hole in the days kept', () => {
    const holed = [{ date: '2026-09-01', buy: 150, sell: 150.6 }, { date: '2026-12-11', buy: 148, sell: 148.6 }, { date: '2026-12-12', buy: 147, sell: 147.6 }];
    expect(changeOver(holed, 30)).toBeNull(); // 1 September is not "30 days ago"
    const near = [{ date: '2026-11-08', buy: 150, sell: 150.6 }, { date: '2026-12-12', buy: 147, sell: 147.6 }];
    expect(changeOver(near, 30)!.since.date).toBe('2026-11-08'); // four days before the cut: the last rate published by then
  });

  it('knows a rate that has not moved', () => {
    expect(isFlat(seriesOf(days, 'INR'))).toBe(true);
    expect(isFlat(seriesOf(days, 'USD'))).toBe(false);
    expect(isFlat(seriesOf(days.slice(0, 1), 'USD'))).toBe(false); // one day shows nothing
  });
});

describe('backfillDue', () => {
  const H = 3_600_000;
  const now = Date.parse('2026-12-12T10:00:00Z');

  it('asks the bank for its record when it never has, and then once a day', () => {
    expect(backfillDue({ backfilledAt: null, triedAt: null }, now, true)).toBe(true);
    expect(backfillDue({ backfilledAt: now - 2 * H, triedAt: now - 2 * H }, now, true)).toBe(false);
    expect(backfillDue({ backfilledAt: now - 24 * H, triedAt: now - 24 * H }, now, true)).toBe(true);
    // A cron that fires a few minutes early still counts.
    expect(backfillDue({ backfilledAt: now - 24 * H + 120_000, triedAt: now - 24 * H + 120_000 }, now, true)).toBe(true);
  });

  it('waits an hour after a try that got nothing', () => {
    expect(backfillDue({ backfilledAt: null, triedAt: now - 20 * 60_000 }, now, true)).toBe(false);
    expect(backfillDue({ backfilledAt: null, triedAt: now - 40 * 60_000 }, now, true)).toBe(false);
    expect(backfillDue({ backfilledAt: null, triedAt: now - 60 * 60_000 }, now, true)).toBe(true);
    expect(backfillDue({ backfilledAt: now - 30 * H, triedAt: now - 10 * 60_000 }, now, true)).toBe(false);
  });

  it('does not ask in a run where the bank has just failed to give today’s rates', () => {
    expect(backfillDue({ backfilledAt: null, triedAt: null }, now, false)).toBe(false);
  });
});

describe('in the site search', () => {
  const first = (q: string) => searchSite(q)[0]?.href;
  const hrefs = (q: string) => searchSite(q).map((e) => e.href);

  it('finds a currency by its code, its name, its country and in Nepali', () => {
    expect(first('usd')).toBe('/data/forex/usd');
    expect(first('riyal')).toMatch(/^\/data\/forex\/(sar|qar)$/);
    expect(hrefs('canada')).toContain('/data/forex/cad');
    expect(hrefs('portugal')).toContain('/data/forex/eur');
    expect(hrefs('अमेरिकी डलर')).toContain('/data/forex/usd');
  });

  it('answers a question about a rate with the currency it names', () => {
    expect(moneyQuery('100 usd to npr')).toBe('usd');
    expect(moneyQuery('qatar riyal rate today')).toBe('qatar riyal');
    expect(moneyQuery('pokhara')).toBeNull();
    expect(moneyQuery('nepali rupee')).toBeNull();
    expect(first('100 usd to npr')).toBe('/data/forex/usd');
    expect(first('dollar to npr')).toBe('/data/forex/usd');
    expect(first('qatar riyal rate today')).toBe('/data/forex/qar');
  });

  it('does not crowd out everything else for the words every currency page shares', () => {
    for (const q of ['nepali', 'rupee', 'npr', 'rate']) {
      const n = hrefs(q).filter((h) => /^\/data\/forex\/[a-z]{3}$/.test(h)).length;
      expect(n, q).toBeLessThanOrEqual(1);
    }
  });

  it('puts a place before a currency that starts the same way, and the city before its currency', () => {
    expect(first('sa')).not.toMatch(/^\/data\/forex\//);
    expect(first('in')).not.toMatch(/^\/data\/forex\//);
    expect(first('dubai')).toBe('/city/dubai');
    expect(first('singapore')).toBe('/city/singapore');
    expect(matchEntries(siteEntries(), 'om', 3)[0].href).not.toBe('/data/forex/omr');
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
