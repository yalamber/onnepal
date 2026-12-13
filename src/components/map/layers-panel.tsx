'use client';

import { Layers, X } from 'lucide-react';
import type { BaseKey, OverlayKey } from '@/lib/map/hash';
import { iconDataUrl, type MapIconId } from '@/lib/map/icons';
import { DOWNLOAD_LAYERS } from '@/lib/map-downloads';

/** The download for each map layer that has one (/data/map-layers). */
const DOWNLOAD_FOR = new Map(DOWNLOAD_LAYERS.filter((d) => d.mapLayer).map((d) => [d.mapLayer as string, d.key]));
// The essentials share one file.
for (const k of ['money', 'pharmacy', 'police', 'transport']) DOWNLOAD_FOR.set(k, 'essentials');
// People per km² is the districts file's figures.
DOWNLOAD_FOR.set('density', 'districts');

export interface OverlayOption {
  key: OverlayKey;
  label: string;
  group: string;
  legend: string;
  color?: string;
  icon?: MapIconId;
  dataPage?: string;
}

const BASES: Array<{ key: BaseKey; label: string }> = [
  { key: 'streets', label: 'Streets' },
  { key: 'terrain', label: 'Terrain' },
  { key: 'satellite', label: 'Satellite' },
];

export function LayersPanel(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  base: BaseKey;
  onBase: (b: BaseKey) => void;
  satelliteDay: string;
  terrain3d: boolean;
  onTerrain3d: (on: boolean) => void;
  lang: 'en' | 'ne';
  onLang: (l: 'en' | 'ne') => void;
  options: OverlayOption[];
  active: OverlayKey[];
  onToggle: (key: OverlayKey, on: boolean) => void;
  loading: OverlayKey[];
  failed: OverlayKey[];
}) {
  const groups = [...new Set(props.options.map((o) => o.group))];
  return (
    <>
      <button
        type="button"
        className="nmap-btn nmap-layers-toggle"
        aria-expanded={props.open}
        aria-controls="nmap-layers"
        onClick={() => props.onOpenChange(!props.open)}
      >
        {props.open ? <X aria-hidden="true" /> : <Layers aria-hidden="true" />}
        <span>Layers</span>
      </button>
      {props.open && (
        <section id="nmap-layers" className="nmap-card nmap-layers" aria-label="Map layers">
          <h2>Base map</h2>
          <div className="nmap-seg" role="group" aria-label="Base map">
            {BASES.map((b) => (
              <button key={b.key} type="button" className="nmap-btn" aria-pressed={props.base === b.key} onClick={() => props.onBase(b.key)}>
                {b.label}
              </button>
            ))}
          </div>
          {props.base === 'satellite' && (
            <p className="nmap-hint" style={{ marginTop: 8 }}>
              NASA daily imagery for {props.satelliteDay}, about 250 m per pixel: it shows smog, snow and smoke, not buildings.
            </p>
          )}
          <label className="nmap-check" style={{ marginTop: 8 }}>
            <input type="checkbox" checked={props.terrain3d} onChange={(e) => props.onTerrain3d(e.target.checked)} />
            <span>3D terrain<small>Tilt with right-drag or two fingers</small></span>
          </label>
          <label className="nmap-check">
            <input type="checkbox" checked={props.lang === 'ne'} onChange={(e) => props.onLang(e.target.checked ? 'ne' : 'en')} />
            <span>नेपाली नाम<small>Place names in Nepali where available</small></span>
          </label>

          {groups.map((g) => (
            <div key={g}>
              <h2>{g}</h2>
              {props.options.filter((o) => o.group === g).map((o) => (
                <label key={o.key} className="nmap-check">
                  <input
                    type="checkbox"
                    checked={props.active.includes(o.key)}
                    onChange={(e) => props.onToggle(o.key, e.target.checked)}
                  />
                  <span>
                    {o.icon
                      // eslint-disable-next-line @next/next/no-img-element -- a 16 px inline SVG, nothing to optimise
                      ? <img className="nmap-swatch-icon" src={iconDataUrl(o.icon, 2)} width={16} height={16} alt="" />
                      : o.color && <i className="nmap-swatch" style={{ background: o.color }} aria-hidden="true" />}
                    {o.label}
                    <small>
                      {props.failed.includes(o.key)
                        ? 'Couldn’t load this right now.'
                        : props.loading.includes(o.key)
                          ? 'Loading…'
                          : o.legend}
                      {o.dataPage && <> · <a href={o.dataPage}>{o.key === 'treks' ? 'trek pages' : 'data'}</a></>}
                      {DOWNLOAD_FOR.has(o.key) && <> · <a href={`/data/map-layers#${DOWNLOAD_FOR.get(o.key)}`}>download</a></>}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          ))}
          <p className="nmap-hint" style={{ marginTop: 14 }}>
            Open data, open source. <a href="/map-assets/CREDITS.txt" target="_blank" rel="noopener" style={{ color: 'var(--accent)', textDecoration: 'underline', textUnderlineOffset: 3 }}>Data credits &amp; licences</a>
          </p>
        </section>
      )}
    </>
  );
}
