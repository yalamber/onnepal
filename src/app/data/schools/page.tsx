import type { Metadata } from 'next';
import Link from 'next/link';
import {
  FLASH_REPORTS, PROVINCE_ORDER, SCHOOLS, SCHOOLS_AS_PRINTED, SCHOOLS_CHANGES, SCHOOLS_GAPS, SCHOOLS_NOTE,
  girlsShare, latestSchoolYear, privateShare, yearName,
} from '@/lib/schools';
import { districtSlug } from '@/lib/districts/rules';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data/schools' },
  title: 'Schools and Students in Nepal by Province and District',
  description: 'How many schools Nepal has, community and private, and how many children are enrolled from early childhood to grade 12, by province each school year since 2018/19 and by district: the education ministry’s Flash reports as tables, JSON and CSV.',
};

const fmt = (n: number | null | undefined) => (n == null ? '–' : n.toLocaleString('en-US'));

export default function SchoolsPage() {
  const last = latestSchoolYear();
  const nepal = last.places.Nepal;
  const first = SCHOOLS.years[0];
  const districts = [...SCHOOLS.districts].sort((a, b) => b.schools - a.schools);
  const districtYear = SCHOOLS.districts[0];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Schools</div>
        <h1 className="page-hero-title">Schools and students, <em>province by province.</em></h1>
        <p className="page-hero-sub">
          In the school year {yearName(last)} Nepal had {fmt(nepal.schools.total)} schools, {privateShare(nepal)}% of them private,
          and {fmt(nepal.students.basic.total)} children in grades 1 to 8.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <p className="max-w-3xl rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper-2)] px-4 py-3 text-sm text-[var(--ink-700)]">
          {SCHOOLS_NOTE}
        </p>

        <section>
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6">
            {([
              ['Schools', fmt(nepal.schools.total)],
              ['Grades 1 to 8', fmt(nepal.students.basic.total)],
              ['Grades 9 to 12', fmt(nepal.students.secondary.total)],
              ['Girls in grades 9 to 12', `${girlsShare(nepal.students.secondary)}%`],
            ] as const).map(([label, value]) => (
              <div key={label} className="border-t border-[var(--ink-900)] pt-3">
                <dt className="t-meta">{label}</dt>
                <dd className="t-display mt-1" style={{ fontSize: 30 }}>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="t-meta mt-3">School year {yearName(last)}, which began in Baisakh {last.bs}.</p>
        </section>

        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>By province, {yearName(last)}</h2>
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label="Schools and students by province" tabIndex={0}>
            <table className="w-full text-sm" style={{ minWidth: 640, fontVariantNumeric: 'tabular-nums' }}>
              <caption className="sr-only">Schools and students by province, school year {yearName(last)}</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                  <th scope="col" className="px-4 py-2 font-medium">Province</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Schools</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Private</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Early childhood</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Grades 1–8</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Grades 9–12</th>
                </tr>
              </thead>
              <tbody>
                {[...PROVINCE_ORDER, 'Nepal'].map((name) => {
                  const p = last.places[name];
                  if (!p) return null;
                  return (
                    <tr key={name} className={`border-b border-[var(--ink-100)] last:border-0 ${name === 'Nepal' ? 'font-medium' : ''}`}>
                      <th scope="row" className="px-4 py-1.5 font-normal text-left">{name === 'Nepal' ? <strong>Nepal</strong> : name}</th>
                      <td className="px-4 py-1.5 text-right">{fmt(p.schools.total)}</td>
                      <td className="px-4 py-1.5 text-right text-[var(--ink-500)]">{privateShare(p)}%</td>
                      <td className="px-4 py-1.5 text-right">{fmt(p.students.eced.total)}</td>
                      <td className="px-4 py-1.5 text-right">{fmt(p.students.basic.total)}</td>
                      <td className="px-4 py-1.5 text-right">{fmt(p.students.secondary.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>Year by year, since {yearName(first)}</h2>
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label="Schools and students, year by year" tabIndex={0}>
            <table className="w-full text-sm" style={{ minWidth: 640, fontVariantNumeric: 'tabular-nums' }}>
              <caption className="sr-only">Nepal&rsquo;s schools and students each school year</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                  <th scope="col" className="px-4 py-2 font-medium">School year</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Community</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Private</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Grades 1–8</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Grades 9–12</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Girls, 9–12</th>
                </tr>
              </thead>
              <tbody>
                {SCHOOLS.years.map((y) => {
                  const n = y.places.Nepal;
                  return (
                    <tr key={y.bs} className="border-b border-[var(--ink-100)] last:border-0">
                      <th scope="row" className="px-4 py-1.5 font-normal text-left">{yearName(y)}</th>
                      <td className="px-4 py-1.5 text-right">{fmt(n.schools.community)}</td>
                      <td className="px-4 py-1.5 text-right">{fmt(n.schools.institutional)}</td>
                      <td className="px-4 py-1.5 text-right">{fmt(n.students.basic.total)}</td>
                      <td className="px-4 py-1.5 text-right">{fmt(n.students.secondary.total)}</td>
                      <td className="px-4 py-1.5 text-right text-[var(--ink-500)]">{girlsShare(n.students.secondary)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="t-meta mt-2">{SCHOOLS_GAPS}</p>
        </section>

        <section>
          <h2 className="t-display mb-4" style={{ fontSize: 24 }}>Schools in every district, {districtYear ? `${districtYear.year} (${districtYear.yearAd})` : ''}</h2>
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)] max-w-3xl" role="region" aria-label="Schools by district" tabIndex={0}>
            <table className="w-full text-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <caption className="sr-only">Schools by district, most first</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                  <th scope="col" className="px-4 py-2 font-medium">District</th>
                  <th scope="col" className="px-4 py-2 font-medium">Province</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Schools</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Community</th>
                  <th scope="col" className="px-4 py-2 font-medium text-right">Private</th>
                </tr>
              </thead>
              <tbody>
                {districts.map((d) => (
                  <tr key={d.district} className="border-b border-[var(--ink-100)] last:border-0">
                    <th scope="row" className="px-4 py-1.5 font-normal text-left"><Link href={`/district/${districtSlug(d.district)}`} className="underline underline-offset-4 decoration-[var(--ink-300)]">{d.district}</Link></th>
                    <td className="px-4 py-1.5 text-[var(--ink-500)]">{d.province}</td>
                    <td className="px-4 py-1.5 text-right">{fmt(d.schools)}</td>
                    <td className="px-4 py-1.5 text-right">{fmt(d.community)}</td>
                    <td className="px-4 py-1.5 text-right">{fmt(d.institutional)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <SourceLine slug="schools" note={`${SCHOOLS_CHANGES} ${SCHOOLS_AS_PRINTED}`} />
          <p className="t-meta mt-1"><a href={FLASH_REPORTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">The Flash reports</a></p>
        </section>
      </div>
    </main>
  );
}
