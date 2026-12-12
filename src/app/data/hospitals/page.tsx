import type { Metadata } from 'next';
import Link from 'next/link';
import { districtsByProvince } from '@/lib/districts';
import { EMERGENCY, HOSPITALS, HOSPITALS_BUILT, HOSPITALS_NOTE, hospitalLabel, hospitalMapHref, hospitalsIn } from '@/lib/hospitals';
import { SourceLine } from '@/components/data/source-line';

export const metadata: Metadata = {
  title: 'Hospitals in Nepal by District: a Directory with Map Links',
  description: `${HOSPITALS.length} hospitals in Nepal by province and district, each linked to its place on the map. As mapped and named in OpenStreetMap; health posts and clinics are left out. Open data under ODbL.`,
  alternates: { canonical: 'https://onnepal.com/data/hospitals' },
};

const anchor = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export default function HospitalsPage() {
  const groups = districtsByProvince();
  const builtOn = new Date(`${HOSPITALS_BUILT}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const without = groups.flatMap((g) => g.districts).filter((d) => hospitalsIn(d.name).length === 0).map((d) => d.name);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Dataset · Hospitals</div>
        <h1 className="page-hero-title">Hospitals, <em>district by district.</em></h1>
        <p className="page-hero-sub">
          {HOSPITALS.length} hospitals across Nepal&rsquo;s 77 districts, each linked to its place on the map.
        </p>
        <p className="mt-4">
          <Link href="/map#o=provinces,health" className="t-meta underline underline-offset-4 text-[var(--accent)]">Hospitals, clinics and health posts on the map →</Link>
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <div className="max-w-3xl space-y-3">
          <p className="rounded-[var(--r-md)] border border-[var(--ink-900)] px-4 py-3 text-[var(--ink-900)]">
            <strong className="font-semibold">In an emergency:</strong>{' '}
            {EMERGENCY.map(([what, number], i) => (
              <span key={what}>{i > 0 ? ', ' : ''}{what} <a href={`tel:${number}`} className="font-semibold underline underline-offset-4">{number}</a></span>
            ))}.
          </p>
          <p className="rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper-2)] px-4 py-3 text-sm text-[var(--ink-700)]">
            {HOSPITALS_NOTE} Call ahead where you can.
          </p>
        </div>

        <nav aria-label="Provinces" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {groups.map((g) => (
            <a key={g.province} href={`#${anchor(g.province)}`} className="text-[var(--accent)] underline underline-offset-4">
              {g.province} <span className="text-[var(--ink-500)]" style={{ textDecoration: 'none' }}>({g.districts.reduce((a, d) => a + hospitalsIn(d.name).length, 0)})</span>
            </a>
          ))}
        </nav>

        {groups.map(({ province, districts }) => (
          <section key={province} aria-labelledby={anchor(province)}>
            <h2 id={anchor(province)} className="t-display mb-5" style={{ fontSize: 26, scrollMarginTop: 90 }}><Link href={`/province/${anchor(province)}`} className="hover:underline underline-offset-4">{province}</Link></h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8">
              {districts.map((d) => {
                const list = hospitalsIn(d.name);
                if (list.length === 0) return null;
                return (
                  <div key={d.slug}>
                    <h3 className="text-[15px] font-semibold text-[var(--ink-900)] pb-2 mb-2 border-b border-[var(--ink-900)]">
                      <Link href={`/district/${d.slug}`} className="hover:underline underline-offset-4">{d.name}</Link>
                      <span className="font-normal text-[var(--ink-500)]"> · {list.length}</span>
                    </h3>
                    <ul className="text-[15px] leading-6 space-y-1.5">
                      {list.map((h) => (
                        <li key={`${h.name}-${h.lat}-${h.lon}`}>
                          <Link href={hospitalMapHref(h)} className="text-[var(--ink-900)] underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{hospitalLabel(h)}</Link>
                          {h.nameNe && <span className="block text-sm text-[var(--ink-500)] t-deva" lang="ne">{h.nameNe}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {without.length > 0 && (
          <p className="text-sm text-[var(--ink-500)] max-w-3xl">
            No hospital is mapped by name in {without.join(', ')}. That is a gap in the map, not a statement that there is none.
          </p>
        )}

        <section>
          <SourceLine
            slug="hospitals"
            note={`As OpenStreetMap stood on ${builtOn}. Each name opens the map at the hospital. Names are as mapped, in the spelling their mappers used.`}
          />
        </section>
      </div>
    </main>
  );
}
