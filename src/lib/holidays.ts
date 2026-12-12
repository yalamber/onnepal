/**
 * Nepal's public holidays for one Bikram Sambat year, as the Government
 * published them. For /holidays, the calendar pages and /holidays.ics.
 *
 * Source: Nepal Gazette, Part 5, Volume 75, No. 67, dated 18 Falgun 2082
 * (2 March 2026): the Ministry of Home Affairs' notice of public, festival
 * and substitute holidays and office hours for all government offices and
 * public bodies, 1 Baisakh to the end of Chaitra 2083. Read from the scan on
 * the Ministry's site (HOLIDAYS_SOURCE.url) on 12 December 2026, and compared
 * with two independent transcriptions, which agree on every date.
 *
 * Rules:
 *  - Each entry is a clause of the notice: its Nepali date, the weekday the
 *    notice prints, its name as printed (`ne`; a bracket saying hills or Tarai
 *    is ours), and who it is for, in the notice's own terms where it gives them. Gregorian
 *    dates are worked out from the Nepali ones (src/lib/calendar/bs.ts); a
 *    test checks that every printed weekday matches, which checks this table
 *    and the calendar against each other.
 *  - Where the notice gives no date ("on the day"), none is given here:
 *    those days are fixed nearer the time (by the moon, or by the chariot).
 *  - A holiday "for" a group is a day off for that group, not a festival only
 *    they keep. Say it the notice's way.
 *  - Not in this table, from the notice's closing notes: a province may declare up to six more
 *    public holidays a year of its own (the page says so), and the notice also sets office hours.
 *  - Fagu Purnima is a holiday for the whole country, on one of two days by
 *    district. Both entries are `for: 'all'`, each with the districts it
 *    covers (`who`) and a short `area`; they share a `group`, so a count of
 *    days off counts one.
 *  - Redo this file each year from the new notice (this one was dated 18
 *    Falgun 2082), but move HOLIDAYS_YEAR only on 1 Baisakh: until then the
 *    old year's last holidays (Holi, Ghode Jatra) are still ahead.
 */
import { bsToAd } from './calendar/bs';

export const HOLIDAYS_YEAR = 2083;

export const HOLIDAYS_SOURCE = {
  title: 'Nepal Gazette, Part 5, Volume 75, No. 67 (18 Falgun 2082): notice of the Ministry of Home Affairs',
  titleNe: 'नेपाल राजपत्र, भाग ५, खण्ड ७५, संख्या ६७, २०८२ फागुन १८: गृह मन्त्रालयको सूचना',
  url: 'https://moha.gov.np/page/government-and-public-holidays-in-2083',
  read: '2026-12-12',
};

/** Who gets the day off. */
export type HolidayFor = 'all' | 'women' | 'valley' | 'community' | 'schools' | 'disability' | 'area';

export interface Holiday {
  id: string;
  name: string;
  ne: string;
  /** Nepali date in HOLIDAYS_YEAR: month 0 = Baisakh. Null where the notice gives no date. */
  month: number | null;
  day: number | null;
  /** How many days, for Dashain and Tihar. */
  days?: number;
  /** The weekday the notice prints for the (first) day, 0 = Sunday. */
  weekday?: number;
  for: HolidayFor;
  /** Who, in the notice's terms, when it is not everyone; or which districts, for a day that differs by district. */
  who?: string;
  /** A short name for the part of the country, where a holiday for everyone falls on different days ("the hills"). */
  area?: string;
  /** Entries that are one day off for any one person share a group. */
  group?: string;
  /** For a longer holiday, or one with no date: what the notice says. */
  note?: string;
  /** The clause of the notice. */
  clause: string;
}

const SUN = 0, MON = 1, TUE = 2, WED = 3, THU = 4, FRI = 5, SAT = 6;
// Months: Baisakh 0, Jestha 1, Asar 2, Saun 3, Bhadau 4, Asoj 5, Kartik 6, Mangsir 7, Pus 8, Magh 9, Fagun 10, Chait 11.

