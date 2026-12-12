import { describe, expect, test } from 'vitest';
import { EMBED_DATE_HEIGHT, EMBED_DEFAULT_CURRENCIES, EMBED_MAX_AGE_MS, dateWidgetHtml, embedCurrencies, embedDateSnippet, embedHeight, embedSnippet, secondsToKathmanduMidnight, todayWidgetHtml } from '@/lib/embed';

const numbers = {
  forex: { date: '2026-12-12', rates: [
    { iso3: 'USD', name: 'U.S. Dollar', unit: 1, buy: 147.58, sell: 148.18 },
    { iso3: 'AED', name: 'UAE Dirham', unit: 1, buy: 40.18, sell: 40.35 },
    { iso3: 'JPY', name: 'Japanese Yen', unit: 10, buy: 9.15, sell: 9.19 },
    { iso3: 'GBP', name: 'UK Pound Sterling', unit: 1, buy: 191.4, sell: 192.15 },
  ] },
  gold: { fineGoldTola: 248400, silverTola: 3135 as number | null },
  kathmandu: null,
};
// Evening in Nepal on the 12th, and the 12th still in UTC: 19:00Z would already be the 13th in Nepal.
const NOW = new Date('2026-12-12T13:00:00Z');
const READ = Date.parse('2026-12-12T06:00:00Z');
const widget = (over: Partial<Parameters<typeof todayWidgetHtml>[0]> = {}) => todayWidgetHtml({ numbers, fetchedAt: READ, currencies: ['USD', 'JPY'], theme: 'light', now: NOW, ...over });

describe('which currencies', () => {
  test('the ones asked for, in the order asked, known ones only, four at most', () => {
    expect(embedCurrencies('aed,usd')).toEqual(['AED', 'USD']);
    expect(embedCurrencies('USD,XXX,<script>,GBP,AED,JPY,EUR')).toEqual(['USD', 'GBP', 'AED', 'JPY']);
    expect(embedCurrencies('usd,USD')).toEqual(['USD']);
    expect(embedCurrencies('__proto__,constructor,USD')).toEqual(['USD']);
  });
  test('nothing asked, or nothing usable: the usual ones', () => {
    expect(embedCurrencies(null)).toEqual(EMBED_DEFAULT_CURRENCIES);
    expect(embedCurrencies('')).toEqual(EMBED_DEFAULT_CURRENCIES);
    expect(embedCurrencies('zzz')).toEqual(EMBED_DEFAULT_CURRENCIES);
  });
});

