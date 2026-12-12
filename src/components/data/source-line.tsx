import { DATASET_SOURCES } from '@/lib/open-data';

/** Attribution + license + API pointer, one line under every dataset. */
export function SourceLine({ slug, note }: { slug: string; note?: string }) {
  const s = DATASET_SOURCES[slug];
  if (!s) return null;
  return (
    <p className="t-meta mt-3">
      Source:{' '}
      <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{s.name}</a>
      {' '}·{' '}
      {s.licenseUrl
        ? <a href={s.licenseUrl} target="_blank" rel="license noopener noreferrer" className="underline underline-offset-4">{s.license}</a>
        : s.license}
      {' '}· JSON:{' '}
      <a href={`/api/data/${slug}`} className="underline underline-offset-4">/api/data/{slug}</a>
      {note ? <> · {note}</> : null}
    </p>
  );
}
