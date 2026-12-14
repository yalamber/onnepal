'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import type { Map as MlMap, Marker } from 'maplibre-gl';
import { cycleStep, nextSpot, timeAgo, type Spotlight } from '@/lib/map/spotlight-cycle';

/** How long a card stays before the next one. */
const DWELL_MS = 7000;
/** After the reader touches the map, cards keep out of the way this long. */
const QUIET_MS = 12_000;
/** On a touch screen, how long a stepped card waits beside the arrows before going to its dot. */
const UNPIN_TOUCH_MS = 2500;
const OFF_KEY = 'onnepal:spotlight-off';
const NEPAL: [[number, number], [number, number]] = [[80.0, 26.3], [88.3, 30.5]];
const CARD_W = 268;
const GAP = 14;

type Mode = 'playing' | 'paused' | 'off';
type Anchor = 'above' | 'below';
type Side = 'center' | 'right' | 'left';

/** The parts of the map that sit over it and hide what is under them. */
// Each layer button, not their row: the row is as wide as the map, the buttons are not.
const COVERS = '.nmap-tools, .nmap-search, .nmap-chip, .nmap-finder, .nmap-layers-toggle, .nmap-layers';

/**
 * Where the card goes for a dot at `p` (map pixels): above it unless that
 * would run under the search box, centred unless that would run under the
 * tool column or off the right edge.
 */
function placeCard(map: MlMap, p: { x: number; y: number }, cardH: number): { anchor: Anchor; side: Side } {
  const box = map.getContainer();
  const frame = box.getBoundingClientRect();
  const shell = box.parentElement;
  const toolsRight = (shell?.querySelector('.nmap-tools')?.getBoundingClientRect().right ?? frame.left) - frame.left + 12;
  // The row of layer buttons sits under the search box: the card stays below both.
  const topRow = shell?.querySelector('.nmap-chips') ?? shell?.querySelector('.nmap-search');
  const searchBottom = (topRow?.getBoundingClientRect().bottom ?? frame.top) - frame.top + 12;
  const anchor: Anchor = p.y - cardH - GAP < searchBottom ? 'below' : 'above';
  const side: Side = p.x - CARD_W / 2 < toolsRight ? 'right' : p.x + CARD_W / 2 > box.clientWidth - 12 ? 'left' : 'center';
  return { anchor, side };
}