export const HOLIDAYS: Holiday[] = [
  { id: 'new-year', name: 'New Year', ne: 'नव वर्ष', month: 0, day: 1, weekday: TUE, for: 'all', clause: '2.1 (क)' },
  { id: 'chandi-purnima', name: 'Chandi Purnima (Baisakh Purnima): Buddha Jayanti, and the Ubhauli of the Rai, Limbu, Yakkha, Sunuwar and other Kirat communities', ne: 'चण्डी पूर्णिमा (वैशाख पूर्णिमा), बुद्ध जयन्ती, राई, लिम्बू, याक्खा, सुनुवारलगायतका किराँत समुदायको उभौली पर्व', month: 0, day: 18, weekday: FRI, for: 'all', clause: '2.1 (ख), 7.1 (क)' },
  { id: 'labour-day', name: 'International Workers’ Day (1 May)', ne: 'विश्व मजदुर दिवस', month: 0, day: 18, weekday: FRI, for: 'all', clause: '6.1 (क)' },
  { id: 'republic-day', name: 'Republic Day', ne: 'गणतन्त्र दिवस', month: 1, day: 15, weekday: FRI, for: 'all', clause: '6.1 (ख)' },
  { id: 'raksha-bandhan', name: 'Raksha Bandhan', ne: 'रक्षाबन्धन', month: 4, day: 12, weekday: FRI, for: 'all', clause: '2.1 (ग)' },
  { id: 'gai-jatra', name: 'Gai Jatra', ne: 'गाईजात्रा', month: 4, day: 13, weekday: SAT, for: 'valley', who: 'The Kathmandu Valley, and the Newar community across the country', clause: '2.2 (क), 5 (क)' },
  { id: 'krishna-janmashtami', name: 'Shree Krishna Janmashtami', ne: 'श्रीकृष्ण जन्माष्टमी', month: 4, day: 19, weekday: FRI, for: 'all', clause: '2.1 (घ)' },
  { id: 'gaura-parva', name: 'Gaura Parva', ne: 'गौरा पर्व', month: 4, day: 19, weekday: FRI, for: 'community', who: 'The notice does not say who: it lists it among the holidays only for the religion, culture, area or place concerned', clause: '2.2 (ख)' },
  { id: 'teej', name: 'Haritalika (Teej)', ne: 'हरितालिका (तीज) व्रत', month: 4, day: 29, weekday: MON, for: 'women', who: 'Women employees', clause: '3 (क)' },
  { id: 'constitution-day', name: 'Constitution Day (National Day)', ne: 'संविधान दिवस (राष्ट्रिय दिवस)', month: 5, day: 3, weekday: SAT, for: 'all', clause: '6.1 (ग)' },
  { id: 'indra-jatra', name: 'Indra Jatra', ne: 'इन्द्रजात्रा', month: 5, day: 9, weekday: FRI, for: 'valley', who: 'The Kathmandu Valley', clause: '5 (ख)' },
  { id: 'jitiya', name: 'Jitiya Parva', ne: 'जितिया पर्व', month: 5, day: 18, weekday: SUN, for: 'women', who: 'Women employees who keep Jitiya', clause: '3 (ख)' },
  { id: 'ghatasthapana', name: 'Ghatasthapana', ne: 'घटस्थापना', month: 5, day: 25, weekday: SUN, for: 'all', clause: '2.1 (ङ)' },
  { id: 'dashain', name: 'Dashain', ne: 'दशैं बिदा', month: 5, day: 31, days: 7, weekday: SAT, for: 'all', note: 'Seven days, from Fulpati to Dwadashi (31 Ashwin to 6 Kartik).', clause: '2.1 (च)' },
  { id: 'tihar', name: 'Tihar', ne: 'तिहार बिदा', month: 6, day: 22, days: 5, weekday: SUN, for: 'all', note: 'Five days, from Laxmi Puja to the day after Bhai Tika (22 to 26 Kartik).', clause: '2.1 (छ)' },
  { id: 'falgunanda-jayanti', name: 'Falgunanda Jayanti', ne: 'फाल्गुनन्द जयन्ती', month: 6, day: 25, weekday: WED, for: 'community', who: 'Followers of the Kirat religion', clause: '7.2 (क)' },
  { id: 'chhath', name: 'Chhath Parva', ne: 'छठ पर्व', month: 6, day: 29, weekday: SUN, for: 'all', clause: '2.1 (ज)' },
  { id: 'disability-day', name: 'International Day of Persons with Disabilities (3 December)', ne: 'अन्तर्राष्ट्रिय अपाङ्गता दिवस', month: 7, day: 17, weekday: THU, for: 'disability', who: 'All employees with disabilities in Nepal', clause: '6.2' },
  { id: 'udhauli', name: 'Dhanya Purnima: the Kirat community’s Udhauli, Yomari Punhi, Jyapu Day', ne: 'धान्य पूर्णिमा, किराँत समुदायको उधौली पर्व, योमरी पुन्हि, ज्यापू दिवस', month: 8, day: 9, weekday: THU, for: 'all', clause: '2.1 (झ)' },
  { id: 'christmas', name: 'Christmas Day (25 December)', ne: 'इसाई धर्मावलम्बीको पर्व क्रिसमस डे', month: 8, day: 10, weekday: FRI, for: 'all', clause: '2.1 (ञ)' },
  { id: 'tamu-lhosar', name: 'Tamu Lhosar', ne: 'तमू ल्होछार', month: 8, day: 15, weekday: WED, for: 'all', clause: '2.1 (ट)' },
  { id: 'dura-mhaipru-nakuma', name: 'Dura Mhaipru Nakuma', ne: 'दुरा म्हैप्रु नकुमा', month: 8, day: 15, weekday: WED, for: 'community', who: 'The Dura community across the country', clause: '2.2 (ग)' },
  { id: 'prithvi-jayanti', name: 'Prithvi Jayanti (National Unity Day)', ne: 'पृथ्वी जयन्ती (राष्ट्रिय एकता दिवस)', month: 8, day: 27, weekday: MON, for: 'all', clause: '7.1 (ख)' },
  { id: 'maghe-sankranti', name: 'Maghi Parva / Maghe Sankranti', ne: 'माघी पर्व / माघे सङ्क्रान्ति', month: 9, day: 1, weekday: FRI, for: 'all', clause: '2.1 (ठ)' },
  { id: 'martyrs-day', name: 'Martyrs’ Day', ne: 'सहिद दिवस', month: 9, day: 16, weekday: SAT, for: 'all', clause: '6.1 (घ)' },
  { id: 'sonam-lhosar', name: 'Sonam Lhosar', ne: 'सोनम ल्होछार', month: 9, day: 24, weekday: SUN, for: 'all', clause: '2.1 (ड)' },
  { id: 'basanta-panchami', name: 'Basanta Panchami', ne: 'वसन्त पञ्चमी', month: 9, day: 28, weekday: THU, for: 'schools', who: 'Teaching institutions', clause: '4' },
  { id: 'democracy-day', name: 'National Democracy Day', ne: 'राष्ट्रिय प्रजातन्त्र दिवस', month: 10, day: 7, weekday: FRI, for: 'all', clause: '6.1 (ङ)' },
  { id: 'maha-shivaratri', name: 'Maha Shivaratri', ne: 'महाशिवरात्री', month: 10, day: 22, weekday: SAT, for: 'all', clause: '2.1 (ढ)' },
  { id: 'womens-day', name: 'International Women’s Day (8 March)', ne: 'अन्तर्राष्ट्रिय महिला दिवस', month: 10, day: 24, weekday: MON, for: 'all', clause: '6.1 (च)' },
  { id: 'gyalpo-lhosar', name: 'Gyalpo Lhosar', ne: 'ग्याल्पो ल्होसार', month: 10, day: 25, weekday: TUE, for: 'all', clause: '2.1 (ण)' },
  { id: 'fagu-purnima-hills', name: 'Fagu Purnima (Holi) in the hills and mountains', ne: 'फागुपूर्णिमा (हिमाली र पहाडी जिल्ला)', month: 11, day: 7, weekday: SUN, for: 'all', who: 'The 56 mountain and hill districts', area: 'the hills', group: 'fagu-purnima', clause: '2.1 (द)' },
  { id: 'fagu-purnima-tarai', name: 'Fagu Purnima (Holi) in the Tarai', ne: 'फागुपूर्णिमा (तराईका जिल्ला)', month: 11, day: 8, weekday: MON, for: 'all', area: 'the Tarai', group: 'fagu-purnima', who: 'The 21 Tarai districts: Jhapa, Morang, Sunsari, Saptari, Siraha, Udayapur, Dhanusha, Mahottari, Sarlahi, Rautahat, Bara, Parsa, Nawalparasi (East), Nawalparasi (West), Rupandehi, Kapilvastu, Dang, Banke, Bardiya, Kailali and Kanchanpur', clause: '2.1 (द)' },
  { id: 'ghode-jatra', name: 'Ghode Jatra', ne: 'घोडेजात्रा', month: 11, day: 23, weekday: TUE, for: 'valley', who: 'The Kathmandu Valley', clause: '5 (घ)' },
  // The notice names these without a date: "on the day".
  { id: 'eid-ul-fitr', name: 'Eid (Eid ul-Fitr)', ne: 'इस्लाम धर्मावलम्बीको पर्व ईद (ईद उल फित्र)', month: null, day: null, for: 'all', note: 'On the day of Eid; the notice gives no date.', clause: '2.1 (त)' },
  { id: 'eid-ul-adha', name: 'Bakar Eid (Eid ul-Adha)', ne: 'इस्लाम धर्मावलम्बीको पर्व बकर ईद (ईद उल अजहा)', month: null, day: null, for: 'all', note: 'On the day of Bakar Eid; the notice gives no date.', clause: '2.1 (थ)' },
  { id: 'siruwa-pawani', name: 'Siruwa Pawani', ne: 'सिरुवा पावनी', month: null, day: null, for: 'area', who: 'Jhapa, Morang, Sunsari, Siraha and Saptari districts, where it is kept', note: 'On the day of the festival; the notice gives no date.', clause: '2.2 (घ)' },
  { id: 'bhoto-jatra', name: 'Bhoto Jatra (the showing of Matsyendranath’s vest)', ne: 'मत्स्येन्द्रनाथको भोटो देखाउने जात्रा', month: null, day: null, for: 'valley', who: 'The Kathmandu Valley', note: 'On the day the jatra is held; the notice gives no date.', clause: '5 (ग)' },
  { id: 'mohammad-jayanti', name: 'Mohammad Jayanti', ne: 'मोहम्मद जयन्ती', month: null, day: null, for: 'community', who: 'Nepali Muslims', note: 'On the day; the notice gives no date.', clause: '7.2 (ख)' },
  { id: 'guru-nanak-jayanti', name: 'Guru Nanak Jayanti', ne: 'गुरु नानक जयन्ती', month: null, day: null, for: 'community', who: 'Nepali Sikhs', note: 'On the day; the notice gives no date.', clause: '7.2 (ग)' },
];

