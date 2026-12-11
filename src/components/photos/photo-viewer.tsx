'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { GalleryItem } from '@/lib/photos/gallery';
import { PhotoCredit } from './photo-credit';

/**
 * One photo at a time, large, over the page: its caption, place and full
 * credit, with previous and next. Arrow keys step, Escape closes, and
 * focus goes back to the photo it was opened from.
 */
export function PhotoViewer({ items, index, onStep, onClose }: {
  items: GalleryItem[];
  /** Which of `items` is shown; null when closed. */
  index: number | null;
  onStep: (to: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const item = index != null ? items[index] : undefined;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (item && !d.open) d.showModal();
    if (!item && d.open) d.close();
  }, [item]);

  // The page behind does not scroll while a photo is open.
  useEffect(() => {
    if (!item) return;
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => { root.style.overflow = was; };
  }, [item]);

  const step = (by: number) => { if (index != null && items.length > 1) onStep((index + by + items.length) % items.length); };

  return (
    <dialog
      ref={ref}
      className="pv"
      aria-label={item ? `Photo: ${item.caption}` : 'Photo'}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      }}
    >
      {item && index != null && (
        <div className="pv-frame">
          <div className="pv-top">
            <span className="pv-n" aria-live="polite">{index + 1} of {items.length}</span>
            <button type="button" className="pv-btn" onClick={onClose} aria-label="Close" title="Close (Esc)"><X aria-hidden="true" /></button>
          </div>
          <figure className="pv-fig">
            <div className="pv-stage">
              {/* The small copy shows at once while the large one arrives. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={item.id} src={item.large} width={item.w} height={item.h} alt={item.caption} style={{ backgroundImage: `url("${item.small}")` }} decoding="async" />
              {items.length > 1 && (
                <>
                  <button type="button" className="pv-btn pv-prev" onClick={() => step(-1)} aria-label="Previous photo" title="Previous (←)"><ChevronLeft aria-hidden="true" /></button>
                  <button type="button" className="pv-btn pv-next" onClick={() => step(1)} aria-label="Next photo" title="Next (→)"><ChevronRight aria-hidden="true" /></button>
                </>
              )}
            </div>
            <figcaption className="pv-cap">
              <p className="pv-title t-display">{item.caption}</p>
              <p className="pv-where">
                {item.placeName && item.placeHref && <Link href={item.placeHref}>{item.placeName}</Link>}
                {item.placeName && item.taken ? ', ' : ''}{item.taken}
              </p>
              <p className="pv-credit"><PhotoCredit item={item} /></p>
            </figcaption>
          </figure>
        </div>
      )}
    </dialog>
  );
}
