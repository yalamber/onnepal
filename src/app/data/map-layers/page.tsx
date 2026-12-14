import type { Metadata } from 'next';
import Link from 'next/link';
import { CSV_ABOUT_LINES, DOWNLOAD_LAYERS, downloadPath, fileSize, type DownloadManifest } from '@/lib/map-downloads';
import manifest from '@/lib/map-downloads.json';
import { CiteBox } from './cite-box';
import './map-layers.css';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Download Nepal Map Layers: Boundaries, Treks, Peaks, Hospitals as GeoJSON and CSV',
  description:
    'The layers of OnNepal’s map as files: provinces, districts with people, the 753 local levels, trekking routes, peaks, health facilities, petrol pumps and banks, and places to see, as GeoJSON and CSV, each with its source, licence and a citation.',
  alternates: { canonical: 'https://onnepal.com/data/map-layers' },
};

const M = manifest as DownloadManifest;

/** Layers that change through the day: their own JSON and CSV, linked rather than copied here. */
const LIVE: Array<{ title: string; page: string; slug: string; note: string }> = [
  { title: 'Earthquakes', page: '/data/earthquakes', slug: 'earthquakes', note: 'USGS, public domain; before 1973, ISC-GEM (CC BY-SA 3.0)' },
  { title: 'Fire hotspots', page: '/data/fires', slug: 'fires', note: 'NASA FIRMS' },
  { title: 'River flow (modelled)', page: '/data/rivers', slug: 'rivers', note: 'Open-Meteo flood service (CC BY 4.0), Copernicus' },
  { title: 'Weather and forecast by town', page: '/data/weather', slug: 'weather', note: 'Open-Meteo (CC BY 4.0)' },
  { title: 'Hospitals by district', page: '/data/hospitals', slug: 'hospitals', note: 'OpenStreetMap (ODbL)' },
  { title: 'People by district and province', page: '/data/population', slug: 'population', note: 'UNFPA projection (CC BY 3.0 IGO)' },
];

export default function MapLayersPage() {
  return (
    <main>
      <ToolsFrame path="/data/map-layers">
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> For researchers · नक्साका तहहरू</div>
        <h1 className="page-hero-title">The map&rsquo;s layers, <em>to download.</em></h1>
        <p className="page-hero-sub">
          Every layer of <Link href="/map">the map</Link> that we hold, as GeoJSON and CSV: each file names its source and
          licence inside it, and each comes with a citation to copy.
        </p>
      </div>
      <div className="page-shell pb-24">
        <ul className="ml-list">
          {DOWNLOAD_LAYERS.map((l) => {
            const f = M.files[l.key];
            return (
              <li key={l.key} id={l.key} className="ml-item">
                <h2 className="t-display">{l.title}</h2>
                <p className="ml-what">{l.what}{f ? ` ${f.features.toLocaleString('en-US')} in all.` : ''}</p>
                <div className="ml-files">
                  {l.formats.map((fmt) => (
                    <a key={fmt} className="btn btn-ghost" href={downloadPath(l.key, fmt)} download>
                      {fmt === 'geojson' ? 'GeoJSON' : 'CSV'}{f?.bytes[fmt] ? `, ${fileSize(f.bytes[fmt]!)}` : ''}
                    </a>
                  ))}
                </div>
                <dl className="ml-meta">
                  <dt>Source</dt><dd><a href={l.sourceUrl} rel="noopener" target="_blank">{l.source}</a></dd>
                  <dt>Licence</dt><dd><a href={l.licenceUrl} rel="noopener" target="_blank">{l.licence}</a></dd>
                  <dt>Credit</dt><dd>{l.attribution}</dd>
                  <dt>Bear in mind</dt><dd>{l.notes}</dd>
                </dl>
                <CiteBox layer={l} built={M.built} />
              </li>
            );
          })}
        </ul>

        <section className="mt-14" aria-labelledby="ml-live">
          <h2 id="ml-live" className="t-display text-2xl mb-3">Layers that change through the day</h2>
          <p className="text-[var(--ink-600)] max-w-3xl mb-4">
            These are fetched again every few minutes or hours, so they are offered as they stand, from each dataset&rsquo;s
            own page, with its source and licence there.
          </p>
          <ul className="ml-live">
            {LIVE.map((x) => (
              <li key={x.slug}>
                <Link href={x.page}>{x.title}</Link>
                <span>
                  {' '}<a href={`/api/data/${x.slug}`}>JSON</a> · <a href={`/api/data/${x.slug}.csv`}>CSV</a> · {x.note}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12 max-w-3xl text-[0.95rem] text-[var(--ink-600)] grid gap-3" aria-labelledby="ml-about">
          <h2 id="ml-about" className="t-display text-xl text-[var(--ink-900)]">About these files</h2>
          <p>
            Built {M.built} from what the site&rsquo;s map draws. Coordinates are longitude and latitude in WGS 84 (EPSG:4326), to
            five decimal places. A GeoJSON file names its source, licence, credit and notes as members of the collection; a
            CSV file opens with the same in six rows, then a blank line, then the table: skip the first {CSV_ABOUT_LINES} lines to load it
            as a table, but keep them with the file. Text that a spreadsheet would run as a formula starts with an
            apostrophe. See <Link href="/data/sources">all our sources</Link>; to map figures of your own by district,{' '}
            <Link href="/map-your-data">put your own data on the map</Link>, and to place GPS points,{' '}
            <Link href="/coordinates-to-places">coordinates to places</Link>.
          </p>
        </section>
      </div>
    </ToolsFrame>
    </main>
  );
}
