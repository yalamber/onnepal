import { DATASET_SOURCES } from '@/lib/open-data';
import { DATASET_TABLES, csvHref } from '@/lib/data-csv';
import { datasetJsonLd, jsonLdScript } from '@/lib/dataset-jsonld';

/**
 * Attribution + license + API pointer + spreadsheet downloads, one line under every dataset.
 * It also carries the dataset's description for dataset search engines (schema.org Dataset),
 * so a dataset page describes itself exactly once: render one SourceLine a page.
 */
export function SourceLine({ slug, note }: { slug: string; note?: string }) {
  const s = DATASET_SOURCES[slug];
  if (!s) return null;
  const tables = DATASET_TABLES[slug] ?? [];
  const described = datasetJsonLd(slug);
  return (
    <p className="t-meta mt-3">
      {described && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(described) }} />}
      Source:{' '}
      <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{s.name}</a>
      {' '}·{' '}
      {s.licenseUrl
        ? <a href={s.licenseUrl} target="_blank" rel="license noopener noreferrer" className="underline underline-offset-4">{s.license}</a>
        : s.license}
      {' '}· JSON:{' '}
      <a href={`/api/data/${slug}`} className="underline underline-offset-4">/api/data/{slug}</a>
      {tables.length > 0 && (
        <>
          {' '}· CSV:{' '}
          {tables.map((t, i) => (
            <span key={t.key}>
              {i > 0 ? ', ' : ''}
              <a href={csvHref(slug, t.key)} download aria-label={`${t.title}: download as a CSV file`} className="underline underline-offset-4">{tables.length === 1 ? 'download' : t.title}</a>
            </span>
          ))}
        </>
      )}
      {note ? <> · {note}</> : null}
    </p>
  );
}
