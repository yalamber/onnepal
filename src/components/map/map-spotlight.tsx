'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import type { Map as MlMap, Marker, Popup, PositionAnchor } from 'maplibre-gl';
import { nextSpot, timeAgo, type Spotlight } from '@/lib/map/spotlight';

/** How long a card stays before the next one. */
const DWELL_MS = 7000;
/** After the reader touches the map, cards keep out of the way this long. */
const QUIET_MS = 12_000;
const OFF_KEY = 'onnepal:spotlight-off';
const NEPAL: [[number, number], [number, number]] = [[80.0, 26.3], [88.3, 30.5]];

type Mode = 'playing' | 'paused' | 'off';
type Anchor = 'bottom' | 'top' | 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';

const CARD_W = 268;

/**
 * Where the card hangs off its dot: above it unless that would run under
 * the search box, centred unless that would run under the tool column or
 * off the right edge.
 */
function cardAnchor(map: MlMap, at: [number, number], cardH: number): Anchor {
  const box = map.getContainer();
  const frame = box.getBoundingClientRect();
  const shell = box.parentElement;
  const toolsRight = (shell?.querySelector('.nmap-tools')?.getBoundingClientRect().right ?? frame.left) - frame.left + 12;
  const searchBottom = (shell?.querySelector('.nmap-search')?.getBoundingClientRect().bottom ?? frame.top) - frame.top + 12;
  const p = map.project(at);
  const vert = p.y - cardH - 24 < searchBottom ? 'top' : 'bottom';
  if (p.x - CARD_W / 2 < toolsRight) return `${vert}-left`;
  if (p.x + CARD_W / 2 > box.clientWidth - 12) return `${vert}-right`;
  return vert;
}

/** The card's gap from its dot, for every anchor; the dot itself is nudged when two share a town. */
function cardOffset(stack: number): Record<PositionAnchor, [number, number]> {
  const dx = stack * 13;
  const dy = -stack * 7;
  return {
    center: [dx, dy], left: [dx + 14, dy], right: [dx - 14, dy],
    bottom: [dx, dy - 14], top: [dx, dy + 14],
    'bottom-left': [dx + 6, dy - 12], 'bottom-right': [dx - 6, dy - 12],
    'top-left': [dx + 6, dy + 12], 'top-right': [dx - 6, dy + 12],
  };
}

/**
 * "Happening now": a dot on the map for each recent thing that has a place,
 * and one card at a time popping up at its dot. The cards take turns while
 * the reader is not using the map, and can be paused, stepped through or
 * closed. The map itself is never moved.
 */
