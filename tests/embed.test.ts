import { describe, expect, test } from 'vitest';
import { EMBED_DEFAULT_CURRENCIES, embedCurrencies, embedHeight, embedSnippet, todayWidgetHtml } from '@/lib/embed';

const numbers = {
  forex: { date: '2026-12-12', rates: [
    { iso3: 'USD', name: 'U.S. Dollar', unit: 1, buy: 147.58, sell: 148.18 },
    { iso3: 'AED', name: 'UAE Dirham', unit: 1, buy: 40.18, sell: 40.35 },
    { iso3: 'JPY', name: 'Japanese Yen', unit: 10, buy: 9.15, sell: 9.19 },
    { iso3: 'GBP', name: 'UK Pound Sterling', unit: 1, buy: 191.4, sell: 192.15 },
  ] },
  gold: { fineGoldTola: 248400, silverTola: 3135 },
  kathmandu: null,
};
const NOW = new Date('2026-12-12T09:00:00Z');

describe('which currencies', () => {
  test('the ones asked for, in the order asked, known ones only, four at most', () => {
    expect(embedCurrencies('aed,usd')).toEqual(['AED', 'USD']);
    expect(embedCurrencies('USD,XXX,<script>,GBP,AED,JPY,EUR')).toEqual(['USD', 'GBP', 'AED', 'JPY']);
    expect(embedCurrencies('usd,USD')).toEqual(['USD']);
  });
  test('nothing asked, or nothing usable: the usual ones', () => {
    expect(embedCurrencies(null)).toEqual(EMBED_DEFAULT_CURRENCIES);
    expect(embedCurrencies('')).toEqual(EMBED_DEFAULT_CURRENCIES);
    expect(embedCurrencies('zzz')).toEqual(EMBED_DEFAULT_CURRENCIES);
  });
});

describe('the widget', () => {
  const html = todayWidgetHtml({ numbers, currencies: ['USD', 'JPY'], theme: 'light', now: NOW });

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
  test('says whose figures they are, for which day, and links back', () => {
    expect(html).toContain('Nepal Rastra Bank reference rates for 12 December 2026');
    expect(html).toContain('gold and silver from the dealers’ federation');
    expect(html).toContain('<a href="https://onnepal.com/data/forex" target="_blank" rel="noopener">OnNepal</a>');
    expect(html).toContain('Not an offer');
  });
  test('every link opens outside the frame', () => {
    const links = html.match(/<a [^>]*>/g) ?? [];
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(a).toMatch(/target="_blank" rel="noopener"/);
  });
  test('a dark version on request', () => {
    expect(html).toContain('<body class="light">');
    expect(todayWidgetHtml({ numbers, currencies: ['USD'], theme: 'dark', now: NOW })).toContain('<body class="dark">');
  });
  test('names from the feed are escaped', () => {
    const odd = { ...numbers, forex: { date: '2026-12-12', rates: [{ iso3: 'XAU', name: '<b>Gold & "co"</b>', unit: 1, buy: 1, sell: 2 }] } };
    const out = todayWidgetHtml({ numbers: odd, currencies: ['XAU'], theme: 'light', now: NOW });
    expect(out).toContain('&lt;b&gt;Gold &amp; &quot;co&quot;&lt;/b&gt;');
    expect(out).not.toContain('<b>Gold');
  });
  test('nothing stored: it says so, and still links back', () => {
    const empty = todayWidgetHtml({ numbers: null, currencies: ['USD'], theme: 'light', now: NOW });
    expect(empty).toContain('Today’s figures are not available just now.');
    expect(empty).toContain('https://onnepal.com');
    const noGold = todayWidgetHtml({ numbers: { ...numbers, gold: null }, currencies: ['USD'], theme: 'light', now: NOW });
    expect(noGold).not.toContain('Gold');
    expect(noGold).toContain('Nepal Rastra Bank reference rates');
    expect(noGold).not.toContain('dealers’ federation');
  });
  test('a currency asked for that the day\'s table lacks is left out, not shown empty', () => {
    const out = todayWidgetHtml({ numbers, currencies: ['USD', 'EUR'], theme: 'light', now: NOW });
    expect(out).not.toContain('Euro');
    expect(out).toContain('US dollar');
  });
});

describe('the code to paste', () => {
  test('an iframe with a title, sized to its rows', () => {
    expect(embedHeight(4, true)).toBeGreaterThan(embedHeight(2, true));
    expect(embedHeight(2, false)).toBeLessThan(embedHeight(2, true));
    const code = embedSnippet(['USD', 'AED'], 'light');
    expect(code).toBe(`<iframe src="https://onnepal.com/embed/today?currency=USD,AED" title="Nepal today: exchange rates and gold" width="320" height="${embedHeight(2, true)}" style="border:0;max-width:100%" loading="lazy"></iframe>`);
    expect(embedSnippet(EMBED_DEFAULT_CURRENCIES, 'dark')).toContain('src="https://onnepal.com/embed/today?theme=dark"');
  });
});
