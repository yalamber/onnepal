'use client';

import { useEffect, useRef, useState } from 'react';
import { searchPlaces, withSights, withTowns, type Place } from '@/lib/map/search';
import { NEPAL_CITIES, nepalTownCoords } from '@/lib/nepal-cities';
import { MAP_TILES } from '@/lib/map/manifest';

const KIND_LABEL: Record<Place['kind'], string> = {
  province: 'Province', district: 'District', city: 'Town or city', sight: 'Place to see', locallevel: 'Local level', trek: 'Trek', peak: 'Peak',
};

/** The towns the site lists (towns only: not its district-named entries). */
const TOWNS = NEPAL_CITIES.flatMap((c) => {
  const at = nepalTownCoords(c.name);
  return at ? [c.slug === 'thamel' ? { ...at, detail: 'Neighbourhood of Kathmandu' } : at] : [];
});

export function SearchBox({ onPick }: { onPick: (p: Place) => void }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [index, setIndex] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const requested = useRef(false);

  const loadIndex = () => {
    if (requested.current) return;
    requested.current = true;
    // The index file is the search. The places to see (temples, lakes, heritage sites) have their
    // own list, joined when it arrives: if it is slow, stalls or fails, search works without it.
    fetch(`${MAP_TILES.assets}/places.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        const places = withTowns(Array.isArray(d) ? (d as Place[]) : [], TOWNS);
        setIndex((cur) => cur ?? places);
        fetch('/api/sights', { signal: AbortSignal.timeout(8000) })
          .then((r) => (r.ok ? r.json() : null))
          .then((s) => {
            const list = (s as { sights?: unknown } | null)?.sights;
            if (Array.isArray(list)) setIndex(withSights(places, list));
          })
          .catch(() => { /* fewer things to find, that is all */ });
      })
      .catch(() => { requested.current = false; setFailed(true); });
  };

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 150);
    return () => clearTimeout(t);
  }, [q]);

  const results = index && debounced.trim() ? searchPlaces(index, debounced, 8) : [];
  const pick = (p: Place) => { onPick(p); setOpen(false); setQ(p.name); };

  return (
    <div className="nmap-search" role="search">
      <input
        className="nmap-input"
        type="search"
        placeholder="Search places and treks…"
        aria-label="Search the map"
        autoComplete="off"
        value={q}
        onFocus={() => { loadIndex(); setOpen(true); }}
        onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); setFailed(false); loadIndex(); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); }
          else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && debounced.trim() && (
        <div className="nmap-card nmap-results" role="listbox" aria-label="Search results">
          {failed ? (
            <p className="nmap-hint" style={{ padding: 8 }}>Search couldn’t load. Try again in a moment.</p>
          ) : !index ? (
            <p className="nmap-hint" style={{ padding: 8 }}>Loading places…</p>
          ) : results.length === 0 ? (
            <p className="nmap-hint" style={{ padding: 8 }}>Nothing found for “{debounced.trim()}”.</p>
          ) : (
            results.map((p, i) => (
              <button key={`${p.kind}-${p.name}-${p.lon}-${p.lat}`} type="button" role="option" aria-selected={i === active} data-active={i === active} onClick={() => pick(p)}>
                {p.name}
                {p.nameNe ? <span lang="ne"> · {p.nameNe}</span> : null}
                <small>{p.detail ?? KIND_LABEL[p.kind]}</small>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
