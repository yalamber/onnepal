/**
 * Reading the Council of Ministers and the list of prime ministers as the Office of the Prime Minister and Council of
 * Ministers publishes them (scripts/data/fetch-government.ts writes the two files). Pure and tested.
 */
import { bsToAd } from '@/lib/calendar/bs';

export interface CabinetMember {
  role: 'prime-minister' | 'minister' | 'minister-of-state';
  /** The name as the office writes it, without the honorific श्री. */
  ne: string;
  /** Portfolios in the office's words; a prime minister's are those they keep for themself. */
  portfolios: string[];
  /** The ministry's own site, when the office links one. */
  site: string | null;
}
export interface CabinetFile {
  source: string; url: string; asOf: string;
  /** The days the office lists for the forming, enlarging and reshuffling of this cabinet, BS, YYYY-MM-DD. */
  formed: string[];
  members: CabinetMember[];
}
export interface PmRow {
  /** The office's own number for the person (it counts people, not terms). */
  n: number;
  ne: string;
  titleNe: string;
  /** Terms as printed, a line each. */
  terms: string[];
}
export interface PmFile { source: string; url: string; asOf: string; list: PmRow[] }

/**
 * Portfolios in English. The ministries' names as their own sites give them in English where they have one; the
 * newer ones are OnNepal's translation of the Nepali. The fetch stops if the office lists a portfolio not here.
 */
export const PORTFOLIO_EN: Record<string, string> = {
  'रक्षा': 'Defence',
  'अर्थ': 'Finance',
  'कानून, न्याय तथा संसदीय मामिला': 'Law, Justice and Parliamentary Affairs',
  'परराष्ट्र': 'Foreign Affairs',
  'ऊर्जा, जलस्रोत तथा सिँचाइ': 'Energy, Water Resources and Irrigation',
  'गृह': 'Home Affairs',
  'पूर्वाधार विकास': 'Infrastructure Development',
  'विज्ञान, प्रविधि तथा नवप्रवर्तन': 'Science, Technology and Innovation',
  'महिला, बालबालिका, लैङ्गिक तथा यौनिक अल्पसङ्ख्यक र सामाजिक सुरक्षा': 'Women, Children, Gender and Sexual Minorities and Social Security',
  'भूमि व्यवस्था, सहकारी, सङ्घीय मामिला तथा सामान्य प्रशासन': 'Land Management, Cooperatives, Federal Affairs and General Administration',
  'स्वास्थ्य तथा खाद्य स्वच्छता': 'Health and Food Hygiene',
  'शिक्षा तथा खेलकुद': 'Education and Sports',
  'संस्कृति, पर्यटन तथा नागरिक उड्डयन': 'Culture, Tourism and Civil Aviation',
  'सूचना तथा सञ्चार': 'Information and Communication',
  'कृषि, वन तथा पर्यावरण': 'Agriculture, Forests and Environment',
  'उद्योग, वाणिज्य तथा आपूर्ति': 'Industry, Commerce and Supplies',
  'युवा, श्रम तथा रोजगार': 'Youth, Labour and Employment',
};

/** The name without the honorifics the office puts before it (श्री, सुश्री); a doctor's डा. is kept. */
export function cleanName(s: string): string {
  return s.normalize('NFC').replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim()
    .replace(/^(श्री\s*५?|श्रीमती|सुश्री)\s+/, '').trim();
}

/** The office's titles for the head of government, in English. */
export function titleEn(ne: string): string {
  if (/मुख्तियार/.test(ne)) return 'Mukhtiyar';
  if (/अध्यक्ष/.test(ne) && /मन्त्रिपरिषद्/.test(ne)) return 'Chair of the Council of Ministers';
  if (/प्रधानमन्त्री/.test(ne)) return 'Prime Minister';
  return ne;
}

