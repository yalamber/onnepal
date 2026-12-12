import { describe, expect, test } from 'vitest';
import { datasetJsonLd, jsonLdScript } from '@/lib/dataset-jsonld';
import { DATASET_SOURCES } from '@/lib/open-data';
import { DATASET_TABLES } from '@/lib/data-csv';

describe('a dataset described for dataset search engines', () => {
  test('every dataset has a description they will accept', () => {
    for (const slug of Object.keys(DATASET_SOURCES)) {
      const d = datasetJsonLd(slug)!;
      expect(d, slug).not.toBeNull();
      expect(d['@context']).toBe('https://schema.org');
      expect(d['@type']).toBe('Dataset');
      expect(d.name.length, slug).toBeGreaterThan(8);
      // Google's dataset search asks for 50 to 5,000 characters.
      expect(d.description.length, slug).toBeGreaterThanOrEqual(50);
      expect(d.description.length, slug).toBeLessThanOrEqual(5000);
      expect(d.url).toBe(`https://onnepal.com/data/${slug}`);
      expect(d.isAccessibleForFree).toBe(true);
    }
  });
  test('the source is the creator, OnNepal the publisher, and the licence is its address where it has one', () => {
    const population = datasetJsonLd('population')!;
    expect(population.creator).toEqual({ '@type': 'Organization', name: DATASET_SOURCES.population.name, url: DATASET_SOURCES.population.url });
    expect(population.publisher).toEqual({ '@type': 'Organization', name: 'OnNepal', url: 'https://onnepal.com' });
    expect(population.license).toBe('https://creativecommons.org/licenses/by/3.0/igo/');
    expect(population.isBasedOn).toBe(DATASET_SOURCES.population.url);
    // A source with no licence address: the terms are in words in the description, and no licence is claimed.
    const forex = datasetJsonLd('forex')!;
    expect('license' in forex).toBe(false);
    expect(forex.description).toContain(DATASET_SOURCES.forex.license);
  });
  test('what to bear in mind is in the description: a model is called a model', () => {
    expect(datasetJsonLd('rivers')!.description).toMatch(/not gauge readings or flood warnings/);
    expect(datasetJsonLd('population')!.description).toMatch(/projection/);
    expect(datasetJsonLd('hospitals')!.description).toMatch(/not a register/);
  });
  test('the downloads: the JSON, and every CSV table, as full addresses', () => {
    for (const slug of Object.keys(DATASET_SOURCES)) {
      const files = datasetJsonLd(slug)!.distribution;
      expect(files[0]).toEqual({ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `https://onnepal.com/api/data/${slug}` });
      const csv = files.filter((f) => f.encodingFormat === 'text/csv');
      expect(csv.length, slug).toBe(DATASET_TABLES[slug].length);
      for (const f of csv) expect(f.contentUrl.startsWith(`https://onnepal.com/api/data/${slug}.csv`), f.contentUrl).toBe(true);
    }
    const population = datasetJsonLd('population')!.distribution;
    expect(population.map((f) => f.contentUrl)).toEqual([
      'https://onnepal.com/api/data/population', 'https://onnepal.com/api/data/population.csv', 'https://onnepal.com/api/data/population.csv?table=provinces',
    ]);
  });
  test('it is about Nepal, except the comparison, which names its countries', () => {
    expect(datasetJsonLd('gold')!.spatialCoverage).toEqual({ '@type': 'Place', name: 'Nepal' });
    expect(datasetJsonLd('neighbours')!.spatialCoverage).toEqual({ '@type': 'Place', name: 'Nepal, India, China, Afghanistan, Bangladesh, Bhutan, Maldives, Pakistan, Sri Lanka' });
  });
  test('something that is not a dataset has none', () => {
    expect(datasetJsonLd('nope')).toBeNull();
    expect(datasetJsonLd('constructor')).toBeNull();
  });
  test('written into a page so that nothing in it can close the script', () => {
    expect(jsonLdScript({ a: '</script><script>alert(1)</script>', b: 'x & y' })).toBe('{"a":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>","b":"x & y"}');
  });
});
