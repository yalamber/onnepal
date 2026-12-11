import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { listPublishedPhotos } from '@/lib/db/queries/member-photos';
import { parsePlace } from '@/lib/member-photo-places';
import { buildGallery, galleryPlaceGroups } from '@/lib/photos/gallery-items';
import { parseShow } from '@/lib/photos/gallery';
import { kathmanduToday } from '@/lib/city-posts';
import { PhotoGallery } from '@/components/photos/photo-gallery';
import { PhotoCredit } from '@/components/photos/photo-credit';
import '@/components/photos/photos.css';

// Read fresh each time: a photo its member withdraws, or an admin takes down, goes at once.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Photos of Nepal: treks, towns and the cities where Nepalis live',
  description: 'A gallery of Nepal: its treks and towns, and the cities abroad where Nepalis live. Every photo is credited and free to reuse under its Creative Commons licence. Members can share their own.',
  alternates: { canonical: 'https://onnepal.com/photos' },
};

export default async function PhotosPage({ searchParams }: { searchParams: Promise<{ place?: string; show?: string }> }) {
  const { place: wantedPlace, show: wantedShow } = await searchParams;
  const place = parsePlace(wantedPlace);
  const db = getDb(getD1Database());
  const members = await listPublishedPhotos(db, { limit: 200 });
  const items = buildGallery({ members, day: kathmanduToday() });
  const places = galleryPlaceGroups(items);
  const placeCount = places.reduce((n, g) => n + g.options.length, 0);
  // Today's photo: the first of the day's order that is wide enough to sit across the page.
  const today = items.find((i) => i.from === 'commons' && i.w / i.h >= 1.4) ?? items.find((i) => i.from === 'commons');

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> {items.length} photos · {placeCount} places</div>
        <h1 className="page-hero-title">Nepal, <em>in photos.</em></h1>
        <p className="page-hero-sub">
          The treks, the towns, and the cities abroad where Nepalis live. Every photo names its photographer and is
          free to reuse under its Creative Commons licence. Have one of your own? Add it.
        </p>
        <div className="flex flex-wrap gap-3 mt-6">
          <Link href="/photos/submit" className="btn btn-primary">Share a photo</Link>
          <a href="#gallery" className="btn btn-ghost">Browse the gallery</a>
        </div>
      </div>

      <div className="page-shell pb-24">
        {today && (
          <figure className="pg-today">
            <Link href={today.placeHref ?? '/photos'} className="pg-today-img" aria-label={`${today.caption}: open the ${today.placeName} page`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={today.large}
                srcSet={`${today.small} 800w, ${today.large} 1600w`}
                sizes="(max-width: 1008px) 100vw, 960px"
                width={today.w}
                height={today.h}
                alt={today.caption}
                fetchPriority="high"
                decoding="async"
              />
            </Link>
            <figcaption>
              <span className="pg-today-tag">
                Today&rsquo;s photo{today.placeName && today.placeHref && <>, from <Link href={today.placeHref}>{today.placeName}</Link></>}
              </span>
              <span className="pg-today-cap">{today.caption}</span>
              <span className="pg-today-credit"><PhotoCredit item={today} /></span>
            </figcaption>
          </figure>
        )}

        <div id="gallery" className="pg-anchor">
          <PhotoGallery
            items={today ? [...items.filter((i) => i !== today), today] : items}
            places={places}
            initial={{ show: parseShow(wantedShow), place: place && place !== 'invalid' ? `${place.kind}:${place.slug}` : '' }}
          />
        </div>

        <p className="mpf-foot">
          Photos chosen for a page come from Wikimedia Commons and carry their photographer&rsquo;s licence. Members&rsquo;
          photos are checked by OnNepal before they appear and are licensed CC BY 4.0. Reuse any of them with the
          credit shown.
        </p>
      </div>
    </main>
  );
}
