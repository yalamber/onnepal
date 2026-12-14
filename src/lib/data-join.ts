/**
 * "Put your own data on the map" (/map-your-data): a researcher's table, one row per district, read in the
 * browser, matched to the 77 districts however the names are spelled, and drawn as a map of Nepal.
 * Nothing here is sent anywhere: the page runs these rules on the visitor's own machine.
 *
 * Pure and tested. Matching is the hard part, so it is careful: a name matches when, set aside case,
 * spaces, punctuation and the word "district" (or जिल्ला), it is one of the names the site keeps for a
 * district (the boundary files' spelling, Wikidata's, the common other spellings and the Nepali names in
 * `districts/news-names.json`). A name one letter off a long name is matched and marked as such; anything
 * further is left unmatched, with the nearest name suggested, never guessed. The bare names of the two
 * districts split in 2015 (Nawalparasi, Rukum) match neither half and say why.
 */
import DISTRICT_NAMES from './districts/news-names.json';

export type MatchHow = 'name' | 'close';
export interface DistrictMatch { slug: string; name: string; how: MatchHow }
export interface NoMatch { reason: 'unknown' | 'split' | 'empty' | 'total'; suggestion?: { slug: string; name: string } }

const NE_DIGITS = '०१२३४५६७८९';

/**
 * The name as compared: lower case, no spaces, punctuation or "district"; and Nepali written one way where
 * it is written two (ँ as ं; a half nasal before a consonant as ं, so कञ्चनपुर and कंचनपुर agree; a final ंग
 * as ङ, so मोरंग and मोरङ, ताप्लेजुङ्ग and ताप्लेजुङ agree).
 */
export function nameKey(s: string): string {
  return s.normalize('NFC').toLowerCase()
    .replace(/जिल्ला|district|jilla|zilla/g, '')
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .replace(/ँ/g, 'ं')
    .replace(/[ङञणनम]्(?=[क-ह])/g, 'ं')
    .replace(/ंग$/, 'ङ');
}

const BY_KEY = new Map<string, { slug: string; name: string }>();
for (const d of DISTRICT_NAMES.districts) {
  for (const n of [d.name, ...d.en, ...d.ne]) BY_KEY.set(nameKey(n), { slug: d.slug, name: d.name });
}
/** Other spellings seen in published tables, beyond those the news matcher keeps. */
const MORE: Record<string, string[]> = {
  tanahu: ['Tanahun'], kapilbastu: ['Kapilvastu'], dhanusha: ['Dhanusa', 'Dhanusa'], makawanpur: ['Makwanpur'],
  sindhupalchok: ['Sindhupalchowk', 'Sindhupalchock'], kabhrepalanchok: ['Kavrepalanchowk', 'Kabhre'], chitawan: ['Chitwan'],
  terhathum: ['Tehrathum'], sankhuwasabha: ['Sankhuwa Sabha'], okhaldhunga: ['Okhaldunga'], dadeldhura: ['Dadeldura'],
  'nawalparasi-east': ['Nawalparasi (East)', 'Nawalparasi (Bardaghat Susta East)', 'Nawalparasi E'],
  'nawalparasi-west': ['Nawalparasi (West)', 'Nawalparasi (Bardaghat Susta West)', 'Nawalparasi W'],
  'rukum-east': ['Rukum (East)', 'Rukum E', 'Purba Rukum'], 'rukum-west': ['Rukum (West)', 'Rukum W', 'Paschim Rukum'],
};
for (const [slug, names] of Object.entries(MORE)) {
  const d = DISTRICT_NAMES.districts.find((x) => x.slug === slug);
  if (d) for (const n of names) BY_KEY.set(nameKey(n), { slug, name: d.name });
}
const SPLIT = new Set(['nawalparasi', 'rukum', 'नवलपरासी', 'रुकुम']);
/** Rows a table adds that are not districts: totals, the country, the provinces. */
const NOT_DISTRICTS = new Set([
  'total', 'grandtotal', 'sum', 'nepal', 'nepaltotal', 'totalnepal', 'all', 'alldistricts', 'national', 'जम्मा', 'कुल', 'नेपाल', 'जम्मानेपाल',
  'kosi', 'sagarmatha', 'janakpur', 'narayani', 'bheri', 'seti', 'mahakali', 'mechi', 'dhaulagiri', 'rapti', 'kathmanduvalley', 'valley', 'काठमाडौंउपत्यका',
  'koshi', 'madhesh', 'madhesh', 'bagmati', 'gandaki', 'lumbini', 'karnali', 'sudurpashchim', 'sudurpaschim', 'farwestern',
  'province1', 'province2', 'province3', 'province4', 'province5', 'province6', 'province7',
  'कोशी', 'मधेश', 'बागमती', 'गण्डकी', 'लुम्बिनी', 'कर्णाली', 'सुदूरपश्चिम',
].map(nameKey));

