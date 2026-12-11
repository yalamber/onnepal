'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Pause, Play, X } from 'lucide-react';
import type { Map as MlMap, Popup } from 'maplibre-gl';
import { STORY_LABEL, fanOut, nextVisible, storyTime, type MapStory } from '@/lib/home/map-stories';
import './map-stories.css';

/** How long each card stays up. The progress line in the stylesheet runs for the same time. */
const SHOW_MS = 7000;

const ALL_HREF: Partial<Record<MapStory['kind'], { href: string; label: string }>> = {
  quake: { href: '#o=provinces,quakes', label: 'Show every earthquake' },
  fire: { href: '#o=provinces,fires', label: 'Show every hotspot' },
};

/**
 * The latest earthquakes, fires, headlines and voices as pins on the
 * homepage map, with a card that visits them in turn. It stops as soon as
 * the visitor takes hold of the map, and does not move on its own for
 * people who ask for reduced motion.
 */
export function MapStories({ map, ml, stories, toolActiveRef }: {
  map: MlMap;
  ml: typeof import('maplibre-gl');
  stories: MapStory[];
  toolActiveRef: React.RefObject<boolean>;
}) {
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false); // pointer or focus is on the card
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const node = useMemo(() => document.createElement('div'), []);
  const popupRef = useRef<Popup | null>(null);
  const dotsRef = useRef<HTMLButtonElement[]>([]);

  /** In the part of the map that is not under the tools, the panel or the phone's sheet. */
  const inView = useCallback((s: MapStory) => {
    const box = map.getContainer();
    const p = map.project([s.lon, s.lat]);
    const narrow = box.clientWidth < 640;
    const inset = parseFloat(getComputedStyle(box).getPropertyValue('--nmap-inset-bottom')) || 0;
    return p.x > (narrow ? 20 : 104) && p.x < box.clientWidth - 20 && p.y > 64 && p.y < box.clientHeight - inset - 40;
  }, [map]);

  const show = useCallback((i: number) => { setActive(i); setOpen(i >= 0); }, []);
  const next = useCallback(() => show(nextVisible(stories, active, inView)), [stories, active, inView, show]);

  // A pin for every story; pressing one opens its card and stops the tour.
  useEffect(() => {
    const markers = stories.map((s, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'hms-dot';
      el.dataset.kind = s.kind;
      el.setAttribute('aria-label', `${STORY_LABEL[s.kind]}: ${s.title}`);
      el.addEventListener('click', (e) => { e.stopPropagation(); setPlaying(false); show(i); });
      return new ml.Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(map);
    });
    dotsRef.current = markers.map((m) => m.getElement() as HTMLButtonElement);
    // Pins that overlap at this zoom are fanned out; redone when the zoom changes.
    const layout = () => {
      const shifts = fanOut(stories.map((s) => { const p = map.project([s.lon, s.lat]); return [p.x, p.y]; }));
      markers.forEach((m, i) => m.setOffset(shifts[i]));
    };
    layout();
    map.on('zoomend', layout);
    map.on('resize', layout);
    return () => { map.off('zoomend', layout); map.off('resize', layout); markers.forEach((m) => m.remove()); dotsRef.current = []; };
  }, [map, ml, stories, show]);

  useEffect(() => {
    dotsRef.current.forEach((el, i) => { el.dataset.active = String(open && i === active); });
  }, [active, open, stories]);

  // The card rides on a map popup, which keeps it beside its pin and inside the map's edges.
  useEffect(() => {
    const s = open ? stories[active] : undefined;
    if (!s) { popupRef.current?.remove(); popupRef.current = null; return; }
    if (!popupRef.current) {
      popupRef.current = new ml.Popup({ closeButton: false, closeOnClick: false, closeOnMove: false, focusAfterOpen: false, offset: 30, maxWidth: 'none', className: 'hms-popup' })
        .setDOMContent(node);
    }
    popupRef.current.setLngLat([s.lon, s.lat]).addTo(map);
  }, [active, open, stories, map, ml, node]);
  useEffect(() => () => { popupRef.current?.remove(); popupRef.current = null; }, []);

  // Start once the map has settled.
  useEffect(() => {
    const t = window.setTimeout(() => { if (!toolActiveRef.current) show(nextVisible(stories, -1, inView)); }, 1400);
    return () => window.clearTimeout(t);
  }, [stories, inView, show, toolActiveRef]);

  // The tour: on to the next pin in view every few seconds.
  useEffect(() => {
    if (!playing || !open || held || reduced) return;
    const t = window.setTimeout(() => {
      if (document.visibilityState === 'hidden') return;
      if (toolActiveRef.current) { setOpen(false); setPlaying(false); return; }
      next();
    }, SHOW_MS);
    return () => window.clearTimeout(t);
  }, [playing, open, held, reduced, next, toolActiveRef]);

  // The visitor takes over: the tour stops when they move the map, and the card closes when they click it.
  useEffect(() => {
    const byHand = (e: { originalEvent?: unknown }) => { if (e.originalEvent) setPlaying(false); };
    const onClick = () => { setPlaying(false); setOpen(false); };
    map.on('dragstart', byHand);
    map.on('zoomstart', byHand);
    map.on('rotatestart', byHand);
    map.on('pitchstart', byHand);
    map.on('click', onClick);
    return () => {
      map.off('dragstart', byHand);
      map.off('zoomstart', byHand);
      map.off('rotatestart', byHand);
      map.off('pitchstart', byHand);
      map.off('click', onClick);
    };
  }, [map]);

  if (stories.length === 0) return null;
  const s = open ? stories[active] : undefined;
  const all = s ? ALL_HREF[s.kind] : undefined;
  const when = s ? storyTime(s.whenMs, Date.now()) : null;

  return (
    <>
      {!open && (
        <button type="button" className="nmap-card hms-chip" onClick={() => { setPlaying(!reduced); show(nextVisible(stories, active, inView)); }}>
          <span className="hms-chip-dot" aria-hidden="true" />
          Latest on the map
          <span className="hms-chip-n">{stories.length}</span>
        </button>
      )}
      {s && createPortal(
        <article
          key={s.id}
          className="hms-card"
          data-kind={s.kind}
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          <header className="hms-head">
            <span className="hms-kind"><span className="hms-swatch" aria-hidden="true" />{STORY_LABEL[s.kind]}{s.kind === 'news' && s.place ? `, ${s.place}` : ''}</span>
            {when && s.whenMs != null && <time dateTime={new Date(s.whenMs).toISOString()}>{when}</time>}
          </header>
          <a
            className={`hms-title ${s.lang === 'np' ? 't-deva' : 't-display'}`}
            lang={s.lang === 'np' ? 'ne' : undefined}
            href={s.href}
            {...(s.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {s.title}
          </a>
          <p className="hms-detail">{s.detail}{s.external ? ' (opens their site)' : ''}</p>
          {all && <p className="hms-detail"><a className="hms-all" href={all.href}>{all.label}</a></p>}
          <footer className="hms-foot">
            <span className="hms-count">{active + 1} of {stories.length}</span>
            {!reduced && (
              <button type="button" className="hms-btn" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause the tour' : 'Resume the tour'} title={playing ? 'Pause' : 'Resume'}>
                {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              </button>
            )}
            <button type="button" className="hms-btn" onClick={next} aria-label="Next" title="Next"><ChevronRight aria-hidden="true" /></button>
            <button type="button" className="hms-btn" onClick={() => { setOpen(false); setPlaying(false); }} aria-label="Close" title="Close"><X aria-hidden="true" /></button>
          </footer>
          {playing && !reduced && <span className="hms-progress" data-held={held} aria-hidden="true" />}
        </article>,
        node,
      )}
    </>
  );
}
