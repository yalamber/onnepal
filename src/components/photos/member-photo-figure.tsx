import Link from 'next/link';
import { MEMBER_LICENCE, memberPhotoUrl, takenOnLabel, type MemberPhoto } from '@/lib/member-photos';
import '../photo-figure.css';

/** A member's photo at the head of a page: caption, and credit under CC BY 4.0. */
export function MemberPhotoFigure({ photo, priority = false }: { photo: MemberPhoto; priority?: boolean }) {
  const when = takenOnLabel(photo.takenOn);
  return (
    <figure className="photo-fig">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={memberPhotoUrl(photo.key, 1600)}
        srcSet={`${memberPhotoUrl(photo.key, 800)} 800w, ${memberPhotoUrl(photo.key, 1600)} 1600w`}
        sizes="(max-width: 1008px) 100vw, 960px"
        width={photo.w}
        height={photo.h}
        alt={photo.caption}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
      />
      <figcaption>
        <span className="photo-cap">{photo.caption}{when ? `, ${when}` : ''}</span>
        <span className="photo-credit">
          Photo: {photo.by},{' '}
          <a href={MEMBER_LICENCE.url} target="_blank" rel="noopener noreferrer license">{MEMBER_LICENCE.name}</a>,{' '}
          shared on <Link href="/photos">OnNepal</Link>.
        </span>
      </figcaption>
    </figure>
  );
}
