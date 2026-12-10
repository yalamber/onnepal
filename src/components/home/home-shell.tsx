'use client';

import './home.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import NepalMapLoader from '@/components/map/nepal-map-loader';

type Sheet = 'peek' | 'half' | 'full';
const NEXT: Record<Sheet, Sheet> = { peek: 'half', half: 'full', full: 'peek' };
const STORAGE_KEY = 'onnepal-home-panel';

/**
 * Homepage layout: the "Today in Nepal" panel beside the map on wide
 * screens (collapsible), and as a bottom sheet over the map on phones
 * (peek / half / full; tap or drag the handle).
 */
export function HomeShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [sheet, setSheet] = useState<Sheet>('peek');
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; startH: number; moved: boolean } | null>(null);

  // Fit under the sticky header, whatever its height at this width.
  useEffect(() => {
    const header = document.querySelector<HTMLElement>('.onnepal-header');
    const apply = () => rootRef.current?.style.setProperty('--home-top', `${header?.offsetHeight ?? 65}px`);
    apply();
    // The header's height settles after fonts load: follow it, or the page
    // ends up a few pixels taller than the screen.
    const ro = header && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    if (header) ro?.observe(header);
    window.addEventListener('resize', apply);
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === 'collapsed') setCollapsed(true);
    } catch {
      // private mode: default is fine
    }
    // A "Show" link in the panel switches a map layer: get out of the map's way on phones.
    const onHash = () => setSheet('peek');
    window.addEventListener('hashchange', onHash);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', apply);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        window.localStorage.setItem(STORAGE_KEY, c ? 'open' : 'collapsed');
      } catch {
        // ignore
      }
      return !c;
    });
  };

  // Back to the top when the sheet closes, so the peek always shows the date.
  useEffect(() => {
    if (sheet === 'peek') scrollRef.current?.scrollTo({ top: 0 });
  }, [sheet]);

  const snapPoints = useCallback((): Record<Sheet, number> => {
    const total = rootRef.current?.clientHeight ?? 600;
    const peek = parseFloat(getComputedStyle(rootRef.current as Element).getPropertyValue('--sheet-peek')) || 148;
    return { peek, half: Math.round(total * 0.56), full: total - 12 };
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!panelRef.current) return;
    drag.current = { startY: e.clientY, startH: panelRef.current.getBoundingClientRect().height, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || !panelRef.current) return;
    const dy = d.startY - e.clientY;
    if (Math.abs(dy) > 6) d.moved = true;
    if (!d.moved) return;
    const { peek, full } = snapPoints();
    panelRef.current.style.transition = 'none';
    panelRef.current.style.height = `${Math.max(peek, Math.min(full, d.startH + dy))}px`;
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !panelRef.current) return;
    const h = panelRef.current.getBoundingClientRect().height;
    panelRef.current.style.transition = '';
    panelRef.current.style.height = '';
    if (!d.moved) return setSheet((s) => NEXT[s]); // a tap steps to the next size
    const snaps = snapPoints();
    setSheet((Object.keys(snaps) as Sheet[]).reduce((best, k) => (Math.abs(snaps[k] - h) < Math.abs(snaps[best] - h) ? k : best), 'peek' as Sheet));
  };

  return (
    <div ref={rootRef} className="home nmap-page" data-collapsed={collapsed} data-sheet={sheet}>
      <aside ref={panelRef} id="today" className="home-panel" aria-label="Today in Nepal">
        <button
          type="button"
          className="home-handle"
          aria-label={sheet === 'peek' ? 'Show more of today’s numbers' : sheet === 'half' ? 'Show the full list' : 'Back to the map'}
          aria-expanded={sheet !== 'peek'}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSheet((s) => NEXT[s]); } }}
        >
          <span className="home-grip" aria-hidden="true" />
        </button>
        <div ref={scrollRef} className="home-scroll">{children}</div>
      </aside>

      <button
        type="button"
        className="home-collapse"
        onClick={toggleCollapsed}
        aria-controls="today"
        aria-expanded={!collapsed}
        title={collapsed ? 'Show today’s numbers' : 'Hide the panel'}
      >
        {collapsed ? <ChevronRight aria-hidden="true" /> : <ChevronLeft aria-hidden="true" />}
        <span className="sr-only">{collapsed ? 'Show today’s numbers' : 'Hide the panel'}</span>
      </button>

      <div className="home-map">
        <NepalMapLoader />
      </div>
    </div>
  );
}
