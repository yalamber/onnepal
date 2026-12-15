import type { Metadata } from 'next';
import Link from 'next/link';
import { firstParam } from '@/lib/calendar/bs';
import { LAND_NOTE, LAND_UNITS, formatAmount, readLandQuery, writtenHill, writtenTerai, type LandQuery, type LandSystem } from '@/lib/land-units';
import '@/components/calendar/calendar.css';
import './land.css';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Nepal Land Converter: Ropani, Aana, Bigha, Kattha to Square Feet and Metres (जग्गा नाप)',
  description:
    'Convert land area between Nepal’s units and square feet or square metres: ropani, aana, paisa and daam for the hills, bigha, kattha and dhur for the Tarai. Also reads an area as a land paper writes it, such as 1-2-3-0.',
  // One address for search engines, whatever area is in the query.
  alternates: { canonical: 'https://onnepal.com/land-converter' },
};

export const dynamic = 'force-dynamic';

const KEYS = ['amount', 'unit', 'r', 'a', 'p', 'd', 'b', 'k', 'dh'] as const;
type RawQuery = Record<(typeof KEYS)[number], string | string[] | undefined>;

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Nepal Land Area Converter',
  url: 'https://onnepal.com/land-converter',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Any',
  description: 'Converts land area between ropani, aana, paisa, daam, bigha, kattha, dhur, square feet and square metres.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'NPR' },
};

const SYSTEMS: Array<{ key: LandSystem; title: string }> = [
  { key: 'hill', title: 'Hills and Kathmandu valley' },
  { key: 'tarai', title: 'Tarai' },
  { key: 'other', title: 'Feet and metres' },
];

/** A form field keeps what was typed, so a mistake can be corrected, not retyped. */
const typed = (v: string | undefined) => (v ?? '').slice(0, 20);

