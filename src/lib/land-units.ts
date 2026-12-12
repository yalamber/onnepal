/**
 * Nepal's land units: ropani, aana, paisa and daam in the hills, bigha,
 * kattha and dhur in the Tarai, against square feet and square metres. Pure,
 * and tested.
 *
 * The units are fixed in feet: a ropani is 74 feet by 74 feet (5,476 square
 * feet), a bigha 72,900 square feet, and the smaller ones divide those
 * exactly. Everything here is worked out from square feet, so nothing drifts.
 * The metric figures in common use are rounded copies, which is why a ropani
 * is quoted as 508.72 m² in some places and 508.74 in others: 5,476 square
 * feet is 508.737 m².
 */
export const SQM_PER_SQFT = 0.09290304;

export type LandSystem = 'hill' | 'tarai' | 'other';
export interface LandUnitDef {
  key: string;
  /** As written after a number: "4 aana", "1,500 square feet". */
  name: string;
  ne: string | null;
  sqft: number;
  system: LandSystem;
}

export const LAND_UNITS: LandUnitDef[] = [
  { key: 'ropani', name: 'ropani', ne: 'रोपनी', sqft: 5476, system: 'hill' },
  { key: 'aana', name: 'aana', ne: 'आना', sqft: 342.25, system: 'hill' },
  { key: 'paisa', name: 'paisa', ne: 'पैसा', sqft: 85.5625, system: 'hill' },
  { key: 'daam', name: 'daam', ne: 'दाम', sqft: 21.390625, system: 'hill' },
  { key: 'bigha', name: 'bigha', ne: 'बिघा', sqft: 72900, system: 'tarai' },
  { key: 'kattha', name: 'kattha', ne: 'कट्ठा', sqft: 3645, system: 'tarai' },
  { key: 'dhur', name: 'dhur', ne: 'धुर', sqft: 182.25, system: 'tarai' },
  { key: 'sqft', name: 'square feet', ne: null, sqft: 1, system: 'other' },
  { key: 'sqm', name: 'square metres', ne: null, sqft: 1 / SQM_PER_SQFT, system: 'other' },
  { key: 'acre', name: 'acres', ne: null, sqft: 43560, system: 'other' },
  { key: 'hectare', name: 'hectares', ne: null, sqft: 10000 / SQM_PER_SQFT, system: 'other' },
];

export const LAND_NOTE = 'Worked out from the units\' sizes in feet: a ropani is 74 feet by 74 feet (5,476 square feet), a bigha is 72,900 square feet, and the smaller units divide those exactly. Metric figures in common use are rounded, so a ropani is quoted as 508.72 or 508.74 m² in different places; here it is 508.74. For a sale or a loan, the area that counts is the one on the land ownership certificate (lalpurja) and in the survey office\'s record.';

/** Nepal is about 147,500 km²: nothing larger is an area of land here. */
const LARGEST_SQFT = 1.6e12;

const unit = (key: string): LandUnitDef | undefined => LAND_UNITS.find((u) => u.key === key);

export function toSqFt(amount: number, from: string): number | null {
  const u = unit(from);
  return u && Number.isFinite(amount) && amount >= 0 ? amount * u.sqft : null;
}

export function convertLand(amount: number, from: string, to: string): number | null {
  const sqft = toSqFt(amount, from);
  const u = unit(to);
  return sqft == null || !u ? null : sqft / u.sqft;
}

/** A figure with no more decimals than mean anything: 5,476 · 508.74 · 13.3126 · 0.0000012. */
export function formatAmount(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 100) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (abs >= 0.01) return n.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return n.toLocaleString('en-US', { maximumSignificantDigits: 2, maximumFractionDigits: 20 });
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * An area as a hill land paper writes it. The smallest unit is rounded to
 * two decimals first and the whole units taken from that, so a hair under an
 * aana is "0-1-0-0", never "0-0-3-4".
 */
