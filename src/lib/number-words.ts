/**
 * A number in words, the way Nepal counts: lakh, crore, arab, kharab, in
 * Nepali and in English, with Nepali digits and both ways of grouping them.
 * Pure, and tested. For writing an amount on a cheque or a form.
 *
 * Nepali has a word of its own for every number to 99, and several are
 * spelled more than one way in use (चौँतीस and चौंतीस, पैँतीस and पैंतीस…):
 * this uses one common spelling throughout, and the page says so.
 */

/** 0 to 99. */
export const NE_UNDER_100 = [
  'शून्य', 'एक', 'दुई', 'तीन', 'चार', 'पाँच', 'छ', 'सात', 'आठ', 'नौ',
  'दश', 'एघार', 'बाह्र', 'तेह्र', 'चौध', 'पन्ध्र', 'सोह्र', 'सत्र', 'अठार', 'उन्नाइस',
  'बीस', 'एक्काइस', 'बाइस', 'तेइस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताइस', 'अट्ठाइस', 'उनन्तीस',
  'तीस', 'एकतीस', 'बत्तीस', 'तेत्तीस', 'चौँतीस', 'पैँतीस', 'छत्तीस', 'सैँतीस', 'अठतीस', 'उनन्चालीस',
  'चालीस', 'एकचालीस', 'बयालीस', 'त्रिचालीस', 'चवालीस', 'पैँतालीस', 'छयालीस', 'सतचालीस', 'अठचालीस', 'उनन्चास',
  'पचास', 'एकाउन्न', 'बाउन्न', 'त्रिपन्न', 'चउन्न', 'पचपन्न', 'छपन्न', 'सन्ताउन्न', 'अन्ठाउन्न', 'उनन्साठी',
  'साठी', 'एकसट्ठी', 'बयसट्ठी', 'त्रिसट्ठी', 'चौसट्ठी', 'पैँसट्ठी', 'छयसट्ठी', 'सतसट्ठी', 'अठसट्ठी', 'उनन्सत्तरी',
  'सत्तरी', 'एकहत्तर', 'बहत्तर', 'त्रिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छयहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनासी',
  'असी', 'एकासी', 'बयासी', 'त्रियासी', 'चौरासी', 'पचासी', 'छयासी', 'सतासी', 'अठासी', 'उनान्नब्बे',
  'नब्बे', 'एकानब्बे', 'बयानब्बे', 'त्रियानब्बे', 'चौरानब्बे', 'पन्चानब्बे', 'छयानब्बे', 'सन्तानब्बे', 'अन्ठानब्बे', 'उनान्सय',
];

const EN_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** The South Asian scale, largest first: kharab is 10^11. */
const SCALE: Array<[number, string, string]> = [
  [1e11, 'खर्ब', 'kharab'], [1e9, 'अर्ब', 'arab'], [1e7, 'करोड', 'crore'], [1e5, 'लाख', 'lakh'], [1e3, 'हजार', 'thousand'], [100, 'सय', 'hundred'],
];
/** The largest whole number this writes: 99 kharab 99 arab… (just under 10^13). */
export const NUMBER_WORDS_MAX = 1e13 - 1;

function enUnder100(n: number): string {
  if (n < 20) return EN_ONES[n];
  return EN_TENS[Math.floor(n / 10)] + (n % 10 ? `-${EN_ONES[n % 10]}` : '');
}

/** A whole number in Nepali words: १२५००० → "एक लाख पच्चीस हजार". */
export function nepaliWords(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0 || n > NUMBER_WORDS_MAX) throw new RangeError('out of range');
  if (n < 100) return NE_UNDER_100[n];
  const parts: string[] = [];
  let rest = n;
  for (const [size, ne] of SCALE) {
    const k = Math.floor(rest / size);
    if (k > 0) { parts.push(`${NE_UNDER_100[k]} ${ne}`); rest -= k * size; }
  }
  if (rest > 0) parts.push(NE_UNDER_100[rest]);
  return parts.join(' ');
}

/** A whole number in English words, by the same scale: 125000 → "one lakh twenty-five thousand". */
export function englishWords(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0 || n > NUMBER_WORDS_MAX) throw new RangeError('out of range');
  if (n < 100) return enUnder100(n);
  const parts: string[] = [];
  let rest = n;
  for (const [size, , en] of SCALE) {
    const k = Math.floor(rest / size);
    if (k > 0) { parts.push(`${enUnder100(k)} ${en}`); rest -= k * size; }
  }
  if (rest > 0) parts.push(enUnder100(rest));
  return parts.join(' ');
}

const NE_DIGITS = '०१२३४५६७८९';
export const toNepaliDigits = (s: string): string => s.replace(/[0-9]/g, (d) => NE_DIGITS[Number(d)]);

/** 12,34,567: the last three digits, then twos. */
export function groupSouthAsian(n: number): string {
  const s = String(n);
  if (s.length <= 3) return s;
  const head = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${head},${s.slice(-3)}`;
}
/** 1,234,567. */
export const groupInternational = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export interface AmountWords {
  rupees: number;
  paisa: number;
  digits: { southAsian: string; international: string; nepali: string };
  /** "एक लाख पच्चीस हजार रुपैयाँ पचास पैसा मात्र" */
  ne: string;
  /** "One lakh twenty-five thousand rupees and fifty paisa only" */
  en: string;
}

/**
 * A typed amount, digits in either script, with grouping commas and up to
 * two decimals (paisa). Null for anything else, or past the largest.
 */
export function amountWords(text: string): AmountWords | null {
  const t = text.trim().replace(/[०-९]/g, (d) => String(NE_DIGITS.indexOf(d))).replace(/[,\s]/g, '').replace(/^(rs\.?|npr|रु\.?)/i, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ''] = t.split('.');
  const rupees = Number(whole);
  const paisa = Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(rupees) || rupees > NUMBER_WORDS_MAX) return null;
  const neMoney = `${nepaliWords(rupees)} रुपैयाँ${paisa ? ` ${nepaliWords(paisa)} पैसा` : ''} मात्र`;
  const enRaw = `${englishWords(rupees)} rupee${rupees === 1 ? '' : 's'}${paisa ? ` and ${englishWords(paisa)} paisa` : ''} only`;
  const decimals = paisa ? `.${String(paisa).padStart(2, '0')}` : '';
  return {
    rupees, paisa,
    digits: { southAsian: groupSouthAsian(rupees) + decimals, international: groupInternational(rupees) + decimals, nepali: toNepaliDigits(groupSouthAsian(rupees) + decimals) },
    ne: neMoney,
    en: enRaw.charAt(0).toUpperCase() + enRaw.slice(1),
  };
}

export const NUMBER_WORDS_NOTE = 'Nepali has a word of its own for every number up to 99, and some are spelled more than one way in use (चौँतीस or चौंतीस, पैँतीस or पैंतीस); this uses one common spelling. On a cheque, write what your bank asks for.';
