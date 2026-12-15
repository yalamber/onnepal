/**
 * The provincial governments for pages: what each office lists, decided by provinceView, with names in Latin
 * letters (OnNepal's romanising) and portfolios in English where the glossary has every word.
 */
import data from './provinces.json';
import { romanise } from '@/lib/elections/translit';
import { provincePortfolioEn, provinceView, type ProvinceRead, type ProvinceStatus } from './provinces-rules';

export const PROVINCES_GOV = data as { source: string; asOf: string; provinces: Array<ProvinceRead & { read: string }> };

const NAMES: Record<string, string> = { koshi: 'Koshi', madhesh: 'Madhesh', bagmati: 'Bagmati', gandaki: 'Gandaki', lumbini: 'Lumbini', karnali: 'Karnali', sudurpashchim: 'Sudurpashchim' };
const SITE: Record<string, string> = { bagmati: 'https://ocmcm.bagamati.gov.np/' };

export interface ProvinceGov {
  slug: string; name: string; site: string; read: string;
  status: ProvinceStatus; reason: string | null;
  cm: { name: string; ne: string } | null;
  members: Array<{ role: 'chief-minister' | 'minister' | 'minister-of-state'; name: string; ne: string; portfolios: Array<{ ne: string; en: string | null }> }>;
  formed: string[];
  urls: ProvinceRead['urls'];
}

export function provinceGovs(): ProvinceGov[] {
  return PROVINCES_GOV.provinces.map((p) => {
    const v = provinceView(p);
    return {
      slug: p.slug, name: NAMES[p.slug] ?? p.slug, site: SITE[p.slug] ?? `https://ocmcm.${p.slug}.gov.np/`, read: p.read,
      status: v.status, reason: v.reason,
      cm: v.cm ? { name: romanise(v.cm), ne: v.cm } : null,
      members: v.members.map((m) => ({ role: m.role, name: romanise(m.ne), ne: m.ne, portfolios: m.portfolios.map((x) => ({ ne: x, en: provincePortfolioEn(x) })) })),
      formed: p.formed,
      urls: p.urls,
    };
  });
}

export const provinceGov = (slug: string) => provinceGovs().find((p) => p.slug === slug) ?? null;

export const PROVINCES_NOTE = 'As each province’s Office of the Chief Minister and Council of Ministers lists them on its own site, read each day. The offices’ sites are kept unevenly: where a site lists no ministers only the Chief Minister is given, and where its own pages disagree no one is named. Names in Latin letters and the English names of ministries are OnNepal’s.';