/**
 * "Happening now": a dot on the map for each recent thing that has a place,
 * and one card at a time popping up at its dot. The cards take turns while
 * the reader is not using the map, and can be paused, stepped through or
 * closed. The map itself is never moved.
 *
 * The card is our own element over the map (not a MapLibre popup), moved
 * with its dot as the map moves, so its buttons keep focus from one card to
 * the next.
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
  const canHover = useMemo(() => window.matchMedia('(hover: hover)').matches, []);
  const [mode, setMode] = useState<Mode>(() => {
    try { if (window.sessionStorage.getItem(OFF_KEY)) return 'off'; } catch { /* private mode */ }
    // With reduced motion asked for, one card is shown and nothing changes on its own.
    return reducedMotion ? 'paused' : 'playing';
  });
  const [currentId, setCurrentId] = useState<string | null>(null);
  /** A tool is drawing, another popup is open, or the reader is typing in the map's search: stay out of the way. */
  const [blocked, setBlocked] = useState(false);
  const [anyInView, setAnyInView] = useState(true);
  /** The routes panel is open at the bottom left: the pill would sit on it. */
  const [dockOpen, setDockOpen] = useState(false);
  // On a phone the card docks at the top of the map, beside the tools, instead of hanging off its dot:
  // a card at the dot would cover the tools or run off the screen.
  const [docked, setDocked] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setDocked(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const cardRef = useRef<HTMLElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const shownAt = useRef(0);
  const quietUntil = useRef(0);
  const shownBefore = useRef(false);
  const wasHolding = useRef(false);
  /** Stepped with the card's own buttons: keep the card where it is while the pointer is on it, so Next stays under
   * the pointer; it goes to its dot when the pointer leaves (or, on a touch screen, a moment after the last tap). */
  const pinned = useRef(false);
  const placeRef = useRef<(() => void) | null>(null);
  const unpinTimer = useRef(0);
  const unpin = useCallback(() => {
    window.clearTimeout(unpinTimer.current);
    if (!pinned.current) return;
    pinned.current = false;
    placeRef.current?.();
  }, []);
  useEffect(() => () => window.clearTimeout(unpinTimer.current), []);
  /** The last card shown, so the turn order carries on after a quiet spell instead of starting over. */
  const lastShown = useRef<string | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const currentRef = useRef(currentId);
  currentRef.current = currentId;

  const current = items.find((s) => s.id === currentId) ?? null;
  const visible = !!current && !blocked && mode !== 'off';

  /** On screen, and not hidden under the map's controls or the phone's sheet. */
  const inView = useCallback((s: Spotlight) => {
    const box = map.getContainer();
    const shell = box.parentElement ?? box;
    const p = map.project([s.lon, s.lat]);
    if (!(p.x > 24 && p.x < box.clientWidth - 24 && p.y > 24 && p.y < box.clientHeight - 24)) return false;
    const frame = box.getBoundingClientRect();
    const x = frame.left + p.x;
    const y = frame.top + p.y;
    const covers = [...shell.querySelectorAll(COVERS)];
    // The homepage panel sits over the map as a bottom sheet on narrower screens.
    const sheet = document.getElementById('today');
    if (sheet) covers.push(sheet);
    for (const el of covers) {
      const r = el.getBoundingClientRect();
      if (r.width && x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8) return false;
    }
    return true;
  }, [map]);

  const show = useCallback((s: Spotlight | null) => {
    shownAt.current = Date.now();
    if (s) { shownBefore.current = true; lastShown.current = s.id; }
    setCurrentId(s?.id ?? null);
  }, []);

  const step = useCallback((dir: 1 | -1) => {
    quietUntil.current = 0;
    // The card stays where it is while the reader steps, so Next is still under the pointer; its dot is marked.
    pinned.current = true;
    window.clearTimeout(unpinTimer.current);
    if (!canHover) unpinTimer.current = window.setTimeout(unpin, UNPIN_TOUCH_MS);
    show(nextSpot(items, currentRef.current ?? lastShown.current, inView, dir));
  }, [items, inView, show, canHover, unpin]);

  // The dots: one per item, for the pointer. Keyboard and screen-reader users step through the
  // same items with the card's own buttons, so the dots stay out of the tab order.
  useEffect(() => {
    const markers: Marker[] = items.map((s) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'spot-dot';
      el.tabIndex = -1;
      el.setAttribute('aria-hidden', 'true');
      el.dataset.kind = s.kind;
      el.dataset.id = s.id;
      el.title = `${s.label}: ${s.title}`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        quietUntil.current = 0;
        if (modeRef.current === 'off') {
          try { window.sessionStorage.removeItem(OFF_KEY); } catch { /* private mode */ }
          setMode('paused');
        }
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

  // Keep the card at its dot while the map moves, and place it whenever it appears or changes.
  useEffect(() => {
    if (!current || docked || !visible) return;
    const place = () => {
      const el = floatRef.current;
      if (!el) return;
      const p = map.project([current.lon, current.lat]);
      const x = p.x + current.stack * 13;
      const y = p.y - current.stack * 7;
      const { anchor, side } = placeCard(map, { x, y }, el.offsetHeight || 170);
      const tx = side === 'center' ? '-50%' : side === 'right' ? '-14px' : 'calc(-100% + 14px)';
      const ty = anchor === 'above' ? `calc(-100% - ${GAP}px)` : `${GAP}px`;
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(${tx}, ${ty})`;
      el.dataset.anchor = anchor;
    };
    placeRef.current = place;
    const follow = () => { pinned.current = false; place(); };
    if (!(pinned.current && floatRef.current?.style.transform)) { pinned.current = false; place(); }
    map.on('move', follow);
    map.on('resize', follow);
    return () => { placeRef.current = null; map.off('move', follow); map.off('resize', follow); };
  }, [current, docked, visible, map]);

  // The reader using the map comes first: go quiet, and let go of the card.
  useEffect(() => {
    const quiet = () => {
      quietUntil.current = Date.now() + QUIET_MS;
      if (modeRef.current === 'playing') setCurrentId(null);
    };
    const onClick = () => quiet();
    const onUserMove = (e: { originalEvent?: unknown }) => { if (e.originalEvent) quiet(); };
    map.on('click', onClick);
    for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const) map.on(ev, onUserMove);
    return () => {
      map.off('click', onClick);
      for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const) map.off(ev, onUserMove);
    };
  }, [map]);

  // The clock: twice a second, decide whether it is time for the next card.
  useEffect(() => {
    const tick = () => {
      const box = map.getContainer();
      const shell = box.parentElement ?? box;
      const card = cardRef.current;
      const focus = document.activeElement;
      // Typing in the map's search (or any field over the map) is using the map.
      const typing = !!focus && shell.contains(focus) && !card?.contains(focus) && /^(INPUT|TEXTAREA|SELECT)$/.test(focus.tagName);
      const otherPopup = !!box.querySelector('.maplibregl-popup');
      // The trek finder and the photo pins are the reader's own choice of what to look at.
      const browsing = !!shell.querySelector('.nmap-finder, .nmap-photo');
      const nowBlocked = !!toolActiveRef.current || otherPopup || typing || browsing;
      setBlocked(nowBlocked);
      box.classList.toggle('spot-blocked', nowBlocked);
      setDockOpen(!!shell.querySelector('.nmap-dock'));
      setAnyInView(items.some(inView));

      // Read hover and focus as they are now, so a card that went away under the pointer cannot hold things up.
      // Focus holds the card only when it came from the keyboard: a click on "Next" leaves focus on the button, and
      // counting that stopped the cards for good until the reader clicked somewhere else.
      const keyboardFocus = !!focus && !!card?.contains(focus) && focus.matches(':focus-visible');
      // Hover only where there is a pointer that hovers: a touch screen keeps the last thing tapped "hovered", and
      // one tap on an arrow then held the cards for good.
      const hovered = !!card && canHover && card.matches(':hover');
      const holding = !!card && (hovered || keyboardFocus);
      if (wasHolding.current && !holding) shownAt.current = Math.max(shownAt.current, Date.now() - DWELL_MS / 2);
      wasHolding.current = holding;

      const cur = items.find((s) => s.id === currentRef.current);
      const decision = cycleStep({
        mode: modeRef.current, blocked: nowBlocked, hidden: document.hidden, holding, now: Date.now(),
        quietUntil: quietUntil.current, hasCurrent: !!cur, currentInView: !!cur && inView(cur),
        shownAt: shownAt.current, dwellMs: DWELL_MS, shownBefore: shownBefore.current,
      });
      if (decision === 'advance') {
        pinned.current = false;
        window.clearTimeout(unpinTimer.current);
      }
      if (decision === 'advance') show(nextSpot(items, currentRef.current ?? lastShown.current, inView));
    };
    const first = window.setTimeout(tick, 900); // let the map settle before the first card
    const id = window.setInterval(tick, 500);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
      map.getContainer().classList.remove('spot-blocked');
    };
  }, [items, inView, map, show, toolActiveRef, canHover]);

  const turnOff = () => {
    setMode('off');
    setCurrentId(null);
    try { window.sessionStorage.setItem(OFF_KEY, '1'); } catch { /* private mode */ }
  };
  const turnOn = () => {
    try { window.sessionStorage.removeItem(OFF_KEY); } catch { /* private mode */ }
    quietUntil.current = 0;
    setMode(reducedMotion ? 'paused' : 'playing');
    show(nextSpot(items, lastShown.current, inView));
  };
  const showNepal = () => {
    quietUntil.current = 0;
    map.fitBounds(NEPAL, { padding: 40, duration: reducedMotion ? 0 : 900 });
  };

  const index = current ? items.indexOf(current) + 1 : 0;
  const now = Date.now();

  const card = current && (
    <article ref={cardRef} className="spot-card" data-kind={current.kind} aria-label="Happening now" onPointerLeave={(e) => { if (e.pointerType !== 'touch') unpin(); }}>
      {/* Only this part changes from card to card; the buttons below stay put, and keep focus. */}
      <div key={`body:${current.id}`} className="spot-body">
        <p className="spot-label">
          <span className="spot-swatch" aria-hidden="true" />
          <span>{current.label}</span>
          {current.timeMs != null && <time dateTime={new Date(current.timeMs).toISOString()}>{timeAgo(current.timeMs, now)}</time>}
        </p>
        <h3 className={current.lang === 'ne' ? 'spot-title t-deva' : 'spot-title'} lang={current.lang}>{current.title}</h3>
        {current.detail && <p className="spot-detail">{current.detail}</p>}
        <a className="spot-link" href={current.href} {...(current.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          {current.linkLabel}<span aria-hidden="true">{current.external ? ' ↗' : ' →'}</span>
        </a>
      </div>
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
      {mode === 'playing' && <span key={`progress:${current.id}`} className="spot-progress" style={{ animationDuration: `${DWELL_MS}ms` }} aria-hidden="true" />}
    </article>
  );

  return (
    <>
      {visible && card && (docked
        ? <div className="spot-dock">{card}</div>
        : <div ref={floatRef} className="spot-float">{card}</div>)}

      {!blocked && !dockOpen && mode === 'off' && (
        <button type="button" className="nmap-card spot-pill" onClick={turnOn}>
          <span className="spot-pulse" aria-hidden="true" /> Happening now <span className="spot-pill-n">{items.length}</span>
        </button>
      )}
      {!blocked && !dockOpen && mode !== 'off' && !anyInView && (
        <button type="button" className="nmap-card spot-pill" onClick={showNepal}>
          <span className="spot-pulse" aria-hidden="true" /> {items.length} happening now across Nepal: show
        </button>
      )}
    </>
  );
}
