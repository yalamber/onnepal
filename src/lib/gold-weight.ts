/**
 * The federation's per-tola rate as the price of any weight. Pure, and tested
 * against the federation's own 10-gram rates.
 *
 * A tola is 180 grains, 11.6638 grams; jewellers in Nepal split it into 100
 * lal. The federation publishes a 10-gram rate beside the tola rate, rounded
 * to five rupees, so a figure worked out here can differ from it by a few
 * rupees.
 */
export const TOLA_GRAMS = 11.6638;
export const LAL_PER_TOLA = 100;

export type WeightUnit = 'gram' | 'tola' | 'lal';
export const WEIGHT_UNITS: Array<{ key: WeightUnit; label: string }> = [
  { key: 'gram', label: 'grams' },
  { key: 'tola', label: 'tola' },
  { key: 'lal', label: 'lal' },
];

export const GOLD_WEIGHT_NOTE = 'Worked out from the federation\'s per-tola rate, at 11.6638 grams or 100 lal to the tola. It is the price of the metal alone, not what a shop charges for jewellery. The federation\'s own 10-gram rate is rounded and can differ from this by a few rupees.';

export function toTola(amount: number, unit: WeightUnit): number {
  return unit === 'tola' ? amount : unit === 'lal' ? amount / LAL_PER_TOLA : amount / TOLA_GRAMS;
}

/** What a weight costs at a per-tola rate, to the rupee. Null for anything that is not a sensible weight or rate. */
export function metalValue(perTola: number, amount: number, unit: WeightUnit): number | null {
  if (!Number.isFinite(perTola) || perTola <= 0 || !Number.isFinite(amount) || amount < 0) return null;
  const rupees = Math.round(toTola(amount, unit) * perTola);
  return Number.isSafeInteger(rupees) && rupees < 1e15 ? rupees : null;
}

/** The weights people ask the price of. */
export function commonWeights(perTola: number): Array<{ label: string; rupees: number }> {
  const rows: Array<[string, number, WeightUnit]> = [['1 gram', 1, 'gram'], ['10 grams', 10, 'gram'], ['1 lal', 1, 'lal'], ['1 tola', 1, 'tola']];
  return rows.flatMap(([label, amount, unit]) => {
    const rupees = metalValue(perTola, amount, unit);
    return rupees == null ? [] : [{ label, rupees }];
  });
}
