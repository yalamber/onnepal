import type { Metadata } from 'next';
import Link from 'next/link';
import { MapYourData, type ExampleTable } from '@/components/data-join/map-your-data';
import { POPULATION, POPULATION_YEAR, density } from '@/lib/population';
import { csvCell } from '@/lib/data-join';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Put Your Own Data on a Map of Nepal: District Map Maker',
  description:
    'Paste a table of figures by district, in English or Nepali, with any common spelling of the names, and get a map of Nepal’s 77 districts to download as SVG or PNG, with the matched table. It runs in your browser: your data is never uploaded.',
  alternates: { canonical: 'https://onnepal.com/map-your-data' },
};

/** The example: people per km² by district, from the UNFPA projection the site already holds. */
const EXAMPLE: ExampleTable = {
  csv: ['District,People per km²', ...POPULATION.districts.map((d) => [csvCell(d.name), Math.round(density(d))].join(','))].join('\n'),
  title: `People per km², ${POPULATION_YEAR}`,
  source: `UNFPA projection for ${POPULATION_YEAR} (CC BY 3.0 IGO), runs above the 2021 census; areas by OnNepal`,
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Put your own data on a map of Nepal',
  url: 'https://onnepal.com/map-your-data',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Any',
  description: 'Matches a table of figures by district to Nepal’s 77 districts, whatever the spelling, and draws a map to download.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'NPR' },
};

export default function MapYourDataPage() {
  return (
    <main>
      <ToolsFrame path="/map-your-data">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> For researchers · तथ्याङ्क नक्सामा</div>
        <h1 className="page-hero-title">Put your own data <em>on the map.</em></h1>
        <p className="page-hero-sub">
          A table of figures by district, in English or Nepali and spelled any common way, becomes a map of Nepal&rsquo;s
          77 districts to put in a report: download it as SVG or PNG, with the table as matched.
        </p>
      </div>
      <div className="page-shell pb-24">
        <MapYourData example={EXAMPLE} />
        <section className="mt-12 max-w-3xl text-[0.95rem] text-[var(--ink-600)] grid gap-3" aria-labelledby="myd-about">
          <h2 id="myd-about" className="t-display text-xl text-[var(--ink-900)]">How names are matched</h2>
          <p>
            A name matches a district when, setting aside capitals, spaces, punctuation and the word &ldquo;district&rdquo;
            (or जिल्ला), it is one of the names we keep for it: the spelling of the official boundary files (Chitawan,
            Kabhrepalanchok), the common ones (Chitwan, Kavre, Kapilvastu, Tanahun) and the Nepali name. A name one letter
            off a long name is matched and listed for you to check; anything further is left out and the nearest district
            is suggested, never assumed. Nawalparasi and Rukum were each split in two in 2015, so their bare names match
            neither half: name the half (East or West).
          </p>
          <p>
            The map uses the 77 districts of the federal structure. Figures from before 2015 for Nawalparasi or Rukum cannot
            be placed on it without splitting them, which this tool does not do. The boundaries are Open Knowledge
            Nepal&rsquo;s (MIT licence), after the Survey Department, simplified for drawing at this size: fine for a figure,
            not for measuring. See <Link href="/districts">the districts</Link> for each one&rsquo;s own page, and
            {' '}<Link href="/data/sources">our sources</Link>.
          </p>
        </section>
      </div>
    </ToolsFrame>
    </main>
  );
}