export default async function LandConverterPage({ searchParams }: { searchParams: Promise<RawQuery> }) {
  const raw = await searchParams;
  // A repeated parameter arrives as a list: take the first.
  const q: LandQuery = Object.fromEntries(KEYS.map((key) => [key, firstParam(raw[key])]));
  const answer = readLandQuery(q);
  const asked = KEYS.some((key) => q[key]);

  return (
    <main>
      <ToolsFrame path="/land-converter">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Land converter · जग्गा नाप</div>
        <h1 className="page-hero-title">Land units: ropani, aana, bigha, kattha</h1>
        <p className="page-hero-sub">
          Convert land area between Nepal&rsquo;s units and square feet or square metres, or read an area the way a land
          paper writes it.
        </p>
      </div>

      <div className="page-shell pb-24">
        <section aria-live="polite" className="mb-10">
          {answer.ok ? (
            <div className="conv-result">
              <p className="t-eyebrow mb-3">{asked ? 'Result' : 'For example'}</p>
              <p className="conv-big t-display">{answer.asked}</p>
              <p className="conv-sub">
                is {formatAmount(answer.sqft)} square feet, or {formatAmount(answer.sqft * 0.09290304)} square metres.
              </p>
              <div className="land-written">
                <span>On a hill land paper: <b>{writtenHill(answer.sqft)}</b> (ropani-aana-paisa-daam)</span>
                <span>On a Tarai land paper: <b>{writtenTerai(answer.sqft)}</b> (bigha-kattha-dhur)</span>
              </div>
              <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)] mt-5" style={{ maxWidth: 520 }}>
                <table className="w-full text-sm">
                  <caption className="sr-only">{answer.asked} in each unit</caption>
                  <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {SYSTEMS.map((system) => LAND_UNITS.filter((u) => u.system === system.key).map((u, i) => (
                      <tr key={u.key} className="border-b border-[var(--ink-100)] last:border-b-0">
                        {i === 0 && (
                          <th scope="rowgroup" rowSpan={LAND_UNITS.filter((x) => x.system === system.key).length} className="t-meta font-normal px-4 py-2.5 text-left align-top border-r border-[var(--ink-100)]" style={{ width: '36%' }}>
                            {system.title}
                          </th>
                        )}
                        <td className="px-4 py-2.5 text-right text-[var(--ink-900)]">{formatAmount(answer.sqft / u.sqft)}</td>
                        <th scope="row" className="px-4 py-2.5 text-left font-normal text-[var(--ink-700)]">
                          {u.name}{u.ne ? <span className="t-deva text-[var(--ink-500)]" lang="ne"> {u.ne}</span> : null}
                        </th>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="conv-error" role="alert">{answer.error}</p>
          )}
        </section>

        <div className="land-forms">
          <section className="conv-card">
            <h2>Any unit</h2>
            <form className="cal-form" method="get" action="/land-converter">
              <label className="cal-field">
                Area
                <input className="land-wide" name="amount" inputMode="decimal" defaultValue={typed(q.amount) || '1'} required />
              </label>
              <label className="cal-field">
                Unit
                <select name="unit" defaultValue={LAND_UNITS.some((u) => u.key === q.unit) ? q.unit : 'ropani'}>
                  {LAND_UNITS.map((u) => <option key={u.key} value={u.key}>{u.name}{u.ne ? ` (${u.ne})` : ''}</option>)}
                </select>
              </label>
              <button type="submit" className="btn btn-primary">Convert</button>
            </form>
          </section>

          <section className="conv-card">
            <h2>Hill land paper <small>ropani-aana-paisa-daam, such as 1-2-3-0</small></h2>
            <form className="cal-form" method="get" action="/land-converter">
              <label className="cal-field">Ropani<input name="r" inputMode="decimal" defaultValue={typed(q.r)} placeholder="0" /></label>
              <label className="cal-field">Aana<input name="a" inputMode="decimal" defaultValue={typed(q.a)} placeholder="0" /></label>
              <label className="cal-field">Paisa<input name="p" inputMode="decimal" defaultValue={typed(q.p)} placeholder="0" /></label>
              <label className="cal-field">Daam<input name="d" inputMode="decimal" defaultValue={typed(q.d)} placeholder="0" /></label>
              <button type="submit" className="btn btn-primary">Convert</button>
            </form>
          </section>

          <section className="conv-card">
            <h2>Tarai land paper <small>bigha-kattha-dhur, such as 0-5-10</small></h2>
            <form className="cal-form" method="get" action="/land-converter">
              <label className="cal-field">Bigha<input name="b" inputMode="decimal" defaultValue={typed(q.b)} placeholder="0" /></label>
              <label className="cal-field">Kattha<input name="k" inputMode="decimal" defaultValue={typed(q.k)} placeholder="0" /></label>
              <label className="cal-field">Dhur<input name="dh" inputMode="decimal" defaultValue={typed(q.dh)} placeholder="0" /></label>
              <button type="submit" className="btn btn-primary">Convert</button>
            </form>
          </section>
        </div>

        <section className="mt-12 space-y-4 max-w-3xl">
          <h2 className="t-eyebrow">The units</h2>
          <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]">
            <table className="w-full text-sm" style={{ minWidth: 420 }}>
              <caption className="sr-only">The size of each land unit</caption>
              <thead>
                <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
                  <th scope="col" className="t-meta font-normal px-4 py-2.5">Unit</th>
                  <th scope="col" className="t-meta font-normal px-4 py-2.5">Made of</th>
                  <th scope="col" className="t-meta font-normal px-4 py-2.5 text-right">Square feet</th>
                  <th scope="col" className="t-meta font-normal px-4 py-2.5 text-right">Square metres</th>
                </tr>
              </thead>
              <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
                {([['ropani', '16 aana'], ['aana', '4 paisa'], ['paisa', '4 daam'], ['daam', ''], ['bigha', '20 kattha'], ['kattha', '20 dhur'], ['dhur', '']] as const).map(([key, made]) => {
                  const u = LAND_UNITS.find((x) => x.key === key)!;
                  return (
                    <tr key={key} className="border-b border-[var(--ink-100)] last:border-b-0">
                      <th scope="row" className="px-4 py-2.5 text-left font-medium text-[var(--ink-900)]">
                        <Link href={`/land-converter?amount=1&unit=${key}`} className="underline underline-offset-4 decoration-[var(--ink-300)]">1 {u.name}</Link>
                        {u.ne ? <span className="t-deva font-normal text-[var(--ink-500)]" lang="ne"> {u.ne}</span> : null}
                      </th>
                      <td className="px-4 py-2.5 text-[var(--ink-700)]">{made}</td>
                      <td className="px-4 py-2.5 text-right text-[var(--ink-900)]">{formatAmount(u.sqft)}</td>
                      <td className="px-4 py-2.5 text-right text-[var(--ink-700)]">{formatAmount(u.sqft * 0.09290304)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="cal-note">
            Ropani, aana, paisa and daam are used in the hills and the Kathmandu valley; bigha, kattha and dhur in the Tarai. {LAND_NOTE}
          </p>
          <p className="cal-note">
            You can link straight to a result, like <Link href="/land-converter?amount=4&unit=aana">/land-converter?amount=4&amp;unit=aana</Link> or{' '}
            <Link href="/land-converter?r=1&a=2&p=3&d=0">?r=1&amp;a=2&amp;p=3&amp;d=0</Link>.
          </p>
        </section>
      </div>
    </ToolsFrame>
    </main>
  );
}
