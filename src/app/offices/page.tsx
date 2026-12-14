import type { Metadata } from 'next';
import Link from 'next/link';
import { HOR, LOCAL, PROVINCES, EC_RESULTS } from '@/lib/elections';
import { OFFICES_NOTE, TIERS, headOffice, houseOfficeFor } from '@/lib/offices';
import { NameLink, TableFrame, bodyRow, fmt, headRow, td, th } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/offices' },
  title: 'Who Holds Office in Nepal: MPs, Mayors, Chairs and Ward Chairs',
  description: 'The members of the House elected in Nepal’s 165 constituencies, and the mayors, chairs, deputies and ward chairs of all 753 local levels, each office with a page, from the Election Commission’s results.',
};

export default function OfficesPage() {
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections">Elections</Link> · Who holds office</div>
        <h1 className="page-hero-title">Who holds <em>office.</em></h1>
        <p className="page-hero-sub">Every elected office the site has a record for, from the House of Representatives to the ward, with the person elected to it.</p>
      </div>

      <div className="page-shell pb-24 space-y-12 max-w-5xl">
        <p className="text-sm text-[var(--ink-700)] max-w-3xl" role="note">{OFFICES_NOTE}</p>

        <section aria-labelledby="tiers">
          <h2 id="tiers" className="t-display mb-3" style={{ fontSize: 24 }}>What is recorded</h2>
          <TableFrame label="Offices recorded, tier by tier" wide={620}>
            <thead>
              <tr className={headRow}><th scope="col" className={th}>Offices</th><th scope="col" className={`${th} text-right`}>Seats</th><th scope="col" className={`${th} text-right`}>Recorded</th><th scope="col" className={th}>Notes</th></tr>
            </thead>
            <tbody>
              {TIERS.map((t) => (
                <tr key={t.key} className={bodyRow}>
                  <th scope="row" className={`${td} font-normal text-left`}>{t.name}</th>
                  <td className={`${td} text-right`}>{t.seats == null ? '–' : fmt(t.seats)}</td>
                  <td className={`${td} text-right`}>{t.held ? fmt(t.held) : 'none yet'}</td>
                  <td className={`${td} text-[var(--ink-700)]`}>{t.note}</td>
                </tr>
              ))}
            </tbody>
          </TableFrame>
          <p className="t-meta mt-3">
            Download the list: <Link prefetch={false} href="/api/offices?format=csv" className="underline underline-offset-4">CSV</Link> · <Link prefetch={false} href="/api/offices" className="underline underline-offset-4">JSON</Link>
          </p>
        </section>

        <section aria-labelledby="house">
          <h2 id="house" className="t-display mb-1" style={{ fontSize: 24 }}>House of Representatives</h2>
          <p className="text-sm text-[var(--ink-700)] mb-4">The members elected in the 165 constituencies, province by province.</p>
          {PROVINCES.map((p) => {
            const cs = HOR.constituencies.filter((c) => c.province === p);
            return (
              <div key={p} className="mb-6">
                <h3 className="font-medium mb-2">{p} Province</h3>
                <TableFrame label={`Members of the House elected in ${p} Province`} wide={520}>
                  <thead>
                    <tr className={headRow}><th scope="col" className={th}>Constituency</th><th scope="col" className={th}>Member elected</th><th scope="col" className={th}>Party</th></tr>
                  </thead>
                  <tbody>
                    {cs.map((c) => {
                      const o = houseOfficeFor(c);
                      return (
                        <tr key={c.slug} className={bodyRow}>
                          <th scope="row" className={`${td} font-normal text-left`}><NameLink href={o.href}>{c.nameEn}</NameLink></th>
                          <td className={td}>{c.winner?.latin ?? '–'}</td>
                          <td className={td}>{c.winner?.partyEn ?? '–'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </TableFrame>
              </div>
            );
          })}
        </section>

        <section aria-labelledby="local">
          <h2 id="local" className="t-display mb-1" style={{ fontSize: 24 }}>Local government</h2>
          <p className="text-sm text-[var(--ink-700)] mb-4">Each local level&rsquo;s head; its page lists the deputy and every ward chair.</p>
          {PROVINCES.map((p) => {
            const districts = [...new Set(LOCAL.levels.filter((l) => l.province === p).map((l) => l.district))].sort();
            return (
              <div key={p} className="mb-8">
                <h3 className="font-medium mb-2">{p} Province</h3>
                <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
                  {districts.map((d) => (
                    <div key={d}>
                      <h4 className="t-meta mb-1">{d}</h4>
                      <ul className="space-y-0.5">
                        {LOCAL.levels.filter((l) => l.district === d).sort((a, b) => a.name.localeCompare(b.name)).map((l) => {
                          const head = l.heads.find((h) => h.post === 'Mayor' || h.post === 'Chair');
                          const o = head ? headOffice(l, head.post) : null;
                          return (
                            <li key={l.slug}>
                              <NameLink href={o?.href ?? null}>{l.name}</NameLink>
                              {head && <span className="text-[var(--ink-500)]"> · {head.post.toLowerCase()} {head.en}</span>}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        <p className="t-meta max-w-3xl">
          Source: <a href={EC_RESULTS} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Election Commission of Nepal</a>, results of the House of Representatives election of 2026 and the local elections of 2022. Seat counts are the Constitution&rsquo;s.
        </p>
      </div>
    </main>
  );
}
