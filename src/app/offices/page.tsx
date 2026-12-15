import type { Metadata } from 'next';
import Link from 'next/link';
import { HOR, LOCAL, PROVINCES, EC_RESULTS } from '@/lib/elections';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { approvedChangesByOffice } from '@/lib/db/queries/office-changes';
import { timeline, type Change } from '@/lib/offices/changes';
import { PARLIAMENT, partyListMembers } from '@/lib/offices/parliament';
import { ministerRows } from '@/lib/government';
import { provinceGovs } from '@/lib/government/provinces';
import { OFFICES_NOTE, currentTerm, electedEntry, headOffice, houseOfficeFor, namedOffices, tiers, type Office } from '@/lib/offices';
import { NameLink, TableFrame, bodyRow, fmt, headRow, td, th } from '@/components/elections/tables';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/offices' },
  title: 'Who Holds Office in Nepal: MPs, Mayors, Chairs and Ward Chairs',
  description: 'The members of the House elected in Nepal’s 165 constituencies, and the mayors, chairs, deputies and ward chairs of all 753 local levels, each office with a page, from the Election Commission’s results.',
};

// Read on every request, so a recorded change shows at once.
export const dynamic = 'force-dynamic';

export default async function OfficesPage() {
  const changes = await approvedChangesByOffice(getDb(getD1Database()));
  const pmNow = ministerRows().find((r) => r.role === 'prime-minister') ?? null;
  const cmNow = new Map(provinceGovs().filter((g) => g.cm).map((g) => [`chief-minister-${g.slug}`, g]));
  const named = namedOffices().map((o) => ({ o, now: timeline(null, changes.get(o.slug) ?? []).current }));
  /** The holder now, as recorded: the House members and the heads of local levels (none of which reads a file). */
  const holders = new Map<string, { name: string; party: string } | null>();
  const listed: Office[] = [...HOR.constituencies.map(houseOfficeFor), ...LOCAL.levels.flatMap((l) => {
    const head = l.heads.find((h) => h.post === 'Mayor' || h.post === 'Chair');
    const o = head ? headOffice(l, head.post) : null;
    return o ? [o] : [];
  })];
  await Promise.all(listed.map(async (o) => {
    const t = await currentTerm(o);
    const term = t === 'gone' ? null : t;
    const list: Change[] = changes.get(o.slug) ?? [];
    holders.set(o.slug, list.length ? timeline(term ? electedEntry(term) : null, list).current : term ? { name: term.person.name, party: term.partyEn } : null);
  }));
  const holder = (o: Office) => holders.get(o.slug) ?? null;
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/elections">Elections</Link> · Who holds office</div>
        <h1 className="page-hero-title">Who holds office</h1>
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
              {tiers(named.filter((n) => n.now).length).map((t) => (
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

        <section aria-labelledby="named">
          <h2 id="named" className="t-display mb-1" style={{ fontSize: 24 }}>Head of state, government and the houses</h2>
          <p className="text-sm text-[var(--ink-700)] mb-4">Offices filled by appointment or by a vote of a house. Each is recorded from a suggestion with a source, checked by OnNepal. The ministers are on the <Link href="/government" className="underline underline-offset-4">Council of Ministers</Link> page, every prime minister since 1806 on <Link href="/government/prime-ministers" className="underline underline-offset-4">its list</Link>, and the provinces&rsquo; ministers on <Link href="/government/provinces" className="underline underline-offset-4">provincial governments</Link>.</p>
          <TableFrame label="President, Prime Minister, Speakers and chief ministers" wide={520}>
            <thead>
              <tr className={headRow}><th scope="col" className={th}>Office</th><th scope="col" className={th}>Holds it, as recorded</th><th scope="col" className={th}>Party</th></tr>
            </thead>
            <tbody>
              {named.map(({ o, now }) => (
                <tr key={o.slug} className={bodyRow}>
                  <th scope="row" className={`${td} font-normal text-left`}><NameLink href={o.href}>{o.title}</NameLink></th>
                  <td className={td}>
                    {now?.name ?? (o.slug === 'prime-minister' && pmNow
                      ? <><Link href="/government" className="underline underline-offset-2">{pmNow.name}</Link><span className="block text-xs text-[var(--ink-500)]">as the Prime Minister&rsquo;s office lists it</span></>
                      : cmNow.has(o.slug)
                        ? <><Link href={`/government/provinces#${cmNow.get(o.slug)!.slug}`} className="underline underline-offset-2">{cmNow.get(o.slug)!.cm!.name}</Link><span className="block text-xs text-[var(--ink-500)]">as the province&rsquo;s Office of the Chief Minister lists it</span></>
                        : <span className="text-[var(--ink-500)]">not recorded yet</span>)}
                  </td>
                  <td className={td}>{now?.party || (o.slug === 'prime-minister' && pmNow?.house?.party) || '–'}</td>
                </tr>
              ))}
            </tbody>
          </TableFrame>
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
                      const h = holder(o);
                      return (
                        <tr key={c.slug} className={bodyRow}>
                          <th scope="row" className={`${td} font-normal text-left`}><NameLink href={o.href}>{c.nameEn}</NameLink></th>
                          <td className={td}>{h?.name ?? '–'}</td>
                          <td className={td}>{h?.party || '–'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </TableFrame>
              </div>
            );
          })}
        </section>

        <section aria-labelledby="party-list">
          <h2 id="party-list" className="t-display mb-1" style={{ fontSize: 24 }}>House of Representatives, party-list members</h2>
          <p className="text-sm text-[var(--ink-700)] mb-4">
            The 110 members elected from the parties&rsquo; lists, as the Federal Parliament Secretariat lists them (checked daily; the list last changed on {PARLIAMENT.asOf}), with Parliament&rsquo;s own spelling of their names.
          </p>
          <TableFrame label="Party-list members of the House" wide={520}>
            <thead>
              <tr className={headRow}><th scope="col" className={th}>Member</th><th scope="col" className={th}>Party</th></tr>
            </thead>
            <tbody>
              {partyListMembers().sort((a, b) => a.partyEn.localeCompare(b.partyEn) || a.en.localeCompare(b.en)).map((m) => (
                <tr key={m.pid} className={bodyRow}>
                  <th scope="row" className={`${td} font-normal text-left`}>{m.en}<span lang="ne" className="block text-xs text-[var(--ink-500)]">{m.ne}</span></th>
                  <td className={td}>{m.partyEn}</td>
                </tr>
              ))}
            </tbody>
          </TableFrame>
          <p className="t-meta mt-2">Source: <a href={PARLIAMENT.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Federal Parliament Secretariat, members of the House of Representatives</a>.</p>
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
                          const h = o ? holder(o) : null;
                          return (
                            <li key={l.slug}>
                              <NameLink href={o?.href ?? null}>{l.name}</NameLink>
                              {head && <span className="text-[var(--ink-500)]"> · {head.post.toLowerCase()} {h?.name ?? 'none recorded'}</span>}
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

