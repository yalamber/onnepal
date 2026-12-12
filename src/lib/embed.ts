/**
 * "Nepal today" as a small page another site can show in a frame: the day's
 * exchange rates, gold and silver. Pure, and tested. The page is whole in
 * itself: no script, no fonts or images fetched, nothing of the site's own
 * frame, so it is safe to put anywhere and cannot break the page around it.
 * It always says whose figures they are and for which day, and links back.
 */
import type { NepalNumbers } from './nepal-data';

/** The currencies a widget can show, with the names the site uses for them. */
const NAMES: Record<string, string> = {
  USD: 'US dollar', GBP: 'UK pound', EUR: 'Euro', AUD: 'Australian dollar', CAD: 'Canadian dollar', AED: 'UAE dirham', SAR: 'Saudi riyal',
  QAR: 'Qatari riyal', KWD: 'Kuwaiti dinar', OMR: 'Omani rial', BHD: 'Bahraini dinar', SGD: 'Singapore dollar', HKD: 'Hong Kong dollar',
  KRW: 'South Korean won', JPY: 'Japanese yen', MYR: 'Malaysian ringgit', INR: 'Indian rupee',
};
export const EMBED_CURRENCIES = Object.keys(NAMES);
export const EMBED_DEFAULT_CURRENCIES = ['USD', 'AED', 'QAR', 'MYR'];
const MOST = 4;

/** The currencies asked for in `?currency=USD,AED`: known codes, in the order asked, four at most; the usual ones otherwise. */
export function embedCurrencies(param: string | null | undefined): string[] {
  const asked = [...new Set((param ?? '').split(',').map((c) => c.trim().toUpperCase()).filter((c) => Object.hasOwn(NAMES, c)))].slice(0, MOST);
  return asked.length > 0 ? asked : EMBED_DEFAULT_CURRENCIES;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rupees = (n: number, decimals: number) => `रू ${n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
const longDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const CSS = `
*{box-sizing:border-box}html,body{margin:0}
body{font:15px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans Devanagari",sans-serif;padding:14px 16px}
body.light{background:#fbfaf7;color:#1c1b19}body.dark{background:#161614;color:#f1efe9}
h1{font-size:15px;font-weight:600;margin:0 0 8px}
ul{list-style:none;margin:0;padding:0}
li{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-top:1px solid rgba(128,128,128,.25)}
li b{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
small{font-size:12px;opacity:.65}
p{font-size:11.5px;line-height:1.45;opacity:.7;margin:10px 0 0}
a{color:inherit}
`.replace(/\n/g, '');

export interface WidgetInput {
  numbers: NepalNumbers | null;
  currencies: string[];
  theme: 'light' | 'dark';
  now: Date;
}

/** The widget as a whole HTML page. */
export function todayWidgetHtml({ numbers, currencies, theme, now }: WidgetInput): string {
  const forex = numbers?.forex ?? null;
  const gold = numbers?.gold ?? null;
  const rows: string[] = [];
  for (const code of currencies) {
    const r = forex?.rates.find((x) => x.iso3 === code);
    if (!r || !Number.isFinite(r.sell)) continue;
    const name = esc(Object.hasOwn(NAMES, code) ? NAMES[code] : r.name);
    rows.push(`<li><span>${name}${r.unit > 1 ? ` <small>per ${r.unit}</small>` : ''}</span><b>${rupees(r.sell, 2)}</b></li>`);
  }
  if (gold && Number.isFinite(gold.fineGoldTola)) rows.push(`<li><span>Gold <small>a tola</small></span><b>${rupees(gold.fineGoldTola, 0)}</b></li>`);
  if (gold?.silverTola != null && Number.isFinite(gold.silverTola)) rows.push(`<li><span>Silver <small>a tola</small></span><b>${rupees(gold.silverTola, 0)}</b></li>`);

  const today = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kathmandu' });
  const hasRates = rows.some((r) => !r.includes('a tola'));
  const credit = [
    hasRates && forex ? `Nepal Rastra Bank reference rates for ${esc(longDay(forex.date))} (selling)` : '',
    gold ? 'gold and silver from the dealers’ federation' : '',
  ].filter(Boolean).join('; ');
  const body = rows.length > 0
    ? `<ul>${rows.join('')}</ul><p>${credit.charAt(0).toUpperCase()}${credit.slice(1)}. Not an offer: banks and shops set their own. From <a href="https://onnepal.com/data/forex" target="_blank" rel="noopener">OnNepal</a>.</p>`
    : '<p>Today’s figures are not available just now. See <a href="https://onnepal.com" target="_blank" rel="noopener">OnNepal</a>.</p>';

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Nepal today: exchange rates and gold</title><style>${CSS}</style></head><body class="${theme}"><h1>Nepal today <small>${esc(today)}</small></h1>${body}</body></html>`;
}

/** A height that fits the rows without a scroll bar. */
export function embedHeight(currencies: number, withMetals: boolean): number {
  // The heading, the padding and a credit line that wraps to four lines in a 320-pixel frame, then a row each.
  return 150 + (currencies + (withMetals ? 2 : 0)) * 36;
}

/** The code a site owner pastes. */
export function embedSnippet(currencies: string[], theme: 'light' | 'dark'): string {
  const usual = currencies.join(',') === EMBED_DEFAULT_CURRENCIES.join(',');
  const query = [usual ? '' : `currency=${currencies.join(',')}`, theme === 'dark' ? 'theme=dark' : ''].filter(Boolean).join('&');
  return `<iframe src="https://onnepal.com/embed/today${query ? `?${query}` : ''}" title="Nepal today: exchange rates and gold" width="320" height="${embedHeight(currencies.length, true)}" style="border:0;max-width:100%" loading="lazy"></iframe>`;
}