function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** The district a name means, or why there is none. */
export function matchDistrict(raw: string): DistrictMatch | NoMatch {
  const key = nameKey(raw ?? '');
  if (!key) return { reason: 'empty' };
  const exact = BY_KEY.get(key);
  if (exact) return { ...exact, how: 'name' };
  if (SPLIT.has(key)) return { reason: 'split' };
  if (NOT_DISTRICTS.has(key) || /province|pradesh|प्रदेश/.test(key)) return { reason: 'total' };
  let best: { slug: string; name: string; d: number } | null = null;
  let rival = Infinity;
  for (const [k, d] of BY_KEY) {
    const dist = distance(key, k, 3);
    if (dist > 3) continue;
    if (!best || dist < best.d) { if (best && best.slug !== d.slug) rival = Math.min(rival, best.d); best = { ...d, d: dist }; }
    else if (d.slug !== best.slug) rival = Math.min(rival, dist);
  }
  // One letter off a long name ("Dhankutta") is taken, and marked, but only when no other district is nearly as
  // close ("Marang" is Manang or Morang), the name has no digit ("Kathmandu-1" is a constituency) and it is in
  // Latin letters: in Nepali one "letter" may be a vowel sign, and डोल्खा is Dolakha, not Dolpa.
  const latin = /^[a-z]+$/.test(key);
  if (best && best.d === 1 && key.length >= 6 && latin && rival > 2) return { slug: best.slug, name: best.name, how: 'close' };
  // A suggestion only where it is a near miss: two letters at most, and not for a short word.
  return best && best.d <= 2 && key.length >= 4 ? { reason: 'unknown', suggestion: { slug: best.slug, name: best.name } } : { reason: 'unknown' };
}

export const isMatch = (m: DistrictMatch | NoMatch): m is DistrictMatch => 'slug' in m;

// ---- reading a table -----------------------------------------------------------

