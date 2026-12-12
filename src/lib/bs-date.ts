import { adToBs, kathmanduToday } from './calendar/bs';

/**
 * Bikram Sambat "today" for Nepal, regardless of where the worker runs.
 *
 * Two steps:
 *  1. Resolve the current civil date in Asia/Kathmandu (UTC+5:45) via Intl —
 *     workerd ships full ICU so the named timezone works.
 *  2. Convert that AD date to BS with the calendar's own table
 *     (src/lib/calendar/bs.ts), so the homepage and the calendar always agree.
 */

export interface BsToday {
  year: number;        // e.g. 2083
  monthIndex: number;  // 0-based (0 = Baisakh)
  day: number;
  /** "जेठ २९, २०८३" */
  np: string;
  /** "Jestha 29, 2083" */
  en: string;
}

const NP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

function toNpDigits(n: number): string {
  return String(n).split('').map((c) => (/\d/.test(c) ? NP_DIGITS[Number(c)] : c)).join('');
}

const BS_MONTHS_EN = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
const BS_MONTHS_NP = ['वैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज', 'कात्तिक', 'मंसिर', 'पुस', 'माघ', 'फागुन', 'चैत'];

export function bsToday(now: Date): BsToday | null {
  try {
    // The same table and corrections as the calendar pages (src/lib/calendar/bs.ts).
    const bs = adToBs(kathmanduToday(now));
    if (!bs) return null; // past the table (it ends in 2090 BS): the UI just omits the BS date
    const { year, month: monthIndex, day } = bs;
    return {
      year,
      monthIndex,
      day,
      np: `${BS_MONTHS_NP[monthIndex]} ${toNpDigits(day)}, ${toNpDigits(year)}`,
      en: `${BS_MONTHS_EN[monthIndex]} ${day}, ${year}`,
    };
  } catch (err) {
    console.error('[bs-date] conversion failed', err);
    return null;
  }
}
