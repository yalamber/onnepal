'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Combobox } from '@/components/ui/combobox';
import type { OptionGroup } from '@/lib/ui/combobox';
import { SHOWS, SHOW_LABEL, creditText, filterGallery, galleryCounts, tileCredit, type GalleryItem, type GalleryShow } from '@/lib/photos/gallery';
import { PhotoViewer } from './photo-viewer';
import './photos.css';

/** How many photos are laid out at first, and added by "Show more". */
const PAGE = 36;

/**
 * The gallery: filter by kind of place or by one place, photos in rows
 * that keep each one's shape, and a viewer that opens over the page. The
 * filters live in the address (?show=, ?place=) so a view can be shared.
 */
export function PhotoGallery({ items, places, initial }: {
  items: GalleryItem[];
  places: OptionGroup[];
  initial: { show: GalleryShow; place: string };
}) {
  const [show, setShow] = useState<GalleryShow>(initial.show);
  // A place from the address that has no photo is not a filter anyone can see or clear: start without it.
  const [place, setPlace] = useState(() => (places.some((g) => g.options.some((o) => o.value === initial.place)) ? initial.place : ''));
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<number | null>(null);

  // Counted within the chosen place, so a button never promises photos its filter does not have.
  const counts = useMemo(() => galleryCounts(filterGallery(items, { show: 'all', place })), [items, place]);
  const found = useMemo(() => filterGallery(items, { show, place }), [items, show, place]);
  const placeName = useMemo(() => places.flatMap((g) => g.options).find((o) => o.value === place)?.label ?? '', [places, place]);

  // Keep the address in step with the filters, without adding to the back button's history.
  useEffect(() => {
    const q = new URLSearchParams();
    if (show !== 'all') q.set('show', show);
    if (place) q.set('place', place);
    const s = q.toString();
    const next = `${window.location.pathname}${s ? `?${s}` : ''}${window.location.hash}`;
    // Only when it differs, and with the page's own history state kept (the router stores the scroll position there).
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, '', next);
  }, [show, place]);

  const change = (next: { show?: GalleryShow; place?: string }) => {
    if (next.show !== undefined) setShow(next.show);
    if (next.place !== undefined) setPlace(next.place);
    setLimit(PAGE);
    setOpen(null);
  };

  const shown = found.slice(0, limit);
  const left = found.length - shown.length;

  return (
    <div className="pg">
      <div className="pg-bar">
        <div className="pg-shows" role="group" aria-label="Which photos to show">
          {SHOWS.map((s) => (
            <button key={s} type="button" className="pg-show" aria-pressed={show === s} onClick={() => change({ show: s })}>
              {SHOW_LABEL[s]} <span className="pg-n">{counts[s]}</span>
            </button>
          ))}
        </div>
        <Combobox className="pg-place" label="One place" groups={places} value={place} onChange={(v) => change({ place: v })} placeholder="Any trek, town or city" />
      </div>

      <p className="pg-count">
        <span role="status">
          {show !== 'all' ? `${SHOW_LABEL[show]}: ` : ''}
          {found.length === 0 ? 'no photos here yet.' : `${found.length} photo${found.length === 1 ? '' : 's'}${placeName ? ` of ${placeName}` : ''}`}
        </span>
        {(show !== 'all' || place) && <button type="button" className="pg-reset" onClick={() => change({ show: 'all', place: '' })}>Show all photos</button>}
      </p>

      {found.length === 0 && (
        <p className="mp-empty">
          {show === 'members' ? 'No member has shared one for this yet.' : 'Nothing matches those two filters together.'}{' '}
          <Link href={`/photos/submit${place ? `?place=${encodeURIComponent(place)}` : ''}`} className="underline underline-offset-4 text-[var(--accent)]">
            Share {placeName ? `your photo of ${placeName}` : 'the first one'}
          </Link>.
        </p>
      )}

      <ul className="pg-grid">
        {shown.map((p, i) => (
          <li key={p.id} className="pg-item" style={{ '--r': (p.w / p.h).toFixed(4) } as React.CSSProperties}>
            <button type="button" className="pg-open" onClick={() => setOpen(i)} aria-label={`${p.caption}${p.placeName ? `, ${p.placeName}` : ''}. ${creditText(p)}. Open the photo.`}>
              {/* Our own copies at fixed sizes on R2: nothing for an image optimiser to add. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.small} width={p.w} height={p.h} alt={p.caption} loading={i < 4 ? 'eager' : 'lazy'} decoding="async" />
              {p.from === 'member' && <span className="pg-badge">Member photo</span>}
              <span className="pg-over">
                <span className="pg-where">{p.placeName ?? p.caption}</span>
                <span className="pg-by">{tileCredit(p)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {left > 0 && (
        <p className="pg-more">
          <button type="button" className="btn btn-ghost" onClick={() => setLimit((n) => n + PAGE)}>Show {Math.min(PAGE, left)} more</button>
          <span className="pg-left">{left} not shown yet</span>
        </p>
      )}

      <PhotoViewer items={found} index={open} onStep={(to) => { setOpen(to); if (to >= limit) setLimit(to + 1); }} onClose={() => setOpen(null)} />
    </div>
  );
}
