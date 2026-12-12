/**
 * "Nepal today" as a small page another site can show in a frame: the day's
 * exchange rates, gold and silver. Pure, and tested. The page is whole in
 * itself: no script, no fonts or images fetched, nothing of the site's own
 * frame, so it is safe to put anywhere and cannot break the page around it.
 * It always says whose figures they are and for which day, and links back;
 * figures read more than two days ago are not shown at all, since the page
 * sits on other people's sites under their name.
 */
import type { NepalNumbers } from './nepal-data';
import { bsToday } from './bs-date';
import { WEEKDAYS, kathmanduToday, weekdayOf } from './calendar/bs';
import { countdownLabel, getFestivalHint } from './festivals';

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
li span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
li b{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
small{font-size:12px;opacity:.65}
p{font-size:11.5px;line-height:1.45;opacity:.7;margin:10px 0 0}
a{color:inherit}
`.replace(/\n/g, '');

export interface WidgetInput {
  numbers: NepalNumbers | null;
  /** When the stored figures were read (ms). */
  fetchedAt: number | null;
  currencies: string[];
  theme: 'light' | 'dark';
  now: Date;
}

/** Figures read longer ago than this are not put on other people's sites. */
export const EMBED_MAX_AGE_MS = 48 * 3_600_000;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const validDay = (iso: unknown): iso is string => typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(`${iso}T00:00:00Z`));

/** The widget as a whole HTML page. */
export function todayWidgetHtml({ numbers, fetchedAt, currencies, theme, now }: WidgetInput): string {
  const fresh = finite(fetchedAt) && now.getTime() - fetchedAt <= EMBED_MAX_AGE_MS;
  const forex = fresh ? numbers?.forex ?? null : null;
  const gold = fresh ? numbers?.gold ?? null : null;
  const rates = Array.isArray(forex?.rates) ? forex.rates : [];

  const rateRows: string[] = [];
  for (const code of currencies) {
    const r = rates.find((x) => x && x.iso3 === code);
    if (!r || !finite(r.sell) || r.sell <= 0) continue;
    const name = esc(Object.hasOwn(NAMES, code) ? NAMES[code] : String(r.name ?? code));
    const unit = finite(r.unit) && r.unit > 1 ? ` <small>per ${Math.round(r.unit)}</small>` : '';
    rateRows.push(`<li><span>${name}${unit}</span><b>${rupees(r.sell, 2)}</b></li>`);
  }
  const hasGold = !!gold && finite(gold.fineGoldTola) && gold.fineGoldTola > 0;
  const hasSilver = !!gold && finite(gold.silverTola) && gold.silverTola > 0;
  const metalRows = [
    hasGold ? `<li><span>Gold <small>a tola</small></span><b>${rupees(gold!.fineGoldTola, 0)}</b></li>` : '',
    hasSilver ? `<li><span>Silver <small>a tola</small></span><b>${rupees(gold!.silverTola as number, 0)}</b></li>` : '',
  ].filter(Boolean);
  const rows = [...rateRows, ...metalRows];

  // Each figure with its own day: the rates carry theirs; the metals are dated by when they were read.
  const readOn = fresh ? new Date(fetchedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kathmandu' }) : '';
  const metals = hasGold && hasSilver ? 'gold and silver' : hasGold ? 'gold' : hasSilver ? 'silver' : '';
  const credit = [
    rateRows.length > 0 ? `Nepal Rastra Bank reference rates${validDay(forex?.date) ? ` for ${esc(longDay(forex!.date))}` : ''} (selling)` : '',
    metals ? `${metals} from the dealers’ federation, as read on ${esc(readOn)}` : '',
  ].filter(Boolean).join('; ');
  const body = rows.length > 0
    ? `<ul>${rows.join('')}</ul><p>${credit.charAt(0).toUpperCase()}${credit.slice(1)}. Not an offer: banks and shops set their own. From <a href="https://onnepal.com/data" target="_blank" rel="noopener">OnNepal</a>.</p>`
    : '<p>Today’s figures are not available just now. See <a href="https://onnepal.com" target="_blank" rel="noopener">OnNepal</a>.</p>';

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Nepal: exchange rates and gold</title><style>${CSS}</style></head><body class="${theme === 'dark' ? 'dark' : 'light'}"><h1>Nepal: exchange rates and gold</h1>${body}</body></html>`;
}

