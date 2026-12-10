/**
 * Converting at Nepal Rastra Bank reference rates. A rate is quoted in
 * rupees per `unit` of the foreign currency (yen and won are per 10 or 100).
 * Buying rate: what a bank pays for foreign money. Selling rate: what it
 * charges for it. Banks and remittance companies set their own rates.
 */
export interface Quote {
  buy: number;
  sell: number;
  unit: number;
}

/**
 * A typed amount as a number: spaces and grouping commas are dropped
 * ("1,000", "12,50,000"); a single comma followed by one or two digits is a
 * decimal comma ("12,5"). Null for anything that is not a non-negative number.
 */
export function parseAmount(text: string): number | null {
  let t = text.replace(/\s/g, '');
  if (t === '') return null;
  t = /^\d+,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const ok = (n: number) => Number.isFinite(n) && n >= 0;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Foreign money → rupees, at the buying rate. Null for bad input. */
export function toNpr(amount: number, q: Quote): number | null {
  if (!ok(amount) || !(q.buy > 0) || !(q.unit > 0)) return null;
  return round2((amount / q.unit) * q.buy);
}

/** Rupees → foreign money, at the selling rate. Null for bad input. */
export function fromNpr(rupees: number, q: Quote): number | null {
  if (!ok(rupees) || !(q.sell > 0) || !(q.unit > 0)) return null;
  return round2((rupees / q.sell) * q.unit);
}