/** The common English spelling of each name on the office's list, by its number. OnNepal's, not the office's. */
export const PM_EN: Record<number, string> = {
  39: 'Sushila Karki', 38: 'K.P. Sharma Oli', 37: 'Sushil Koirala', 36: 'Khil Raj Regmi', 35: 'Dr. Baburam Bhattarai',
  34: 'Jhala Nath Khanal', 33: 'Madhav Kumar Nepal', 32: 'Pushpa Kamal Dahal (Prachanda)', 31: 'Sher Bahadur Deuba',
  30: 'Man Mohan Adhikari', 29: 'Girija Prasad Koirala', 28: 'Krishna Prasad Bhattarai', 27: 'Marich Man Singh Shrestha',
  26: 'Lokendra Bahadur Chand', 25: 'Nagendra Prasad Rijal', 24: 'Kirti Nidhi Bista', 23: 'Surya Bahadur Thapa',
  22: 'Dr. Tulsi Giri', 21: 'Bishweshwar Prasad Koirala', 20: 'Subarna Shamsher Jang Bahadur Rana', 19: 'Dr. K.I. Singh',
  18: 'Tanka Prasad Acharya', 17: 'Matrika Prasad Koirala', 16: 'Mohan Shamsher Jang Bahadur Rana',
  15: 'Padma Shamsher Jang Bahadur Rana', 14: 'Juddha Shamsher Jang Bahadur Rana', 13: 'Bhim Shamsher Jang Bahadur Rana',
  12: 'Chandra Shamsher Jang Bahadur Rana', 11: 'Dev Shamsher Jang Bahadur Rana', 10: 'Bir Shamsher Jang Bahadur Rana',
  9: 'Ranodip Singh Rana', 8: 'Bam Bahadur Rana', 7: 'Jang Bahadur Rana', 6: 'Mathabar Singh Thapa', 5: 'Fatya Jang Shah',
  4: 'Rana Jang Pande', 3: 'Pushkar Shah', 2: 'Pandit Rangnath Paudyal', 1: 'Bhimsen Thapa',
};

const latinDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));

export type BsPoint = { y: number; m?: number; d?: number };
export interface Term {
  from: BsPoint;
  /** Null for a term printed as a single year. */
  to: BsPoint | null;
  /** A title printed with this term that differs from the row's (Thapa and Giri were also Prime Minister). */
  title: string | null;
  printed: string;
}

const POINT = /(\d{4})(?:\s*[/।|.]\s*(\d{1,2})\s*[/।|.]\s*(\d{1,2}))?/g;

/**
 * The terms in one printed line, which may hold several separated by commas ("वि.सं.२०३० - २०३२, वि.सं . २०४२").
 * A piece that is not one or two dates or years (the office's list has "१९०२ — १९०") is left out, and `unread`
 * says so; the printed text is kept for showing.
 */
export function parseTerms(lines: string[]): { terms: Term[]; unread: string[] } {
  const terms: Term[] = [];
  const unread: string[] = [];
  for (const line of lines) {
    for (const raw of line.split(/\s*,\s*/)) {
      const piece = raw.trim();
      if (!piece) continue;
      const t = latinDigits(piece);
      const title = /प्रधानमन्त्री/.test(t) ? 'Prime Minister' : null;
      const body = t.replace(/[(（]?\s*प्रधानमन्त्री\s*[)）]?\s*-?/g, ' ').replace(/[वब]ि\s*\.\s*स\s*\.?\s*ं?\s*\.?/g, ' ');
      const rest = body.replace(POINT, '').replace(/देखि|[-–—\s]/g, '');
      const pts = [...body.matchAll(POINT)].map((m) => ({ y: +m[1], ...(m[2] ? { m: +m[2], d: +m[3] } : {}) }));
      if (rest || !pts.length || pts.length > 2) { unread.push(piece); continue; }
      terms.push({ from: pts[0], to: pts[1] ?? null, title, printed: piece });
    }
  }
  // The office prints some terms twice in different hands (Deuba's last): keep one.
  const seen = new Set<string>();
  return { terms: terms.filter((x) => { const k = JSON.stringify([x.from, x.to]); if (seen.has(k)) return false; seen.add(k); return true; }), unread };
}

const pad = (n: number) => String(n).padStart(2, '0');
/** A BS year as the AD years it spans: 2048 → "1991/92" (a BS year starts in mid-April). */
export const adYears = (y: number) => `${y - 57}/${pad((y - 56) % 100)}`;

/** A point in BS, and in AD where the calendar's table holds it (2000 BS on, full dates only). */
export function pointLabel(p: BsPoint): { bs: string; ad: string | null } {
  if (p.m == null || p.d == null) return { bs: String(p.y), ad: adYears(p.y) };
  const bs = `${p.y}/${pad(p.m)}/${pad(p.d)}`;
  const iso = bsToAd(p.y, p.m - 1, p.d);
  if (!iso) return { bs, ad: null };
  const [y, m, d] = iso.split('-').map(Number);
  return { bs, ad: `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}` };
}

/** "2082/05/27 to 2082/12/13 BS (12 Sep 2025 to 27 Mar 2026)", "2048 to 2051 BS (1991/92 to 1994/95)". */
export function termLabel(t: Term): { bs: string; ad: string | null } {
  const a = pointLabel(t.from);
  // "२०६१ - २०६१": a term inside one BS year.
  if (!t.to || (t.to.m == null && t.from.m == null && t.to.y === t.from.y)) return { bs: `${a.bs} BS`, ad: a.ad };
  const b = pointLabel(t.to);
  return { bs: `${a.bs} to ${b.bs} BS`, ad: a.ad && b.ad ? `${a.ad} to ${b.ad}` : null };
}

/** BS YYYY-MM-DD as a point. */
export function bsPoint(s: string): BsPoint | null {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