/** Days the notice says are marked nationally with offices open: not holidays. */
export const OBSERVANCES: Array<{ name: string; ne: string; month: number; day: number; weekday: number }> = [
  { name: 'National Day for the Elimination of Caste Discrimination and Untouchability', ne: 'जातीय भेदभाव तथा छुवाछुत उन्मूलन राष्ट्रिय दिवस', month: 1, day: 21, weekday: THU },
  { name: 'Civil Service Day', ne: 'निजामती सेवा दिवस', month: 4, day: 22, weekday: MON },
  { name: 'Gen Z Martyrs’ Day', ne: 'जेनजी सहिद दिवस', month: 4, day: 23, weekday: TUE },
];

/** The Saturdays of the year by Nepali day of the month, as the notice prints them (clause 1). */
export const GAZETTE_SATURDAYS: number[][] = [
  [5, 12, 19, 26], [2, 9, 16, 23, 30], [6, 13, 20, 27], [2, 9, 16, 23, 30], [6, 13, 20, 27], [3, 10, 17, 24, 31],
  [7, 14, 21, 28], [5, 12, 19, 26], [4, 11, 18, 25], [2, 9, 16, 23], [1, 8, 15, 22, 29], [6, 13, 20, 27],
];

export const FOR_LABEL: Record<HolidayFor, string> = {
  all: 'Everyone',
  women: 'Women employees',
  valley: 'Kathmandu Valley',
  community: 'A community',
  schools: 'Teaching institutions',
  disability: 'Employees with disabilities',
  area: 'Some districts',
};

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export interface DatedHoliday extends Holiday { month: number; day: number; start: string; end: string }