/** Rows of cells from CSV or tab-separated text: quoted cells, doubled quotes, a byte-order mark and Windows line ends. */
export function parseTable(text: string): string[][] {
  const t = text.replace(/^﻿/, '');
  // The separator is the one used most in the first lines: a title line above a pasted table has a comma or two.
  const head = t.split(/\r?\n/, 6).join('\n');
  const count = (c: string) => head.split(c).length - 1;
  const sep = ['\t', ';', ','].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (ch === sep) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

/**
 * A number as tables write it: 1,234.5, 1,23,456 (lakhs), 12 345, Nepali digits, a trailing %; with `decimal`
 * ',' as many European spreadsheets write it (1.234,5). Commas or points that are not a valid grouping make it
 * null rather than a misread: a figure ten times too big is worse than none.
 */
export function parseNumber(s: string, decimal: '.' | ',' = '.'): number | null {
  let t = (s ?? '').trim().replace(/[०-९]/g, (d) => String(NE_DIGITS.indexOf(d))).replace(/[\s ]/g, '').replace(/%$/, '');
  const sign = /^[-+]/.test(t) ? t[0] : '';
  t = t.replace(/^[-+]/, '');
  const [group, dec] = decimal === ',' ? ['.', ','] : [',', '.'];
  const [whole, frac, extra] = t.split(dec);
  if (extra !== undefined || !whole && !frac) return null;
  if (whole.includes(group)) {
    // Thousands (1,234,567) or lakhs (12,34,567); nothing else.
    const g = group === ',' ? ',' : '\\.';
    if (!new RegExp(`^\\d{1,3}(${g}\\d{3})+$`).test(whole) && !new RegExp(`^\\d{1,2}(${g}\\d{2})*${g}\\d{3}$`).test(whole)) return null;
  }
  const plain = `${sign}${whole.split(group).join('') || '0'}${frac !== undefined ? `.${frac}` : ''}`;
  if (!/^[-+]?\d+(\.\d+)?$/.test(plain)) return null;
  const n = Number(plain);
  return Number.isFinite(n) ? n : null;
}

/** Whether a column writes decimals with a comma (12,5 or 1.234,5): a comma followed by one or two digits at the end. */
export function decimalMark(cells: string[]): '.' | ',' {
  return cells.some((c) => /^[-+]?\d{1,3}(\.\d{3})*,\d{1,2}%?$/.test(c.trim()) || /^[-+]?\d+,\d{1,2}%?$/.test(c.trim())) ? ',' : '.';
}

/** The column most of whose cells name a district, and the columns most of whose cells are numbers. */
export function guessColumns(rows: string[][]): { name: number; values: number[] } {
  const body = rows.slice(1);
  const width = Math.max(0, ...rows.map((r) => r.length));
  const share = (col: number, test: (s: string) => boolean) => body.filter((r) => test(r[col] ?? '')).length / Math.max(1, body.length);
  const num = (c: number) => { const mark = decimalMark(body.map((r) => r[c] ?? '')); return (v: string) => parseNumber(v, mark) !== null; };
  let name = 0;
  let bestShare = -1;
  for (let c = 0; c < width; c++) {
    const s = share(c, (v) => isMatch(matchDistrict(v)));
    if (s > bestShare) { bestShare = s; name = c; }
  }
  // A serial-number column (S.N., क्र.सं., or 1, 2, 3 … down the rows) is numbers, but not figures.
  const serial = (c: number) => /^(s\.?\s*n\.?|sn|sl\.?\s*no\.?|no\.?|#|क्र\.?\s*सं\.?|क्र\.?\s*स\.?|सि\.?\s*नं\.?)$/i.test((rows[0]?.[c] ?? '').trim())
    || (body.length > 2 && body.every((r, i) => parseNumber(r[c] ?? '') === i + 1));
  const values = Array.from({ length: width }, (_, c) => c)
    .filter((c) => c !== name && share(c, num(c)) >= 0.6 && !serial(c));
  return { name, values };
}

/** `line` counts from 1, the header included. */
export interface JoinedRow { slug: string; name: string; given: string; value: number; how: MatchHow; line: number }
export interface JoinResult {
  rows: JoinedRow[];
  /** Rows whose name matched no district, with why. */
  unmatched: Array<{ given: string; line: number } & NoMatch>;
  /** Districts named more than once: the first row is used. */
  repeated: string[];
  /** Rows with a district but no number. */
  noValue: Array<{ given: string; line: number }>;
  /** Rows that are a total, the country or a province: left out, and named. */
  totals: string[];
}

/** Each row's district and number. Lines count from 1, the header included, as a spreadsheet numbers them. */
export function joinTable(rows: string[][], nameCol: number, valueCol: number): JoinResult {
  const out: JoinResult = { rows: [], unmatched: [], repeated: [], noValue: [], totals: [] };
  const seen = new Set<string>();
  const mark = decimalMark(rows.slice(1).map((r) => r[valueCol] ?? ''));
  rows.slice(1).forEach((r, i) => {
    const given = r[nameCol] ?? '';
    const line = i + 2;
    const m = matchDistrict(given);
    if (!isMatch(m)) { if (m.reason === 'total') out.totals.push(given); else if (m.reason !== 'empty') out.unmatched.push({ given, line, ...m }); return; }
    const value = parseNumber(r[valueCol] ?? '', mark);
    if (value === null) { out.noValue.push({ given, line }); return; }
    if (seen.has(m.slug)) { out.repeated.push(m.name); return; }
    seen.add(m.slug);
    out.rows.push({ slug: m.slug, name: m.name, given, value, how: m.how, line });
  });
  return out;
}

// ---- colours -----------------------------------------------------------------

/** One hue, light to dark (the population layer's scale). Fewer classes take an even spread of it. */
const RAMP = ['#e3f0f1', '#b8dade', '#85c0c8', '#4b9fad', '#1b7589', '#0a4a5e'];
export const NO_DATA = '#ece9e2';

export function palette(k: number): string[] {
  if (k <= 1) return [RAMP[3]];
  if (k >= RAMP.length) return [...RAMP];
  return Array.from({ length: k }, (_, i) => RAMP[Math.round((i * (RAMP.length - 1)) / (k - 1))]);
}

export type BreakMethod = 'quantile' | 'equal';

/**
 * Upper bounds of each class but the last, from the values: equal counts of districts per class
 * (quantile) or equal widths. Repeated bounds are merged, so a class is never empty by construction.
 */
export function breaks(values: number[], k: number, method: BreakMethod): number[] {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length < 2 || k < 2) return [];
  const out: number[] = [];
  for (let i = 1; i < k; i++) {
    out.push(method === 'equal' ? v[0] + ((v[v.length - 1] - v[0]) * i) / k : v[Math.min(v.length - 1, Math.floor((v.length * i) / k))]);
  }
  return [...new Set(out)].filter((b) => b > v[0] && b <= v[v.length - 1]);
}

/** The class a value falls in: below the first bound is 0. */
export function classOf(value: number, bounds: number[]): number {
  const i = bounds.findIndex((b) => value < b);
  return i < 0 ? bounds.length : i;
}

/** Figures for a legend: two or three significant figures, grouped as English writes them. */
export function shortNumber(n: number): string {
  const a = Math.abs(n);
  const digits = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3;
  return n.toLocaleString('en-US', { maximumFractionDigits: digits });
}

/**
 * Legend labels for each class: "under 12", "12 to under 30", …, "300 and over". Bounds are written with as
 * many decimals as it takes for no two to read the same (10.04 and 10.08 are not both "10.1").
 */
export function classLabels(bounds: number[]): string[] {
  if (!bounds.length) return ['all values'];
  // At least two significant figures for the smallest bound (0.0012, not 0.001), then more until none read alike.
  const need = (b: number) => { const a = Math.abs(b); return a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : a > 0 ? Math.max(3, Math.ceil(-Math.log10(a)) + 1) : 0; };
  const base = Math.max(...bounds.map(need));
  let digits = base;
  const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: digits });
  while (digits < Math.max(base, 8) && new Set(bounds.map(fmt)).size < bounds.length) digits++;
  return [
    `under ${fmt(bounds[0])}`,
    ...bounds.slice(1).map((b, i) => `${fmt(bounds[i])} to under ${fmt(b)}`),
    `${fmt(bounds[bounds.length - 1])} and over`,
  ];
}

// ---- drawing -----------------------------------------------------------------

/** Nepal's box, [west, south, east, north], and a projection into a width: longitudes squeezed by cos(28.3°). */
export const NEPAL_BOX: [number, number, number, number] = [80.05, 26.34, 88.21, 30.45];
export function projector(width: number) {
  const [w, s, e, n] = NEPAL_BOX;
  const k = Math.cos((28.3 * Math.PI) / 180);
  const scale = width / ((e - w) * k);
  return {
    height: Math.round((n - s) * scale),
    at: (lon: number, lat: number): [number, number] => [+(((lon - w) * k) * scale).toFixed(1), +((n - lat) * scale).toFixed(1)],
  };
}

/** A CSV cell: quoted when needed, and with a leading apostrophe where a spreadsheet would run it as a formula. */
export function csvCell(v: string | number): string {
  let s = String(v);
  // A plain number (-0.5, +3) is left alone; anything else starting with these is a formula to a spreadsheet.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
