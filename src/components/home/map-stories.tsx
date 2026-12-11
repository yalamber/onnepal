'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Pause, Play, X } from 'lucide-react';
import type { Map as MlMap, Popup } from 'maplibre-gl';
// The browser half only: map-stories.ts carries the town list and stays on the server.
import { STORY_LABEL, fanOut, nextVisible, storyTime, type MapStory } from '@/lib/home/story-view';
import './map-stories.css';

/** How long each card stays up. The progress line in the stylesheet runs for the same time. */
const SHOW_MS = 7000;
/** Gap between a pin and its card. */
const OFFSET = 30;

const ALL_HREF: Partial<Record<MapStory['kind'], { href: string; label: string }>> = {
  quake: { href: '#o=provinces,quakes', label: 'Show every earthquake' },
  fire: { href: '#o=provinces,fires', label: 'Show every hotspot' },
};

type Anchor = 'bottom' | 'top' | 'left' | 'right' | 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
type Rect = { l: number; t: number; r: number; b: number };
const ANCHORS: Anchor[] = ['bottom', 'top', 'left', 'right', 'bottom-left', 'bottom-right', 'top-left', 'top-right'];
const overlaps = (a: Rect, b: Rect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Where a card of size w×h would sit for a pin at (x, y) with each anchor. */
function cardRect(anchor: Anchor, x: number, y: number, w: number, h: number): Rect {
  const l = anchor === 'left' ? x + OFFSET : anchor === 'right' ? x - OFFSET - w : anchor.endsWith('left') ? x : anchor.endsWith('right') ? x - w : x - w / 2;
  const t = anchor.startsWith('bottom') ? y - OFFSET - h : anchor.startsWith('top') ? y + OFFSET : y - h / 2;
  return { l, t, r: l + w, b: t + h };
}

/**
 * The latest earthquakes, fires, headlines and voices as pins on the
 * homepage map, with a card that visits them in turn. It stops as soon as
 * the visitor takes hold of the map, waits while they are on the card, and
 * does not move on its own for people who ask for reduced motion.
 */
export function MapStories({ map, ml, stories, toolActiveRef }: {
  map: MlMap;
  ml: typeof import('maplibre-gl');
  stories: MapStory[];
  toolActiveRef: React.RefObject<boolean>;
}) {
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(true);
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const node = useMemo(() => document.createElement('div'), []);
  const popupRef = useRef<Popup | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const dotsRef = useRef<HTMLButtonElement[]>([]);
  /** The visitor has pressed a pin or taken hold of the map: the tour no longer starts by itself. */
  const touchedRef = useRef(false);
  const focusChipRef = useRef(false);

  /**
   * Which side of its pin a story's card fits on without covering the map's
   * own controls (tools, search, layers) or leaving the map; null when the
   * pin itself is out of view or under one of them.
   */
  const place = useCallback((s: MapStory): Anchor | null => {
    const box = map.getContainer();
    const frame = box.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(box).getPropertyValue('--nmap-inset-bottom')) || 0;
    const area: Rect = { l: 8, t: 8, r: box.clientWidth - 8, b: box.clientHeight - inset - 28 };
    const obstacles: Rect[] = [...(box.closest('.nmap')?.querySelectorAll('.nmap-tools, .nmap-search, .nmap-layers, .nmap-layers-toggle, .nmap-dock') ?? [])].map((el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left - frame.left - 8, t: r.top - frame.top - 8, r: r.right - frame.left + 8, b: r.bottom - frame.top + 8 };
    }).filter((r) => r.r > r.l && r.b > r.t);
    const p = map.project([s.lon, s.lat]);
    const pin: Rect = { l: p.x - 9, t: p.y - 9, r: p.x + 9, b: p.y + 9 };
    if (pin.l < area.l || pin.r > area.r || pin.t < area.t || pin.b > area.b || obstacles.some((o) => overlaps(pin, o))) return null;
    const w = cardRef.current?.offsetWidth || Math.min(288, box.clientWidth - 56);
    const h = Math.max(cardRef.current?.offsetHeight ?? 0, 176);
    return ANCHORS.find((a) => {
      const c = cardRect(a, p.x, p.y, w, h);
      return c.l >= area.l && c.r <= area.r && c.t >= area.t && c.b <= area.b && !obstacles.some((o) => overlaps(c, o));
    }) ?? null;
  }, [map]);
  const inView = useCallback((s: MapStory) => place(s) != null, [place]);

  const show = useCallback((i: number) => { setActive(i); setOpen(i >= 0); }, []);
  const next = useCallback(() => show(nextVisible(stories, active, inView)), [stories, active, inView, show]);
  const close = useCallback(() => { setOpen(false); setPlaying(false); }, []);

  // A pin for every story; pressing one opens its card and ends the tour.
  useEffect(() => {
    const markers = stories.map((s, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'hms-dot';
      el.dataset.kind = s.kind;
      const label = `${STORY_LABEL[s.kind]}: ${s.title}`;
      el.setAttribute('aria-label', label);
      el.title = label;
      el.addEventListener('click', (e) => {
        if (toolActiveRef.current) return; // a drawing tool owns clicks: let this one through to the map
        e.stopPropagation();
        touchedRef.current = true;
        setPlaying(false);
        show(i);
      });
      // Reached by keyboard: stop moving things while the visitor reads their way through the pins.
      el.addEventListener('focus', () => { if (el.matches(':focus-visible')) { touchedRef.current = true; setPlaying(false); } });
      return new ml.Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(map);
    });
    dotsRef.current = markers.map((m) => m.getElement() as HTMLButtonElement);
    // Pins that overlap at this zoom are fanned out; redone when the view changes shape.
    const layout = () => {
      const shifts = fanOut(stories.map((s) => { const p = map.project([s.lon, s.lat]); return [p.x, p.y]; }));
      markers.forEach((m, i) => m.setOffset(shifts[i]));
    };
    layout();
    const events = ['zoomend', 'resize', 'rotateend', 'pitchend'] as const;
    events.forEach((ev) => map.on(ev, layout));
    return () => { events.forEach((ev) => map.off(ev, layout)); markers.forEach((m) => m.remove()); dotsRef.current = []; };
  }, [map, ml, stories, show, toolActiveRef]);

  useEffect(() => {
    dotsRef.current.forEach((el, i) => { el.dataset.active = String(open && i === active); });
  }, [active, open, stories]);

  // The card rides on a map popup, which keeps it beside its pin as the map moves.
  useEffect(() => {
    const s = open ? stories[active] : undefined;
    if (!s) { popupRef.current?.remove(); popupRef.current = null; return; }
    if (!popupRef.current) {
      popupRef.current = new ml.Popup({ closeButton: false, closeOnClick: false, closeOnMove: false, focusAfterOpen: false, offset: OFFSET, maxWidth: 'none', className: 'hms-popup' })
        .setDOMContent(node);
    }
    const popup = popupRef.current;
    // The side is ours to choose (the popup's own choice knows nothing of the tools and panels over the map).
    (popup as unknown as { options: { anchor?: Anchor } }).options.anchor = place(s) ?? 'bottom';
    popup.setLngLat([s.lon, s.lat]);
    // Added once: adding an open popup again would take it out of the page and drop keyboard focus.
    if (!popup.isOpen()) popup.addTo(map);
  }, [active, open, stories, map, ml, node, place]);
  useEffect(() => () => { popupRef.current?.remove(); popupRef.current = null; }, []);

  // Start once the map has settled, unless the visitor got there first.
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!touchedRef.current && !toolActiveRef.current) show(nextVisible(stories, -1, inView));
    }, 1400);
    return () => window.clearTimeout(t);
  }, [stories, inView, show, toolActiveRef]);

  // The tour: on to the next pin in view every few seconds. It waits while
  // the visitor is on the card (pointer or keyboard) or the tab is hidden.
  useEffect(() => {
    if (!playing || !open || reduced) return;
    let t = 0;
    const tick = () => {
      if (toolActiveRef.current) { close(); return; }
      const card = cardRef.current;
      const waiting = document.visibilityState === 'hidden' || (card != null && (card.matches(':hover') || card.contains(document.activeElement)));
      if (waiting) { t = window.setTimeout(tick, 1500); return; }
      t = window.setTimeout(tick, SHOW_MS); // in case the next story is this one again
      next();
    };
    t = window.setTimeout(tick, SHOW_MS);
    return () => window.clearTimeout(t);
  }, [playing, open, reduced, next, close, toolActiveRef]);

  // The visitor takes over: the tour stops when they move the map, and the card closes when they click it.
  useEffect(() => {
    const byHand = (e: { originalEvent?: unknown }) => { if (e.originalEvent) { touchedRef.current = true; setPlaying(false); } };
    const onClick = () => { touchedRef.current = true; close(); };
    const events = ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const;
    events.forEach((ev) => map.on(ev, byHand));
    map.on('click', onClick);
    return () => { events.forEach((ev) => map.off(ev, byHand)); map.off('click', onClick); };
  }, [map, close]);

  // Closing from the keyboard leaves focus on the button that brings the card back.
  useEffect(() => {
    if (!open && focusChipRef.current) { focusChipRef.current = false; chipRef.current?.focus(); }
  }, [open]);

  if (stories.length === 0) return null;
  const s = open ? stories[active] : undefined;
  const all = s ? ALL_HREF[s.kind] : undefined;
  const when = s ? storyTime(s.whenMs, Date.now()) : null;

  /** Reopen from the chip: the next pin in view, or bring the pins into view first. */
  const reopen = () => {
    touchedRef.current = true;
    setPlaying(!reduced);
    const i = nextVisible(stories, active, inView);
    if (i >= 0) return show(i);
    const b = stories.reduce((acc, st) => [Math.min(acc[0], st.lon), Math.min(acc[1], st.lat), Math.max(acc[2], st.lon), Math.max(acc[3], st.lat)], [180, 90, -180, -90]);
    const inset = parseFloat(getComputedStyle(map.getContainer()).getPropertyValue('--nmap-inset-bottom')) || 0;
    map.once('moveend', () => show(nextVisible(stories, -1, inView)));
    map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: 220, bottom: 90 + inset, left: 130, right: 110 }, maxZoom: 7, duration: reduced ? 0 : 700 });
  };

  return (
    <>
      {!s && (
        <button ref={chipRef} type="button" className="nmap-card hms-chip" onClick={reopen}>
          <span className="hms-chip-dot" aria-hidden="true" />
          Latest on the map
          <span className="hms-chip-n">{stories.length}</span>
        </button>
      )}
      {s && createPortal(
        <article
          ref={cardRef}
          className="hms-card"
          data-kind={s.kind}
          aria-label={`${STORY_LABEL[s.kind]}, ${active + 1} of ${stories.length}`}
          onKeyDown={(e) => { if (e.key === 'Escape') { focusChipRef.current = true; close(); } }}
        >
          {/* Only this part is replaced from story to story, so the buttons below keep keyboard focus. */}
          <div key={`body:${s.id}`} className="hms-body">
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
              {s.external && <span className="sr-only"> (opens {s.detail} in a new tab)</span>}
            </a>
            <p className="hms-detail">{s.detail}{s.external ? ', opens in a new tab' : ''}</p>
            {all && <p className="hms-detail"><a className="hms-all" href={all.href}>{all.label}</a></p>}
          </div>
          <footer className="hms-foot">
            <span className="hms-count">{active + 1} of {stories.length}</span>
            {!reduced && (
              <button type="button" className="hms-btn" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause the tour' : 'Resume the tour'} title={playing ? 'Pause' : 'Resume'}>
                {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              </button>
            )}
            <button type="button" className="hms-btn" onClick={next} aria-label="Next" title="Next"><ChevronRight aria-hidden="true" /></button>
            <button type="button" className="hms-btn" onClick={() => { focusChipRef.current = true; close(); }} aria-label="Close" title="Close"><X aria-hidden="true" /></button>
          </footer>
          {playing && !reduced && <span key={`progress:${s.id}`} className="hms-progress" aria-hidden="true" />}
        </article>,
        node,
      )}
    </>
  );
}
