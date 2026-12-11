'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { MemberPhoto } from '@/lib/member-photos';
import { MemberPhotoFigure } from './member-photo-figure';
import { PhotoTile } from './photo-tile';
import './photos.css';

interface PlaceData { featured: MemberPhoto | null; photos: MemberPhoto[] }

// One request per place at a time, shared by the page photo and the strip. Fetched in the
// browser and never cached, so a photo that is withdrawn or taken down is gone at once although
// the page itself is cached.
const requests = new Map<string, Promise<PlaceData>>();
function load(place: string): Promise<PlaceData> {
  let p = requests.get(place);
  if (!p) {
    p = fetch(`/api/photos?place=${encodeURIComponent(place)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { featured: null, photos: [] }))
      .then((d) => d as PlaceData)
      .catch(() => ({ featured: null, photos: [] }))
      .finally(() => requests.delete(place)); // shared by the requests made together, not kept
    requests.set(place, p);
  }
  return p;
}

function usePlacePhotos(place: string): PlaceData | null {
  const [data, setData] = useState<PlaceData | null>(null);
  useEffect(() => {
    let live = true;
    load(place).then((d) => { if (live) setData(d); });
    return () => { live = false; };
  }, [place]);
  return data;
}

/**
 * The photo at the head of a trek or city page: a member's photo when one
 * has been chosen for the page, otherwise what the page already has
 * (`children`: the Commons photo, or nothing).
 */
export function PageHeroPhoto({ place, className, children }: { place: string; className?: string; children?: React.ReactNode }) {
  const data = usePlacePhotos(place);
  if (data?.featured) {
    const figure = <MemberPhotoFigure photo={data.featured} priority />;
    return className ? <div className={className}>{figure}</div> : figure;
  }
  return <>{children}</>;
}

/** "Photos from members" on a trek or city page, with a link to add one. */
export function MemberPhotoStrip({ place, placeName, headingClass }: { place: string; placeName: string; headingClass?: string }) {
  const data = usePlacePhotos(place);
  const photos = data?.photos ?? [];
  return (
    <section className="mp-strip" aria-labelledby="mp-strip-h">
      <div className="mp-strip-head">
        <h2 id="mp-strip-h" className={headingClass}>Photos from members</h2>
        <Link className="mp-add" href={`/photos/submit?place=${encodeURIComponent(place)}`}>Share your photo of {placeName}</Link>
      </div>
      {photos.length > 0
        ? <ul className="mp-grid">{photos.slice(0, 8).map((p) => <PhotoTile key={p.id} photo={p} showPlace={false} />)}</ul>
        : <p className="mp-empty">{!data ? 'Loading…' : data.featured
          ? `The photo at the top of this page is a member’s. No others of ${placeName} yet: share yours.`
          : `No member photos of ${placeName} yet. Been there? Share one: it is checked before it appears.`}</p>}
    </section>
  );
}
