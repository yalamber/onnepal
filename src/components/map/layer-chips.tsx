'use client';

import { OVERLAYS } from '@/lib/map/overlays';
import type { OverlayKey } from '@/lib/map/hash';
import { iconDataUrl } from '@/lib/map/icons';
import { QUICK_LAYERS } from '@/lib/map/place-card';

const BY_KEY = new Map(OVERLAYS.map((o) => [o.key, o]));

/**
 * One-tap buttons for the layers people look for most, in a row on the map,
 * so the data is not hidden behind the Layers panel. They switch the same
 * layers the panel does; the panel keeps the full list and the legends.
 */
export function LayerChips({ active, onToggle, loading, failed }: {
  active: readonly OverlayKey[];
  onToggle: (key: OverlayKey, on: boolean) => void;
  loading: readonly OverlayKey[];
  /** Layers whose live data could not be loaded: switched on, but with nothing to show. */
  failed: readonly OverlayKey[];
}) {
  return (
    <div className="nmap-chips" role="group" aria-label="Show on the map">
      {QUICK_LAYERS.map((q) => {
        const o = BY_KEY.get(q.key);
        const on = active.includes(q.key);
        return (
          <button
            key={q.key}
            type="button"
            className="nmap-chip"
            aria-pressed={on}
            aria-busy={loading.includes(q.key) || undefined}
            data-failed={(on && failed.includes(q.key)) || undefined}
            title={on && failed.includes(q.key) ? 'Could not load this just now. Switch it off and on to try again.' : o?.legend}
            onClick={() => onToggle(q.key, !on)}
          >
            {o?.icon
              // eslint-disable-next-line @next/next/no-img-element -- a 16 px inline SVG, nothing to optimise
              ? <img src={iconDataUrl(o.icon, 2)} width={16} height={16} alt="" />
              : <i className="nmap-chip-dot" style={{ background: o?.color }} aria-hidden="true" />}
            {q.label}
          </button>
        );
      })}
    </div>
  );
}
