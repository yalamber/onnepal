/**
 * Schools and students in Nepal, from the Center for Education and Human Resource Development's Flash I reports
 * (Ministry of Education, Science and Technology): schools and students by province for each school year whose
 * report could be read, and schools by district for the latest year that gives them. A committed table
 * (`data.json`, written by scripts/data/build-schools.ts from the transcriptions in scripts/data/schools/);
 * pure and tested.
 */
import data from './data.json';

export interface Sexes { girls: number | null; boys: number | null; total: number | null }
export interface SchoolPlace {
  schools: { community: number | null; institutional: number | null; total: number | null };
  students: { eced: Sexes; basic: Sexes; secondary: Sexes };
}
export interface SchoolYear { bs: number; ad: string; places: Record<string, SchoolPlace> }
export interface DistrictSchools { district: string; province: string; year: number; yearAd: string; schools: number; community: number; institutional: number; basicOnly: number; secondary: number }

export const SCHOOLS = data as unknown as { built: string; years: SchoolYear[]; districts: DistrictSchools[] };

export const PROVINCE_ORDER = ['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'];
export const FLASH_REPORTS = 'https://cehrd.gov.np';

export const SCHOOLS_NOTE = 'Figures schools report to the Education Management Information System at the start of each school year (Baisakh), as the Flash I report gives them. Community schools are run with public funds (religious schools are counted with them); institutional schools are private. A school teaching grades 1 to 12 is one school. Students are enrolments that year.';
export const SCHOOLS_GAPS = 'The 2076 (2019/20) report could not be obtained, so that year is missing. Teachers are left out: the reports count them differently from year to year. Schools by district are from the 2078 (2021/22) report, the latest whose district tables are published.';
export const SCHOOLS_AS_PRINTED = 'Kept as printed: in the 2077 report community and institutional schools do not add up to the total it gives (35,566 against 35,674), and in 2079 girls and boys in grades 9 to 12 are 43 short of the total.';
export const SCHOOLS_CHANGES = 'OnNepal transcribed the tables, wrote the provinces by their present names, and in 2081 and 2082 counted religious schools with community schools, as the earlier reports do.';

export const latestSchoolYear = (): SchoolYear => SCHOOLS.years[SCHOOLS.years.length - 1];

/** "2082 (2025/26)". */
export const yearName = (y: { bs: number; ad: string }) => `${y.bs} (${y.ad})`;

/** Share of girls, as a whole percentage; null without both figures. */
export function girlsShare(s: Sexes): number | null {
  return s.girls != null && s.total ? Math.round((s.girls / s.total) * 100) : null;
}

/** Share of schools that are institutional (private), as a whole percentage. */
export function privateShare(p: SchoolPlace): number | null {
  return p.schools.institutional != null && p.schools.total ? Math.round((p.schools.institutional / p.schools.total) * 100) : null;
}

const BY_DISTRICT = new Map(SCHOOLS.districts.map((d) => [d.district, d]));

/** A district's schools in the latest year that gives them by district (by the boundary files' name). */
export function districtSchools(name: string): DistrictSchools | undefined {
  return BY_DISTRICT.get(name);
}
