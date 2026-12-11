import Link from 'next/link';
import { MEMBER_LICENCE, memberPhotoUrl, takenOnLabel, type MemberPhoto } from '@/lib/member-photos';
import { placeHrefFromParts } from './place-href';

/** One member photo in a grid: the picture (opening the large copy), caption, and credit. */
export function PhotoTile({ photo, showPlace = true }: { photo: MemberPhoto; showPlace?: boolean }) {
  const when = takenOnLabel(photo.takenOn);
  const href = placeHrefFromParts(photo.place);
  return (
    <li className="mp-tile" id={`photo-${photo.id}`}>
      <a className="mp-img" href={memberPhotoUrl(photo.key, 1600)} target="_blank" rel="noopener noreferrer" aria-label={`${photo.caption}: open the large photo`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={memberPhotoUrl(photo.key, 800)} width={photo.w} height={photo.h} alt={photo.caption} loading="lazy" decoding="async" />
      </a>
      <p className="mp-cap">{photo.caption}</p>
      <p className="mp-meta">
        {showPlace && photo.placeName && href && <><Link href={href}>{photo.placeName}</Link>{when ? `, ${when}` : ''}. </>}
        {!(showPlace && photo.placeName) && when ? `${when}. ` : ''}
        Photo: {photo.by}, <a href={MEMBER_LICENCE.url} target="_blank" rel="noopener noreferrer license">{MEMBER_LICENCE.name}</a>
      </p>
    </li>
  );
}
