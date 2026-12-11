import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { listPublishedPhotos, publishedPlaces } from '@/lib/db/queries/member-photos';
import { parsePlace, placeLabel } from '@/lib/member-photo-places';
import { PhotoTile } from '@/components/photos/photo-tile';
import '@/components/photos/photos.css';

// Read fresh each time: a photo its member withdraws, or an admin takes down, goes at once.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Photos of Nepal from members',
  description: 'Photos of treks, towns and the cities where Nepalis live, shared by OnNepal members under CC BY 4.0. Free to reuse with credit.',
  alternates: { canonical: 'https://onnepal.com/photos' },
};

export default async function PhotosPage({ searchParams }: { searchParams: Promise<{ place?: string }> }) {
  const { place: wanted } = await searchParams;
  const place = parsePlace(wanted);
  const filter = place && place !== 'invalid' ? `${place.kind}:${place.slug}` : undefined;
  const db = getDb(getD1Database());
  const [photos, places] = await Promise.all([listPublishedPhotos(db, { place: filter, limit: 120 }), publishedPlaces(db)]);
  const chips = places
    .map((p) => ({ ...p, name: placeLabel(p.place) }))
    .filter((p): p is typeof p & { name: string } => !!p.name)
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, 24);

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Shared by members</div>
        <h1 className="page-hero-title">Photos of <em>Nepal.</em></h1>
        <p className="page-hero-sub">
          Treks, towns and the cities abroad where Nepalis live, photographed by OnNepal members. Every photo is
          free to reuse under CC BY 4.0, with credit to the photographer.
        </p>
        <div className="flex flex-wrap gap-3 mt-6">
          <Link href="/photos/submit" className="btn btn-primary">Share a photo</Link>
          <Link href="/treks" className="btn btn-ghost">Treks</Link>
        </div>
      </div>

      <div className="page-shell pb-24">
        {chips.length > 0 && (
          <nav className="mp-filter" aria-label="Photos of one place">
            <Link className="mp-chip" href="/photos" aria-current={!filter}>All</Link>
            {chips.map((c) => (
              <Link key={c.place} className="mp-chip" href={`/photos?place=${encodeURIComponent(c.place)}`} aria-current={filter === c.place}>
                {c.name} <span className="t-meta">{c.n}</span>
              </Link>
            ))}
          </nav>
        )}

        {photos.length > 0 ? (
          <ul className="mp-grid">{photos.map((p) => <PhotoTile key={p.id} photo={p} />)}</ul>
        ) : (
          <p className="mp-empty">
            {filter ? 'No photos of this place yet.' : 'No member photos yet.'}{' '}
            <Link href="/photos/submit" className="underline underline-offset-4 text-[var(--accent)]">Be the first to share one</Link>.
          </p>
        )}

        <p className="mpf-foot">
          Photos are shared by members and checked by OnNepal before they appear. Each is the member&rsquo;s own and
          is licensed CC BY 4.0: reuse it with the credit shown.
        </p>
      </div>
    </main>
  );
}
