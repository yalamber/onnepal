import type { Map as MlMap, Popup } from 'maplibre-gl';
import { nearestPlace } from '@/lib/open-data-extra';
import { sampleElevations } from '@/lib/map/elevation';
import { fetchDemRaster } from '@/lib/map/dem-raster';
import { NEAREST_NOTE, nearestEssentials, placeCardContent } from '@/lib/map/place-card';
import { cellsAround, unpackNearby, type NearbyFeature } from '@/lib/map/nearby';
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

const NEARBY_BASE = '/map-assets/nearby';
let nearbyIndex: Promise<Set<string> | null> | null = null;
const nearbyCells = new Map<string, Promise<NearbyFeature[] | null>>();

function loadCell(id: string): Promise<NearbyFeature[] | null> {
  let cell = nearbyCells.get(id);
  if (!cell) {
    cell = fetch(`${NEARBY_BASE}/${id}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(unpackNearby)
      .catch(() => { nearbyCells.delete(id); return null; }); // not kept: the next card tries again
    nearbyCells.set(id, cell);
  }
  return cell;
}

/**
 * Every hospital and everyday essential within reach of a spot, from the
 * index of nearby places (`src/lib/map/nearby.ts`): the same answer
 * whatever the map is showing. Null when any part could not be read: a
 * partial list could call the wrong place the nearest.
 */
export async function loadNearby(lat: number, lng: number): Promise<NearbyFeature[] | null> {
  nearbyIndex ??= fetch(`${NEARBY_BASE}/index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ cells?: unknown }>) : Promise.reject(new Error(String(r.status)))))
    .then((d) => new Set<string>(Array.isArray(d.cells) ? d.cells.filter((c): c is string => typeof c === 'string') : []))
    .catch(() => { nearbyIndex = null; return null; });
  const index = await nearbyIndex;
  if (!index) return null;
  const parts = await Promise.all(cellsAround(lat, lng).filter((id) => index.has(id)).map(loadCell));
  const all: NearbyFeature[] = [];
  for (const part of parts) {
    if (!part) return null;
    all.push(...part);
  }
  return all;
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
 * the forecast for that exact spot and the nearest hospital and everyday
 * essentials, which arrive a moment later. Their rows are laid out before
 * the card is placed, so it does not grow off the map when they fill in. It does not close on a click on the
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

  // Room, too, for the nearest hospital, pump, cash machine, pharmacy and police.
  const nearRows: HTMLElement[] = [];
  let nearNote: HTMLParagraphElement | null = null;
  if (dl && inNepal) {
    for (const label of ['Hospital', 'Petrol pump', 'Cash machine', 'Pharmacy', 'Police']) nearRows.push(addRow(dl, label, '…', coordinates));
    nearNote = document.createElement('p');
    nearNote.className = 'nmap-place-note';
    nearNote.textContent = NEAREST_NOTE;
    dl.parentNode?.insertBefore(nearNote, (note ?? dl).nextSibling);
  }

  const box = map.getContainer();
  const narrow = box.clientWidth < 640;
  // Beside the trek finder when it is open, not under it.
  const finder = box.parentElement?.querySelector('.nmap-finder')?.getBoundingClientRect();
  const finderEdge = finder ? Math.round(finder.right - box.getBoundingClientRect().left) + 12 : 0;
  const inset = parseFloat(getComputedStyle(box).getPropertyValue('--nmap-inset-bottom')) || 0;
  // Never taller than the room on the better side of the spot (under the layer buttons, above the
  // phone's sheet): a long card scrolls inside itself rather than run off the map.
  const pad = { top: 104, left: narrow ? 12 : Math.max(106, finderEdge), right: 12, bottom: 12 + inset };
  const above = point.y - pad.top;
  const below = box.clientHeight - pad.bottom - point.y;
  node.style.maxHeight = `${Math.max(170, Math.round(Math.max(above, below)) - 44)}px`;
  node.style.overflowY = 'auto';
  // On a phone the map is hardly wider than the card, and left to itself the popup hangs off the
  // side for spots a third of the way in from either edge. So its side is chosen here, and it is
  // kept to two thirds of the width, at which one of the three positions always fits.
  const width = narrow ? Math.max(200, Math.min(320, Math.floor(((box.clientWidth - pad.left - pad.right) * 2) / 3))) : 320;
  const side = point.x - width / 2 >= pad.left && point.x + width / 2 <= box.clientWidth - pad.right ? ''
    : point.x + width <= box.clientWidth - pad.right ? '-left' : '-right';
  const popup = new ml.Popup({
    maxWidth: `${width}px`, offset: 8, closeOnClick: false,
    ...(narrow ? { anchor: `${above >= below ? 'bottom' : 'top'}${side}` } : {}),
    // Clear of the search box and layer buttons, the tool column, and the phone's bottom sheet.
    padding: pad,
  } as ConstructorParameters<typeof ml.Popup>[0]).setLngLat([lng, lat]).setDOMContent(node).addTo(map);
  // Opening moves the keyboard focus to the card's first link, which is at its foot: a card that
  // scrolls must still open at its top.
  node.scrollTop = 0;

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

  if (nearRows.length) {
    void loadNearby(lat, lng).then((features) => {
      if (!node.isConnected) return;
      const found = features ? nearestEssentials({ lat, lng }, features) : [];
      nearRows.forEach((dd, i) => {
        const row = found[i];
        if (!row) return dropRow(dd);
        (dd.previousElementSibling as HTMLElement).textContent = row[0];
        dd.textContent = row[1];
      });
      if (found.length === 0) nearNote?.remove();
      popup.setOffset(8);
    });
  }

  return popup;
}
