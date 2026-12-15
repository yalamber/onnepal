/**
 * The seven provincial governments as each Office of the Chief Minister and Council of Ministers lists them
 * (scripts/data/fetch-provinces.ts writes provinces.json). Pure and tested: the rules that decide what may be shown
 * when an office's own pages are empty, out of date or disagree with each other.
 */
import { samePerson } from '@/lib/offices/parliament';
import { romanise } from '@/lib/elections/translit';

const both = (ne: string) => `${romanise(ne)} (${ne})`;
const bs = (d: string | null) => (d ? `${d.replace(/-/g, '/')} BS` : 'a date not given');

export interface ProvinceMember {
  role: 'chief-minister' | 'minister' | 'minister-of-state';
  ne: string;
  /** The portfolios as the office writes them. */
  portfolios: string[];
}
export interface FormerRow { ne: string; from: string | null; to: string | null }
export interface ProvinceRead {
  slug: string;
  /** Pages read, by what they gave. */
  urls: { cabinet?: string; cm?: string; former?: string };
  /** The cabinet as the cabinet page lists it; empty when the page lists no one. */
  members: ProvinceMember[];
  /** The chief minister as the office's chief minister page names them, where it has one. */
  cmPage: string | null;
  /** The office's list of chief ministers, oldest first, where it can be read. */
  former: FormerRow[];
  /** Days the office gives for the forming and reshuffles of the cabinet (BS, YYYY-MM-DD). */
  formed: string[];
}

export type ProvinceStatus =
  /** The cabinet page lists the cabinet, and nothing else the office publishes contradicts it. */
  | 'listed'
  /** No ministers listed; the chief minister is named on the office's pages. */
  | 'cm-only'
  /** No ministers listed; the chief minister is the one term without an end in the office's list of chief ministers. */
  | 'cm-from-list'
  /** The office's pages name different chief ministers, or its list shows the named one as having left. */
  | 'conflict'
  /** Nothing readable. */
  | 'none';

export interface ProvinceView {
  status: ProvinceStatus;
  cm: string | null;
  members: ProvinceMember[];
  /** Why the province is shown as it is, in a sentence, when it is not simply 'listed'. */
  reason: string | null;
}

const trimName = (s: string) => s.normalize('NFC').replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim()
  .replace(/^(मा\.|माननीय|श्री|सुश्री)\s*/u, '').replace(/^(मा\.|माननीय|श्री)\s*/u, '').replace(/ज्यू$/u, '').trim();
export const provinceName = trimName;

/** The open term in the office's list: the last row with a start and no end. */
export function openTerm(former: FormerRow[]): FormerRow | null {
  const last = former[former.length - 1];
  return last && last.from && !last.to ? last : null;
}

/** True when the office's list shows this person's latest term as ended. */
export function listedAsLeft(ne: string, former: FormerRow[]): boolean {
  const theirs = former.filter((r) => samePerson(r.ne, ne));
  if (!theirs.length) return false;
  return !!theirs[theirs.length - 1].to;
}

/** What to show for a province, from what its office's pages say. */
export function provinceView(p: ProvinceRead): ProvinceView {
  const cm = p.members.find((m) => m.role === 'chief-minister')?.ne ?? null;
  const names = [cm, p.cmPage].filter((x): x is string => !!x);
  if (cm && p.cmPage && !samePerson(cm, p.cmPage)) {
    return { status: 'conflict', cm: null, members: [], reason: `The office’s cabinet page names ${both(cm)} as Chief Minister and its Chief Minister’s page names ${both(p.cmPage)}.` };
  }
  for (const n of names) {
    if (listedAsLeft(n, p.former)) return { status: 'conflict', cm: null, members: [], reason: `The office’s pages name ${both(n)}, whom its own list of chief ministers shows as having left office.` };
  }
  if (cm && p.members.length > 1) return { status: 'listed', cm, members: p.members, reason: null };
  if (names.length) return { status: 'cm-only', cm: names[0], members: [], reason: 'The office’s site does not list the ministers.' };
  const open = openTerm(p.former);
  if (open) return { status: 'cm-from-list', cm: open.ne, members: [], reason: `The office’s site does not list the cabinet; the Chief Minister is the one term without an end in its list of chief ministers (from ${bs(open.from)}).` };
  return { status: 'none', cm: null, members: [], reason: 'The office’s site lists no one we could read.' };
}

/** Words in provincial ministries' names, in English: OnNepal's translation. */
const GLOSSARY: Record<string, string> = {
  'भौतिक पूर्वाधार विकास': 'Physical Infrastructure Development', 'अर्थ': 'Finance', 'खेलकुद': 'Sports', 'समाज कल्याण': 'Social Welfare',
  'वन': 'Forests', 'वातावरण': 'Environment', 'श्रम': 'Labour', 'यातायात': 'Transport', 'यातायात व्यवस्था': 'Transport Management',
  'उद्योग': 'Industry', 'वाणिज्य': 'Commerce', 'पर्यटन': 'Tourism', 'भूमि व्यवस्था': 'Land Management', 'कृषि': 'Agriculture',
  'सहकारी': 'Cooperatives', 'उर्जा': 'Energy', 'ऊर्जा': 'Energy', 'सिचाई': 'Irrigation', 'सिँचाई': 'Irrigation', 'सिंचाइ': 'Irrigation',
  'सिँचाइ': 'Irrigation', 'सिंचाई': 'Irrigation', 'खानेपानी': 'Drinking Water', 'गृह सञ्चार': 'Home Affairs, Communication', 'गृह': 'Home Affairs',
  'सञ्चार': 'Communication', 'कानुन': 'Law', 'कानून': 'Law', 'शिक्षा': 'Education', 'संस्कृति': 'Culture', 'स्वास्थ्य': 'Health',
  'जनसंख्या': 'Population', 'जनसङ्ख्या': 'Population', 'आन्तरिक मामिला': 'Internal Affairs', 'योजना': 'Planning',
  'आर्थिक मामिला': 'Economic Affairs', 'सामाजिक विकास': 'Social Development', 'पशुपन्छी': 'Livestock', 'जलस्रोत': 'Water Resources',
  'युवा': 'Youth', 'शहरी विकास': 'Urban Development', 'महिला': 'Women', 'बालबालिका': 'Children', 'ज्येष्ठ नागरिक': 'Senior Citizens',
  'सूचना': 'Information', 'प्रविधि': 'Technology', 'सूचना प्रविधि': 'Information Technology', 'विज्ञान': 'Science',
};

/**
 * A provincial portfolio in English (OnNepal's translation), or null when a word in it is not in the glossary
 * (the page then shows the Nepali only). "X मन्त्रालय" is "X", the office and "without portfolio" are named.
 */
export function provincePortfolioEn(ne: string): string | null {
  const s = ne.normalize('NFC').replace(/[​-‍]/g, '').replace(/\s+/g, ' ').trim();
  if (/^मुख्यमन्त्री तथा मन्त्रिपरिषद्को कार्यालय$/.test(s)) return 'Office of the Chief Minister and Council of Ministers';
  if (/^बिना विभागीय$|^विभागविहीन$/.test(s)) return 'Without portfolio';
  const subject = s.replace(/\s*मन्त्राल(?:य)?$/, '');
  const words = subject.split(/\s*,\s*|\s+तथा\s+|\s+र\s+/).map((w) => w.trim()).filter(Boolean);
  const en = words.map((w) => GLOSSARY[w]);
  if (!words.length || en.some((x) => !x)) return null;
  return en.length > 1 ? `${en.slice(0, -1).join(', ')} and ${en[en.length - 1]}` : en[0];
}
