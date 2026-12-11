import { photoUrl, type Photo } from '@/lib/photos/credit';
import './photo-figure.css';

/** "https://commons.wikimedia.org/wiki/File:A_b.jpg" → "A b.jpg": the work's title, which older CC licences ask to be given. */
function fileName(source: string): string {
  try {
    return decodeURIComponent(source.split('/wiki/File:')[1] ?? '').replace(/_/g, ' ');
  } catch {
    return '';
  }
}

/**
 * A photo from Wikimedia Commons with its caption and credit: who took
 * it, the licence (linked), where the original is, and that our copy has
 * been changed (the licences ask for all four). `priority` is for a photo
 * at the top of a page.
 */
export function PhotoFigure({ photo, priority = false }: { photo: Photo; priority?: boolean }) {
  return (
    <figure className="photo-fig">
      {/* Our own copies at two fixed sizes, served from R2: nothing for an image optimiser to add. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photoUrl(photo.key, 1600)}
        srcSet={`${photoUrl(photo.key, 800)} 800w, ${photoUrl(photo.key, 1600)} 1600w`}
        sizes="(max-width: 1008px) 100vw, 960px"
        width={photo.w}
        height={photo.h}
        alt={photo.caption}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
      />
      <figcaption>
        <span className="photo-cap">{photo.caption}</span>
        <span className="photo-credit">
          Photo: {photo.author ? `${photo.author}, ` : ''}
          {photo.licenceUrl ? <a href={photo.licenceUrl} target="_blank" rel="noopener noreferrer license">{photo.licence}</a> : photo.licence}, via{' '}
          <a href={photo.source} target="_blank" rel="noopener noreferrer" title={`Original: ${fileName(photo.source)}`}>Wikimedia Commons</a>. Resized and cropped.
        </span>
      </figcaption>
    </figure>
  );
}
