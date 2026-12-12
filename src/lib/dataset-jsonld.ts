/**
 * Each dataset described in schema.org's Dataset vocabulary, so dataset
 * search engines can list it with its source, licence and downloads. Pure,
 * and tested. Everything comes from tables the site already keeps, so the
 * description cannot drift from the page: the source and licence
 * (`DATASET_SOURCES`), what to bear in mind and how often it is refreshed
 * (`src/lib/sources.ts`), and the CSV tables (`DATASET_TABLES`).
 *
 * The source is given as the creator and OnNepal as the publisher of this
 * copy. A licence is stated only where the source has a licence address;
 * otherwise the terms are in the description in words, and none is claimed.
 */
import { DATASET_SOURCES } from './open-data';
import { DATA_SOURCES } from './sources';
import { DATASET_TABLES, csvHref } from './data-csv';
import { NEIGHBOUR_COUNTRIES } from './neighbours';

const SITE = 'https://onnepal.com';

interface Download { '@type': 'DataDownload'; encodingFormat: string; contentUrl: string; name?: string }
export interface DatasetJsonLd {
  '@context': 'https://schema.org';
  '@type': 'Dataset';
  name: string;
  description: string;
  url: string;
  isAccessibleForFree: true;
  license?: string;
  creator: { '@type': 'Organization'; name: string; url: string };
  publisher: { '@type': 'Organization'; name: string; url: string };
  isBasedOn: string;
  spatialCoverage: { '@type': 'Place'; name: string };
  distribution: Download[];
}

export function datasetJsonLd(slug: string): DatasetJsonLd | null {
  if (!Object.hasOwn(DATASET_SOURCES, slug)) return null;
  const source = DATASET_SOURCES[slug];
  const row = DATA_SOURCES.find((r) => r.href === `/data/${slug}`);
  if (!row) return null;
  const name = /^Nepal\b/.test(row.what) ? row.what : `${row.what} in Nepal`;
  const refreshed = row.fresh.charAt(0).toLowerCase() + row.fresh.slice(1);
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name,
    description: `${name}, from ${source.name}, as shown on OnNepal. ${row.mind} Terms: ${source.license}. Refreshed ${refreshed}.`,
    url: `${SITE}/data/${slug}`,
    isAccessibleForFree: true,
    ...(source.licenseUrl ? { license: source.licenseUrl } : {}),
    creator: { '@type': 'Organization', name: source.name, url: source.url },
    publisher: { '@type': 'Organization', name: 'OnNepal', url: SITE },
    isBasedOn: source.url,
    spatialCoverage: { '@type': 'Place', name: slug === 'neighbours' ? NEIGHBOUR_COUNTRIES.map((c) => c.name).join(', ') : 'Nepal' },
    distribution: [
      { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE}/api/data/${slug}` },
      ...(DATASET_TABLES[slug] ?? []).map((t): Download => ({ '@type': 'DataDownload', encodingFormat: 'text/csv', name: t.title, contentUrl: `${SITE}${csvHref(slug, t.key)}` })),
    ],
  };
}

/** JSON for a script tag: a "<" inside a string must not be able to close the script. */
export function jsonLdScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