export function hillParts(sqft: number): { ropani: number; aana: number; paisa: number; daam: number } {
  let daam = round2(sqft / 21.390625);
  const ropani = Math.floor(daam / 256); daam = round2(daam - ropani * 256);
  const aana = Math.floor(daam / 16); daam = round2(daam - aana * 16);
  const paisa = Math.floor(daam / 4); daam = round2(daam - paisa * 4);
  return { ropani, aana, paisa, daam };
}

/** An area as a Tarai land paper writes it. */
export function teraiParts(sqft: number): { bigha: number; kattha: number; dhur: number } {
  let dhur = round2(sqft / 182.25);
  const bigha = Math.floor(dhur / 400); dhur = round2(dhur - bigha * 400);
  const kattha = Math.floor(dhur / 20); dhur = round2(dhur - kattha * 20);
  return { bigha, kattha, dhur };
}

/** "1-2-3-1.5": ropani-aana-paisa-daam. */
export function writtenHill(sqft: number): string {
  const p = hillParts(sqft);
  return `${p.ropani}-${p.aana}-${p.paisa}-${p.daam}`;
}

/** "1-5-10.25": bigha-kattha-dhur. */
export function writtenTerai(sqft: number): string {
  const p = teraiParts(sqft);
  return `${p.bigha}-${p.kattha}-${p.dhur}`;
}

export interface LandQuery { amount?: string; unit?: string; r?: string; a?: string; p?: string; d?: string; b?: string; k?: string; dh?: string }
export type LandAnswer = { ok: true; sqft: number; asked: string } | { ok: false; error: string };

const NOT_A_NUMBER = 'Type the area as a number, such as 4 or 2.5.';
const TOO_LARGE = 'That is larger than Nepal. Type a smaller area.';

/** A typed figure: digits with grouping commas and one decimal point. A blank is zero where `blankIsZero`. */
function figure(text: string | undefined, blankIsZero: boolean): number | null {
  const t = (text ?? '').replace(/[\s,]/g, '');
  if (t === '') return blankIsZero ? 0 : null;
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const has = (...values: Array<string | undefined>) => values.some((v) => v != null && v.trim() !== '');

/** What the page was asked, as an area in square feet: a land paper's parts, or an amount and a unit; one ropani when nothing is asked. */
export function readLandQuery(q: LandQuery): LandAnswer {
  const parts = (pairs: Array<[string | undefined, string]>, label: string): LandAnswer => {
    const numbers = pairs.map(([text]) => figure(text, true));
    if (numbers.some((n) => n == null)) return { ok: false, error: NOT_A_NUMBER };
    const sqft = pairs.reduce((sum, [, key], i) => sum + numbers[i]! * unit(key)!.sqft, 0);
    if (sqft > LARGEST_SQFT) return { ok: false, error: TOO_LARGE };
    return { ok: true, sqft, asked: `${numbers.map((n) => formatAmount(n!).replace(/,/g, '')).join('-')} (${label})` };
  };
  if (has(q.r, q.a, q.p, q.d)) return parts([[q.r, 'ropani'], [q.a, 'aana'], [q.p, 'paisa'], [q.d, 'daam']], 'ropani-aana-paisa-daam');
  if (has(q.b, q.k, q.dh)) return parts([[q.b, 'bigha'], [q.k, 'kattha'], [q.dh, 'dhur']], 'bigha-kattha-dhur');
  if (!has(q.amount, q.unit)) return { ok: true, sqft: 5476, asked: '1 ropani' };

  const amount = figure(q.amount, false);
  if (amount == null) return { ok: false, error: NOT_A_NUMBER };
  const u = unit(q.unit ?? '');
  if (!u) return { ok: false, error: 'Choose a unit from the list.' };
  const sqft = amount * u.sqft;
  if (sqft > LARGEST_SQFT) return { ok: false, error: TOO_LARGE };
  return { ok: true, sqft, asked: `${formatAmount(amount)} ${u.name}` };
}
