import type { Map as MlMap, Popup } from 'maplibre-gl';
import { nearestPlace } from '@/lib/open-data-extra';
import { sampleElevations } from '@/lib/map/elevation';
import { fetchDemRaster } from '@/lib/map/dem-raster';
import { nearestEssentials, placeCardContent, type NearbyFeature } from '@/lib/map/place-card';
import { dayName, daySummary, forecastCell, forecastNote, nepalToday, nowSummary, type PointForecast } from '@/lib/map/point-forecast';
import { popupNode } from './feature-popup';

/** One forecast per cell for half an hour while the page is open: clicking around a valley asks once, and a tab left open overnight asks again. */
const KEEP_MS = 30 * 60_000;
const forecasts = new Map<string, { at: number; p: Promise<PointForecast | null> }>();
function loadForecast(lat: number, lng: number, elevation: number | null): Promise<PointForecast | null> | null {
  const cell = forecastCell(lat, lng, elevation);
  if (!cell) return null;
  const now = Date.now();
  for (const [k, v] of forecasts) if (now - v.at > KEEP_MS) forecasts.delete(k);
  let entry = forecasts.get(cell.key);
  if (!entry) {
    // The cell, not the click: the address is the same for every spot in it, so it is cached once.
    const p = fetch(`/api/map/forecast?lat=${cell.lat}&lon=${cell.lon}${cell.elevation != null ? `&elev=${cell.elevation}` : ''}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d as { forecast?: PointForecast } | null)?.forecast ?? null)
      .catch(() => null);
    entry = { at: now, p };
    forecasts.set(cell.key, entry);
    // A failed answer is not kept: the next click tries again.
    void p.then((f) => { if (!f && forecasts.get(cell.key)?.p === p) forecasts.delete(cell.key); });
  }
  return entry.p;
}

/**
 * The hospitals and everyday essentials in the tiles the map has loaded
 * around the view. Those layers start at zoom 7; further out there are none
 * to find, and the card says nothing about them.
 */
function loadedNearby(map: MlMap): NearbyFeature[] {
  const out: NearbyFeature[] = [];
  const seen = new Set<string>();
  for (const sourceLayer of ['health', 'essentials']) {
    let features: ReturnType<MlMap['querySourceFeatures']> = [];
    try { features = map.querySourceFeatures('overlays', { sourceLayer }); } catch { /* source not ready */ }
    for (const f of features) {
      if (f.geometry.type !== 'Point') continue;
      const [lng, lat] = f.geometry.coordinates as [number, number];
      const kind = typeof f.properties?.type === 'string' ? f.properties.type : '';
      // A feature near a tile's edge is in both tiles.
      const id = `${kind}:${lng.toFixed(5)},${lat.toFixed(5)}`;
      if (!kind || seen.has(id)) continue;
      seen.add(id);
      out.push({ kind, name: typeof f.properties?.name === 'string' ? f.properties.name : null, lat, lng });
    }
  }
  return out;
}

function addRow(dl: HTMLElement, label: string, value: string, before?: Element | null): HTMLElement {
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  dl.insertBefore(dt, before ?? null);
  dl.insertBefore(dd, before ?? null);
  return dd;
}

/**
 * The card for a clicked spot: where it is, the nearest town, its height,
 * and the forecast for that exact spot, which arrives a moment later. The
 * forecast's rows are laid out before the card is placed, so it does not
 * grow off the map when they fill in. It does not close on a click on the
 * map: the map's click handler closes it, so that one click dismisses the
 * card and the next opens another.
 */
export function showPlaceCard({ map, ml, lngLat, point, notify }: {
  map: MlMap;
  ml: typeof import('maplibre-gl');
  lngLat: { lng: number; lat: number };
  point: { x: number; y: number };
  notify?: (message: string) => void;
}): Popup {
  const { lng, lat } = lngLat;
  const under = (layer: string) => (map.getLayer(layer) ? map.queryRenderedFeatures([point.x, point.y], { layers: [layer] })[0]?.properties : undefined);
  const node = popupNode(placeCardContent({ lat, lng, admin: under('locallevels-hit'), district: under('districts-hit'), near: nearestPlace(lat, lng) }), [
    {
      label: 'Copy coordinates',
      onClick: () => {
        navigator.clipboard?.writeText(`${lat.toFixed(5)}, ${lng.toFixed(5)}`).then(
          () => notify?.('Coordinates copied'),
          () => notify?.('Couldn’t copy; select the text instead'),
        );
      },
    },
  ]);
  node.classList.add('nmap-place');
  const dl = node.querySelector('dl');
  const cellOf = (label: string) => [...node.querySelectorAll('dt')].find((dt) => dt.textContent === label);
  const elevationCell = cellOf('Elevation')?.nextElementSibling;
  const coordinates = cellOf('Coordinates') ?? null;

  // Room for the forecast from the start: now, three days and the note.
  const inNepal = forecastCell(lat, lng, null) != null;
  const rows: HTMLElement[] = [];
  let note: HTMLParagraphElement | null = null;
  if (dl && inNepal) {
    for (const label of ['Now', 'Today', 'Tomorrow', 'Then']) rows.push(addRow(dl, label, label === 'Now' ? 'Loading the forecast…' : '…', coordinates));
    note = document.createElement('p');
    note.className = 'nmap-place-note';
    note.textContent = 'A model forecast for the area around this spot. Not an official forecast or warning.';
    dl.parentNode?.insertBefore(note, dl.nextSibling);
  }
  const dropRow = (dd: HTMLElement) => { dd.previousElementSibling?.remove(); dd.remove(); };

  // The nearest hospital, pump, cash machine, pharmacy and police, from what the map has loaded.
  const nearRows: HTMLElement[] = [];
  const fillNearest = () => {
    if (!dl) return;
    nearRows.splice(0).forEach(dropRow);
    for (const [label, text] of nearestEssentials({ lat, lng }, loadedNearby(map))) nearRows.push(addRow(dl, label, text, coordinates));
  };
  fillNearest();

  const box = map.getContainer();
  const narrow = box.clientWidth < 640;
  const inset = parseFloat(getComputedStyle(box).getPropertyValue('--nmap-inset-bottom')) || 0;
  const popup = new ml.Popup({
    maxWidth: '320px', offset: 8, closeOnClick: false,
    // Clear of the search box and layer buttons, the tool column, and the phone's bottom sheet.
    padding: { top: 104, left: narrow ? 12 : 106, right: 12, bottom: 12 + inset },
  } as ConstructorParameters<typeof ml.Popup>[0]).setLngLat([lng, lat]).setDOMContent(node).addTo(map);

  void (async () => {
    let elevation: number | null = null;
    try {
      const [e] = await sampleElevations([[lng, lat]], fetchDemRaster, 12);
      elevation = Number.isNaN(e) ? null : e;
    } catch { /* stays unknown */ }
    if (!node.isConnected) return; // closed in the meantime
    if (elevationCell) elevationCell.textContent = elevation == null ? 'unavailable' : `${Math.round(elevation).toLocaleString('en-US')} m`;
    if (!dl || !inNepal) return;

    const forecast = await loadForecast(lat, lng, elevation);
    if (!node.isConnected) return;
    if (!forecast) {
      rows[0].textContent = 'The forecast is not available just now.';
      (rows[0].previousElementSibling as HTMLElement).textContent = 'Weather';
      rows.slice(1).forEach(dropRow);
      note?.remove();
    } else {
      const now = nowSummary(forecast, Date.now());
      if (now) rows[0].textContent = now; else dropRow(rows[0]);
      const today = nepalToday(Date.now());
      const days = forecast.days.map((d) => ({ name: dayName(d.date, today), text: daySummary(d) })).filter((d) => d.name && d.text);
      rows.slice(1).forEach((dd, i) => {
        const d = days[i];
        if (!d) return dropRow(dd);
        (dd.previousElementSibling as HTMLElement).textContent = d.name as string;
        dd.textContent = d.text;
      });
      if (note) {
        const n = forecastNote(forecast);
        note.textContent = `${n.text} `;
        const a = document.createElement('a');
        a.href = n.href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = n.credit;
        note.appendChild(a);
      }
    }
    // The text has changed size: let the popup choose its side again.
    popup.setOffset(8);
  })();

  // Opened while the map was still fetching this area (after "Locate"): look again once it has.
  if (!map.areTilesLoaded()) {
    map.once('idle', () => { if (node.isConnected) { fillNearest(); popup.setOffset(8); } });
  }

  return popup;
}