describe('the widget', () => {
  const html = widget();

  test('is a whole page of its own, with no script and nothing loaded from elsewhere', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="en">');
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<link[^>]+href=/i);
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/url\(/i);
  });
  test('the rates asked for, at the selling rate, with the unit where it is not one', () => {
    expect(html).toContain('US dollar');
    expect(html).toContain('रू 148.18');
    expect(html).toContain('Japanese yen <small>per 10</small>');
    expect(html).toContain('रू 9.19');
    expect(html).not.toContain('UAE');
  });
  test('gold and silver a tola', () => {
    expect(html).toContain('रू 2,48,400');
    expect(html).toContain('रू 3,135');
  });
  test('the heading claims no day: each figure carries its own', () => {
    expect(html).toContain('<h1>Nepal: exchange rates and gold</h1>');
    expect(html).toContain('Nepal Rastra Bank reference rates for 12 December 2026 (selling)');
    expect(html).toContain('gold and silver from the dealers’ federation, as read on 12 December 2026');
    expect(html).toContain('Not an offer');
    expect(html).toContain('<a href="https://onnepal.com/data" target="_blank" rel="noopener">OnNepal</a>');
  });
  test('rates for an earlier day say that day, and the metals the day they were read, in Nepal\'s calendar', () => {
    const older = widget({ numbers: { ...numbers, forex: { ...numbers.forex, date: '2026-12-11' } }, fetchedAt: Date.parse('2026-12-11T19:30:00Z') });
    expect(older).toContain('reference rates for 11 December 2026 (selling)');
    // 19:30 UTC on the 11th is already the 12th in Nepal.
    expect(older).toContain('as read on 12 December 2026');
  });
  test('figures read more than two days ago are not shown on other people\'s sites', () => {
    const stale = widget({ fetchedAt: NOW.getTime() - EMBED_MAX_AGE_MS - 60_000 });
    expect(stale).toContain('Today’s figures are not available just now.');
    expect(stale).not.toContain('148.18');
    expect(stale).not.toContain('2,48,400');
    expect(widget({ fetchedAt: NOW.getTime() - EMBED_MAX_AGE_MS + 60_000 })).toContain('148.18');
    expect(widget({ fetchedAt: null })).toContain('not available just now');
  });
  test('the credit names only what is shown', () => {
    const noSilver = widget({ numbers: { ...numbers, gold: { fineGoldTola: 248400, silverTola: null } } });
    expect(noSilver).toContain('; gold from the dealers’ federation');
    expect(noSilver).not.toContain('gold and silver');
    expect(noSilver).not.toContain('Silver');
    const noGold = widget({ numbers: { ...numbers, gold: null } });
    expect(noGold).not.toContain('<span>Gold');
    expect(noGold).toContain('Nepal Rastra Bank reference rates');
    expect(noGold).not.toContain('dealers’ federation');
    const badGold = widget({ numbers: { ...numbers, gold: { fineGoldTola: NaN, silverTola: null } } });
    expect(badGold).not.toContain('dealers’ federation');
    const metalsOnly = widget({ currencies: ['EUR'] });
    expect(metalsOnly).not.toContain('Nepal Rastra Bank');
    expect(metalsOnly).toContain('Gold and silver from the dealers’ federation');
  });
  test('every link opens outside the frame', () => {
    const links = html.match(/<a [^>]*>/g) ?? [];
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(a).toMatch(/target="_blank" rel="noopener"/);
  });
  test('a dark version on request, and nothing else as a class', () => {
    expect(html).toContain('<body class="light">');
    expect(widget({ theme: 'dark' })).toContain('<body class="dark">');
    expect(widget({ theme: '"><script>' as never })).toContain('<body class="light">');
  });
  test('names from the feed are escaped', () => {
    const odd = { ...numbers, forex: { date: '2026-12-12', rates: [{ iso3: 'XAU', name: '<b>Gold & "co"</b>', unit: 1, buy: 1, sell: 2 }] } };
    const out = widget({ numbers: odd, currencies: ['XAU'] });
    expect(out).toContain('&lt;b&gt;Gold &amp; &quot;co&quot;&lt;/b&gt;');
    expect(out).not.toContain('<b>Gold');
  });
  test('stored figures in a shape nobody expected do not break it', () => {
    const noRates = widget({ numbers: { ...numbers, forex: { date: '2026-12-12' } as never } });
    expect(noRates).toContain('Gold');
    expect(noRates).not.toContain('Nepal Rastra Bank');
    const badDay = widget({ numbers: { ...numbers, forex: { ...numbers.forex, date: 'soon' } } });
    expect(badDay).toContain('Nepal Rastra Bank reference rates (selling)');
    expect(badDay).not.toContain('Invalid Date');
    const badRows = widget({ numbers: { ...numbers, forex: { date: '2026-12-12', rates: [null, { iso3: 'USD', name: 'x', unit: '10"><i>', buy: 1, sell: 'abc' }, { iso3: 'JPY', name: 'y', unit: 0, buy: 9, sell: 9.19 }] as never } } });
    expect(badRows).not.toContain('US dollar');
    expect(badRows).not.toContain('<i>');
    expect(badRows).toContain('<span>Japanese yen</span>');
  });
  test('nothing stored: it says so, and still links back', () => {
    const empty = widget({ numbers: null });
    expect(empty).toContain('Today’s figures are not available just now.');
    expect(empty).toContain('https://onnepal.com');
  });
  test('a currency asked for that the day\'s table lacks is left out, not shown empty', () => {
    const out = widget({ currencies: ['USD', 'EUR'] });
    expect(out).not.toContain('Euro');
    expect(out).toContain('US dollar');
  });
  test('a row is one line at any width: a long name is cut short, not wrapped', () => {
    expect(html).toContain('li span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}');
  });
});

