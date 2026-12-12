/**
 * One-sentence Nepali summaries of the daily prices, for the people who
 * search for them in Nepali ("आजको सुनको भाउ"). Built from the same data
 * as the English page; each returns null when there is nothing to say.
 */

const NE_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

/** A number in Devanagari digits with Nepali grouping; two decimals only when it has a fraction. */
export function neNumber(n: number): string {
  const whole = Number.isInteger(n);
  return n
    .toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })
    .replace(/[0-9]/g, (d) => NE_DIGITS[Number(d)]);
}

const rs = (n: number) => `रू ${neNumber(n)}`;

/** "क, ख र ग" */
function joinNe(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} र ${parts[parts.length - 1]}`;
}

export function goldSummaryNe(gold: { fineGoldTola: number; silverTola: number | null } | null | undefined, bsDate: string | null): string | null {
  if (!gold || !(gold.fineGoldTola > 0)) return null;
  const date = bsDate ? ` (${bsDate})` : '';
  if (gold.silverTola != null && gold.silverTola > 0) {
    return `आजको सुनचाँदीको भाउ${date}: छापावाल सुन प्रति तोला ${rs(gold.fineGoldTola)} र चाँदी प्रति तोला ${rs(gold.silverTola)} छ।`;
  }
  return `आजको सुनको भाउ${date}: छापावाल सुन प्रति तोला ${rs(gold.fineGoldTola)} छ।`;
}

/** Nepali names of the currencies Nepal Rastra Bank quotes that the site keeps. */
export const CURRENCY_NE: Record<string, string> = {
  USD: 'अमेरिकी डलर', EUR: 'युरो', GBP: 'पाउण्ड स्टर्लिङ', AUD: 'अष्ट्रेलियन डलर', CAD: 'क्यानेडियन डलर',
  INR: 'भारतीय रुपैयाँ', AED: 'युएई दिराम', QAR: 'कतारी रियाल', SAR: 'साउदी रियाल', MYR: 'मलेसियन रिङ्गिट',
  JPY: 'जापानी येन', KRW: 'दक्षिण कोरियाली वन', KWD: 'कुवेती दिनार', OMR: 'ओमानी रियाल', BHD: 'बहराइनी दिनार',
  SGD: 'सिङ्गापुर डलर', HKD: 'हङकङ डलर',
};

interface Rate { iso3: string; unit: number; buy: number; sell: number }

export function forexSummaryNe(rates: Rate[] | null | undefined): string | null {
  const usd = rates?.find((r) => r.iso3 === 'USD');
  if (!usd) return null;
  const lead = `नेपाल राष्ट्र बैंकले तोकेको आजको विनिमय दर: अमेरिकी डलर एकको खरिद दर ${rs(usd.buy)} र बिक्री दर ${rs(usd.sell)} छ।`;
  // The ones most people ask about, in that order; the full table is on the page.
  const others = ['INR', 'EUR', 'GBP', 'AUD', 'AED', 'QAR', 'SAR', 'MYR', 'JPY', 'KRW']
    .map((iso) => rates?.find((r) => r.iso3 === iso))
    .filter((r): r is Rate => !!r)
    .map((r) => `${CURRENCY_NE[r.iso3]} ${neNumber(r.unit)} = ${rs(r.sell)}`);
  return others.length ? `${lead} अन्य मुद्राको बिक्री दर: ${others.join(', ')}।` : lead;
}

/** One currency's rate for its own page: the amount the rate is for, then both rates. */
export function currencySummaryNe(rate: Rate | null | undefined): string | null {
  const name = rate && Object.hasOwn(CURRENCY_NE, rate.iso3) ? CURRENCY_NE[rate.iso3] : null;
  if (!rate || !name || !(rate.buy > 0) || !(rate.sell > 0)) return null;
  return `नेपाल राष्ट्र बैंकले तोकेको आजको विनिमय दर: ${name} ${neNumber(rate.unit)} को खरिद दर ${rs(rate.buy)} र बिक्री दर ${rs(rate.sell)} छ।`;
}

export function fuelSummaryNe(prices: Partial<Record<string, number>> | null | undefined): string | null {
  if (!prices) return null;
  const parts: string[] = [];
  if (prices.petrol != null) parts.push(`पेट्रोल प्रति लिटर ${rs(prices.petrol)}`);
  if (prices.diesel != null) parts.push(`डिजेल प्रति लिटर ${rs(prices.diesel)}`);
  if (prices.lpg != null) parts.push(`खाना पकाउने एलपी ग्यास प्रति सिलिन्डर ${rs(prices.lpg)}`);
  return parts.length ? `नेपाल आयल निगमका अनुसार काठमाडौंमा ${joinNe(parts)} छ।` : null;
}

interface VegRow { name: string; avg: number; unit?: string }

/** The market writes the kilogram several ways (केजी, के.जी., के जी): one spelling here. */
const unitNe = (u: string | undefined) => (!u || /^के\.?\s?जी\.?$/.test(u.trim()) ? 'केजी' : u.trim());

/** The first tomato, potato and onion on the market's list, by the names the market uses. */
export function vegSummaryNe(rows: VegRow[] | null | undefined): string | null {
  const picks = ['गोलभेडा', 'आलु', 'प्याज']
    .map((start) => rows?.find((r) => r.name.startsWith(start) && r.avg > 0))
    .filter((r): r is VegRow => !!r);
  if (picks.length === 0) return null;
  return `कालीमाटी बजारको आजको थोक औसत भाउ: ${joinNe(picks.map((r) => `${r.name} प्रति ${unitNe(r.unit)} ${rs(r.avg)}`))} छ।`;
}