/**
 * A height that fits the rows without a scroll bar in a frame 280 pixels wide or more. A row is one
 * line whatever the width (a long name is cut short); the credit line is given room for six lines.
 */
export function embedHeight(currencies: number, withMetals: boolean): number {
  return 176 + (currencies + (withMetals ? 2 : 0)) * 36;
}

/** The code a site owner pastes. The frame is sandboxed: it may open its link in a new tab and nothing else. */
export function embedSnippet(currencies: string[], theme: 'light' | 'dark'): string {
  const usual = currencies.join(',') === EMBED_DEFAULT_CURRENCIES.join(',');
  const query = [usual ? '' : `currency=${currencies.join(',')}`, theme === 'dark' ? 'theme=dark' : ''].filter(Boolean).join('&');
  return `<iframe src="https://onnepal.com/embed/today${query ? `?${query}` : ''}" title="Nepal: exchange rates and gold" width="320" height="${embedHeight(currencies.length, true)}" style="border:0;max-width:100%" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>`;
}

// ---- Today's Nepali date -----------------------------------------------------

const DATE_CSS = '.d{font-size:26px;line-height:1.25;font-weight:600;margin:2px 0 4px}.s{font-size:14px;opacity:.85}.f{font-size:13px;margin:10px 0 0;opacity:.9}';

/** Seconds until the day changes in Nepal (UTC+5:45): a stored copy of the date must not outlive it. */
export function secondsToKathmanduMidnight(now: Date): number {
  const DAY = 86_400_000;
  const local = now.getTime() + (5 * 60 + 45) * 60_000;
  return Math.max(1, Math.ceil((DAY - (((local % DAY) + DAY) % DAY)) / 1000));
}

/**
 * Today's date in Nepal's calendar as a whole page for a frame: the Bikram
 * Sambat date in Nepali and in English, the weekday, the English date, and the
 * next festival if one is near. The day is Nepal's, whatever the reader's clock.
 */
export function dateWidgetHtml({ now, theme }: { now: Date; theme: 'light' | 'dark' }): string {
  const bs = bsToday(now);
  const ad = kathmanduToday(now);
  const weekday = WEEKDAYS[weekdayOf(ad)];
  const hint = getFestivalHint(now, 45);
  const festival = hint
    ? `<p class="f">${esc(hint.festival.name)} <span lang="ne">${esc(hint.festival.nepaliName)}</span>: ${esc(countdownLabel(hint).toLowerCase())}.</p>`
    : '';
  const body = bs
    ? `<div class="d" lang="ne">${esc(bs.np)}</div><div class="s">${esc(bs.en)} BS · ${esc(weekday.en)} <span lang="ne">${esc(weekday.ne)}</span></div><div class="s">${esc(longDay(ad))}</div>${festival}`
    : `<div class="s">${esc(longDay(ad))}</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Nepali date today</title><style>${CSS}${DATE_CSS}</style></head><body class="${theme === 'dark' ? 'dark' : 'light'}"><h1>Nepali date today</h1>${body}<p>Nepal’s calendar, from <a href="https://onnepal.com/calendar" target="_blank" rel="noopener">OnNepal</a>.</p></body></html>`;
}

/** Room for a festival line that wraps in a narrow place. */
export const EMBED_DATE_HEIGHT = 230;

/** The code to paste for the date. */
export function embedDateSnippet(theme: 'light' | 'dark'): string {
  return `<iframe src="https://onnepal.com/embed/date${theme === 'dark' ? '?theme=dark' : ''}" title="Nepali date today" width="320" height="${EMBED_DATE_HEIGHT}" style="border:0;max-width:100%" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>`;
}