export function MapSpotlight({
  map, ml, items, toolActiveRef,
}: {
  map: MlMap;
  ml: typeof import('maplibre-gl');
  items: Spotlight[];
  toolActiveRef: React.RefObject<boolean>;
}) {
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [mode, setMode] = useState<Mode>(() => {
    try { if (window.sessionStorage.getItem(OFF_KEY)) return 'off'; } catch { /* private mode */ }
    // With reduced motion asked for, nothing changes on its own: the reader steps through.
    return reducedMotion ? 'paused' : 'playing';
  });
  const [currentId, setCurrentId] = useState<string | null>(null);
  /** A tool is drawing, or another popup is open: stay out of the way. */
  const [blocked, setBlocked] = useState(false);
  const [anyInView, setAnyInView] = useState(true);
  const [node] = useState(() => document.createElement('div'));
  // On a phone the card docks at the top of the map, beside the tools, instead of hanging off its dot:
  // a card at the dot would cover the tools or run off the screen.
  const [docked, setDocked] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setDocked(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const popupRef = useRef<Popup | null>(null);
  const anchorRef = useRef<Anchor | null>(null);
  const shownAt = useRef(0);
  const quietUntil = useRef(0);
  const hold = useRef(false);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const currentRef = useRef(currentId);
  currentRef.current = currentId;

  const current = items.find((s) => s.id === currentId) ?? null;

  /** On screen, and not hidden under the tool column, the search box or the phone's sheet. */
  const inView = useCallback((s: Spotlight) => {
    const box = map.getContainer();
    const shell = box.parentElement ?? box;
    const inset = parseFloat(getComputedStyle(shell).getPropertyValue('--nmap-inset-bottom')) || 0;
    const p = map.project([s.lon, s.lat]);
    if (!(p.x > 24 && p.x < box.clientWidth - 24 && p.y > 24 && p.y < box.clientHeight - inset - 24)) return false;
    const frame = box.getBoundingClientRect();
    const x = frame.left + p.x;
    const y = frame.top + p.y;
    for (const el of shell.querySelectorAll('.nmap-tools, .nmap-search, .nmap-layers-toggle')) {
      const r = el.getBoundingClientRect();
      if (x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8) return false;
    }
    return true;
  }, [map]);

  const show = useCallback((s: Spotlight | null) => {
    shownAt.current = Date.now();
    setCurrentId(s?.id ?? null);
  }, []);

  const step = useCallback((dir: 1 | -1) => {
    show(nextSpot(items, currentRef.current, inView, dir));
  }, [items, inView, show]);

  // The dots: one per item, clickable.
  useEffect(() => {
    const markers: Marker[] = items.map((s) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'spot-dot';
      el.dataset.kind = s.kind;
      el.dataset.id = s.id;
      el.setAttribute('aria-label', `${s.label}: ${s.title}`);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        quietUntil.current = 0;
        if (modeRef.current === 'off') setMode('paused');
        show(s);
      });
      // Two things at one town: the second dot sits beside the first, not on it.
      return new ml.Marker({ element: el, offset: [s.stack * 13, -s.stack * 7] }).setLngLat([s.lon, s.lat]).addTo(map);
    });
    return () => markers.forEach((m) => m.remove());
  }, [items, map, ml, show]);

  // Which dot is the open one.
  useEffect(() => {
    for (const el of map.getContainer().querySelectorAll<HTMLElement>('.spot-dot')) {
      el.classList.toggle('is-active', el.dataset.id === currentId);
    }
  }, [currentId, map, items]);

  // The card: one popup, moved to whichever item is current.
  useEffect(() => {
    if (!current || blocked || mode === 'off' || docked) {
      popupRef.current?.remove();
      popupRef.current = null;
      return;
    }
    // Open the card to the side that has room: MapLibre keeps it inside the map, but not
    // clear of the tool column or the search box, which sit over the map.
    const anchor = cardAnchor(map, [current.lon, current.lat], node.offsetHeight || 170);
    if (!popupRef.current || anchorRef.current !== anchor) {
      popupRef.current?.remove();
      anchorRef.current = anchor;
      popupRef.current = new ml.Popup({
        closeButton: false, closeOnClick: false, closeOnMove: false, focusAfterOpen: false,
        maxWidth: 'none', anchor, className: 'spot-popup',
      }).setDOMContent(node);
    }
    popupRef.current.setLngLat([current.lon, current.lat]).setOffset(cardOffset(current.stack)).addTo(map);
  }, [current, blocked, mode, docked, map, ml, node]);
  useEffect(() => () => { popupRef.current?.remove(); }, []);

  // The reader using the map comes first: go quiet, and let go of the card.
  useEffect(() => {
    const quiet = () => {
      quietUntil.current = Date.now() + QUIET_MS;
      if (modeRef.current === 'playing') setCurrentId(null);
    };
    const onClick = () => quiet();
    const onUserMove = (e: { originalEvent?: unknown }) => { if (e.originalEvent) quiet(); };
    map.on('click', onClick);
    map.on('dragstart', onUserMove);
    map.on('zoomstart', onUserMove);
    return () => {
      map.off('click', onClick);
      map.off('dragstart', onUserMove);
      map.off('zoomstart', onUserMove);
    };
  }, [map]);

  // The clock: twice a second, decide whether it is time for the next card.
  useEffect(() => {
    const tick = () => {
      const otherPopup = !!map.getContainer().querySelector('.maplibregl-popup:not(.spot-popup)');
      const nowBlocked = !!toolActiveRef.current || otherPopup;
      setBlocked(nowBlocked);
      setAnyInView(items.some(inView));
      if (modeRef.current !== 'playing' || nowBlocked || document.hidden || hold.current) return;
      const now = Date.now();
      if (now < quietUntil.current) return;
      const cur = items.find((s) => s.id === currentRef.current);
      if (cur && inView(cur) && now - shownAt.current < DWELL_MS) return;
      show(nextSpot(items, currentRef.current, inView));
    };
    const first = window.setTimeout(tick, 900); // let the map settle before the first card
    const id = window.setInterval(tick, 500);
    return () => { window.clearTimeout(first); window.clearInterval(id); };
  }, [items, inView, map, show, toolActiveRef]);

  const turnOff = () => {
    setMode('off');
    setCurrentId(null);
    try { window.sessionStorage.setItem(OFF_KEY, '1'); } catch { /* private mode */ }
  };
  const turnOn = () => {
    try { window.sessionStorage.removeItem(OFF_KEY); } catch { /* private mode */ }
    quietUntil.current = 0;
    setMode(reducedMotion ? 'paused' : 'playing');
    show(nextSpot(items, null, inView));
  };
  const showNepal = () => {
    quietUntil.current = 0;
    map.fitBounds(NEPAL, { padding: 40, duration: reducedMotion ? 0 : 900 });
  };

  const index = current ? items.indexOf(current) + 1 : 0;
  const now = Date.now();

  const card = current && (
    <article
      key={current.id}
      className="spot-card"
      data-kind={current.kind}
      aria-label="Happening now"
      onMouseEnter={() => { hold.current = true; }}
      onMouseLeave={() => { hold.current = false; shownAt.current = Date.now() - DWELL_MS / 2; }}
      onFocus={() => { hold.current = true; }}
      onBlur={() => { hold.current = false; }}
    >
      <p className="spot-label">
        <span className="spot-swatch" aria-hidden="true" />
        <span>{current.label}</span>
        {current.timeMs != null && <time dateTime={new Date(current.timeMs).toISOString()}>{timeAgo(current.timeMs, now)}</time>}
      </p>
      <h3 className={current.lang === 'ne' ? 'spot-title t-deva' : 'spot-title'} lang={current.lang}>{current.title}</h3>
      {current.detail && <p className="spot-detail">{current.detail}</p>}
      <a
        className="spot-link"
        href={current.href}
        {...(current.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {current.linkLabel}<span aria-hidden="true">{current.external ? ' ↗' : ' →'}</span>
      </a>
      <div className="spot-foot">
        <button type="button" className="spot-btn" onClick={() => step(-1)} aria-label="Previous"><ChevronLeft aria-hidden="true" /></button>
        <span className="spot-count">{index} of {items.length}</span>
        <button type="button" className="spot-btn" onClick={() => step(1)} aria-label="Next"><ChevronRight aria-hidden="true" /></button>
        <span className="spot-gap" />
        {mode === 'playing'
          ? <button type="button" className="spot-btn" onClick={() => setMode('paused')} aria-label="Pause"><Pause aria-hidden="true" /></button>
          : <button type="button" className="spot-btn" onClick={() => { shownAt.current = Date.now(); setMode('playing'); }} aria-label="Play"><Play aria-hidden="true" /></button>}
        <button type="button" className="spot-btn" onClick={turnOff} aria-label="Close and stop showing these"><X aria-hidden="true" /></button>
      </div>
      {mode === 'playing' && <span className="spot-progress" style={{ animationDuration: `${DWELL_MS}ms` }} aria-hidden="true" />}
    </article>
  );

  return (
    <>
      {card && !blocked && (docked ? <div className="spot-dock">{card}</div> : createPortal(card, node))}

      {!blocked && mode === 'off' && (
        <button type="button" className="nmap-card spot-pill" onClick={turnOn}>
          <span className="spot-pulse" aria-hidden="true" /> Happening now <span className="spot-pill-n">{items.length}</span>
        </button>
      )}
      {!blocked && mode !== 'off' && !anyInView && (
        <button type="button" className="nmap-card spot-pill" onClick={showNepal}>
          <span className="spot-pulse" aria-hidden="true" /> {items.length} happening now across Nepal: show
        </button>
      )}
    </>
  );
}
