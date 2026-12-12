import type { Metadata } from 'next';
import Link from 'next/link';
import { DATA_SOURCES, OTHER_SOURCES, type SourceRow } from '@/lib/sources';

export const metadata: Metadata = {
  title: 'Sources and Licences: Where OnNepal\'s Data Comes From',
  description: 'The sources OnNepal rests on, in one place: who publishes each, the terms it is used on, how often it is refreshed, and what to bear in mind when reading it.',
  alternates: { canonical: 'https://onnepal.com/data/sources' },
};

const isOutside = (url: string) => /^https?:\/\//.test(url);

function Table({ rows, caption }: { rows: SourceRow[]; caption: string }) {
  return (
    <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full text-sm" style={{ minWidth: 860 }}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
            <th scope="col" className="t-meta font-normal px-3 py-2.5">What</th>
            <th scope="col" className="t-meta font-normal px-3 py-2.5">Source</th>
            <th scope="col" className="t-meta font-normal px-3 py-2.5">Licence</th>
            <th scope="col" className="t-meta font-normal px-3 py-2.5">Refreshed</th>
            <th scope="col" className="t-meta font-normal px-3 py-2.5">Bear in mind</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.what} className="border-b border-[var(--ink-200)] last:border-0 align-top">
              <th scope="row" className="px-3 py-3 text-left font-medium">
                <Link href={r.href} className="text-[var(--ink-900)] underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{r.what}</Link>
              </th>
              <td className="px-3 py-3 text-[var(--ink-700)]">
                {isOutside(r.sourceUrl)
                  ? <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 decoration-[var(--ink-300)]">{r.source}</a>
                  : r.source}
              </td>
              <td className="px-3 py-3 text-[var(--ink-700)]">
                {r.licenceUrl
                  ? <a href={r.licenceUrl} target="_blank" rel="license noopener noreferrer" className="underline underline-offset-4 decoration-[var(--ink-300)]">{r.licence}</a>
                  : r.licence}
              </td>
              <td className="px-3 py-3 text-[var(--ink-700)]">{r.fresh}</td>
              <td className="px-3 py-3 text-[var(--ink-700)]">{r.mind}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SourcesPage() {
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Open data · Sources</div>
        <h1 className="page-hero-title">Where it all <em>comes from.</em></h1>
        <p className="page-hero-sub">
          The sources OnNepal rests on, in one list: who publishes each, the terms it is used on, and what to bear in mind when reading it.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-12">
        <section aria-labelledby="sources-data">
          <h2 id="sources-data" className="t-display mb-4" style={{ fontSize: 24 }}>Datasets</h2>
          <Table rows={DATA_SOURCES} caption="Datasets: source, licence, how often refreshed, and what to bear in mind" />
          <p className="t-meta mt-3">
            Each is also served as JSON at <code>/api/data/&lt;dataset&gt;</code>, with its source and licence in the answer. <Link href="/data" className="underline underline-offset-4">All datasets</Link>
          </p>
        </section>

        <section aria-labelledby="sources-other">
          <h2 id="sources-other" className="t-display mb-4" style={{ fontSize: 24 }}>The map, and the rest</h2>
          <Table rows={OTHER_SOURCES} caption="The map and reference pages: source, licence, how often refreshed, and what to bear in mind" />
          <p className="t-meta mt-3">
            The map&rsquo;s full credits, with the software it is built on, are in <a href="/map-assets/CREDITS.txt" className="underline underline-offset-4">CREDITS.txt</a>.
          </p>
        </section>

        <section className="max-w-3xl space-y-3 text-[var(--ink-700)]">
          <h2 className="t-display" style={{ fontSize: 24 }}>How sources are chosen</h2>
          <p>
            Datasets are factual figures, each shown with its source and the terms it is used on. Where a publisher sets a licence, it is named and linked. Where a public body simply publishes its rates or prices (the central bank, the oil corporation, Kalimati market, the gold dealers&rsquo; federation), the figures are shown as facts and credited. Headlines and the cover photos on voices are not open data, and the table says so.
          </p>
          <p>
            Where well-known figures are published with all rights reserved, they are not copied. The 2021 census tables are one: the district numbers here are a projection published by UNFPA instead, and say so wherever they appear.
          </p>
          <p>
            A model is labelled as a model. River flow was checked against the rivers&rsquo; published long-run means before it was used, and passed. A month-by-month climate table from a weather reanalysis failed the same kind of check and was left out. Air quality and the weather forecast are model output too; they have not been checked here against stations.
          </p>
          <p>
            Each dataset&rsquo;s page links to where its figures came from, so any of them can be checked against the original.
          </p>
        </section>
      </div>
    </main>
  );
}