describe('the code to paste', () => {
  test('an iframe with a title, sized to its rows, that may open its link and nothing else', () => {
    // 176 for the heading, padding and six lines of credit; 36 a row.
    expect(embedHeight(4, true)).toBe(176 + 6 * 36);
    expect(embedHeight(1, false)).toBe(176 + 36);
    const code = embedSnippet(['USD', 'AED'], 'light');
    expect(code).toBe(`<iframe src="https://onnepal.com/embed/today?currency=USD,AED" title="Nepal: exchange rates and gold" width="320" height="${embedHeight(2, true)}" style="border:0;max-width:100%" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>`);
    expect(embedSnippet(EMBED_DEFAULT_CURRENCIES, 'dark')).toContain('src="https://onnepal.com/embed/today?theme=dark"');
  });
});

describe('the Nepali date widget', () => {
  // 12 December 2026 is 26 Mangsir 2083, a Saturday.
  const noon = new Date('2026-12-12T06:15:00Z');
  const html = dateWidgetHtml({ now: noon, theme: 'light' });

  test('today in Nepal\'s calendar, in Nepali and in English, with the weekday and the English date', () => {
    expect(html).toContain('<div class="d" lang="ne">मंसिर २६, २०८३</div>');
    expect(html).toContain('Mangsir 26, 2083 BS · Saturday');
    expect(html).toContain('12 December 2026');
  });
  test('the day is Nepal\'s: it changes at 18:15 UTC, not at midnight UTC', () => {
    expect(dateWidgetHtml({ now: new Date('2026-12-12T18:10:00Z'), theme: 'light' })).toContain('Mangsir 26, 2083');
    const after = dateWidgetHtml({ now: new Date('2026-12-12T18:20:00Z'), theme: 'light' });
    expect(after).toContain('Mangsir 27, 2083 BS · Sunday');
    expect(after).toContain('13 December 2026');
  });
  test('a festival that is near is named with its countdown; none is named when none is near', () => {
    expect(html).toMatch(/<p class="f">[^<]+ <span lang="ne">[^<]+<\/span>: (in \d+ days|today|tomorrow|happening now)\.<\/p>/);
  });
  test('whole in itself, like the other widget: no script, nothing loaded, links opening outside', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toMatch(/<script|<img|<link[^>]+href=|url\(/i);
    for (const a of html.match(/<a [^>]*>/g) ?? []) expect(a).toMatch(/target="_blank" rel="noopener"/);
    expect(html).toContain('<a href="https://onnepal.com/calendar"');
    expect(dateWidgetHtml({ now: noon, theme: 'dark' })).toContain('<body class="dark">');
    expect(dateWidgetHtml({ now: noon, theme: 'x"' as never })).toContain('<body class="light">');
  });
  test('past the end of the calendar\'s table it gives the English date only, not a wrong Nepali one', () => {
    const far = dateWidgetHtml({ now: new Date('2040-01-01T06:00:00Z'), theme: 'light' });
    expect(far).not.toContain('class="d"');
    expect(far).toContain('1 January 2040');
  });
  test('a stored copy must not outlive the day: seconds to midnight in Nepal', () => {
    expect(secondsToKathmanduMidnight(new Date('2026-12-12T18:14:00Z'))).toBe(60);
    expect(secondsToKathmanduMidnight(new Date('2026-12-12T18:15:00Z'))).toBe(86400);
    expect(secondsToKathmanduMidnight(new Date('2026-12-12T06:15:00Z'))).toBe(12 * 3600);
  });
  test('the code to paste', () => {
    expect(embedDateSnippet('light')).toBe(`<iframe src="https://onnepal.com/embed/date" title="Nepali date today" width="320" height="${EMBED_DATE_HEIGHT}" style="border:0;max-width:100%" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>`);
    expect(embedDateSnippet('dark')).toContain('/embed/date?theme=dark"');
  });
});