/** The holidays that have a date, with their Gregorian days, in date order. */
export function datedHolidays(list: readonly Holiday[] = HOLIDAYS, year = HOLIDAYS_YEAR): DatedHoliday[] {
  const out: DatedHoliday[] = [];
  for (const h of list) {
    if (h.month == null || h.day == null) continue;
    const start = bsToAd(year, h.month, h.day);
    if (!start) continue;
    out.push({ ...h, month: h.month, day: h.day, start, end: addDays(start, (h.days ?? 1) - 1) });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || (a.for === 'all' ? -1 : 0) - (b.for === 'all' ? -1 : 0) || a.id.localeCompare(b.id));
}

/** The holidays the notice names without a date. */
export const undatedHolidays = (list: readonly Holiday[] = HOLIDAYS): Holiday[] => list.filter((h) => h.month == null);

/** The holidays on each Gregorian day, for marking a calendar. */
export function holidaysByDay(list: readonly Holiday[] = HOLIDAYS, year = HOLIDAYS_YEAR): Map<string, DatedHoliday[]> {
  const map = new Map<string, DatedHoliday[]>();
  for (const h of datedHolidays(list, year)) {
    for (let d = h.start; d <= h.end; d = addDays(d, 1)) map.set(d, [...(map.get(d) ?? []), h]);
  }
  return map;
}

/**
 * How many dated days off a person gets from the holidays for everyone, and how many of those are
 * Saturdays anyway. Two holidays on one day count once, and so do the two days of Fagu Purnima
 * (a person has one or the other).
 */
export function daysOffForEveryone(list: readonly Holiday[] = HOLIDAYS, year = HOLIDAYS_YEAR): { days: number; saturdays: number } {
  const days = new Set<string>();
  const groups = new Set<string>();
  for (const h of datedHolidays(list, year)) {
    if (h.for !== 'all') continue;
    if (h.group) { if (groups.has(h.group)) continue; groups.add(h.group); }
    for (let d = h.start; d <= h.end; d = addDays(d, 1)) days.add(d);
  }
  return { days: days.size, saturdays: [...days].filter((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 6).length };
}

/** The next holiday for everyone on or after a day, and any still running. */
export function nextHoliday(today: string, list: readonly Holiday[] = HOLIDAYS, year = HOLIDAYS_YEAR): DatedHoliday | null {
  return datedHolidays(list, year).find((h) => h.for === 'all' && h.end >= today) ?? null;
}
