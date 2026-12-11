import type { Map as MlMap, Popup } from 'maplibre-gl';
import { nearestPlace } from '@/lib/open-data-extra';
import { sampleElevations } from '@/lib/map/elevation';
import { placeCardContent } from '@/lib/map/place-card';
import { FORECAST_NOTE, dayName, daySummary, forecastCell, nowSummary, type PointForecast } from '@/lib/map/point-forecast';
import { popupNode } from './feature-popup';
import { fetchDemRaster } from '@/lib/map/dem-raster';

/** One forecast per cell while the page is open: clicking around a valley asks once. */
const forecasts = new Map<string, Promise<PointForecast | null>>();
function loadForecast(lat: number, lng: number, elevation: number | null): Promise<PointForecast | null> | null {
  const cell = forecastCell(lat, lng, elevation);
  if (!cell) return null;
  let p = forecasts.get(cell.key);
  if (!p) {
    // The cell, not the click: the address is the same for every spot in it, so it is cached once.
    p = fetch(`/api/map/forecast?lat=${cell.lat}&lon=${cell.lon}${cell.elevation != null ? `&elev=${cell.elevation}` : ''}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d as { forecast?: PointForecast } | null)?.forecast ?? null)
      .catch(() => null);
    forecasts.set(cell.key, p);
    // A failed answer is not kept: the next click tries again.
    void p.then((f) => { if (!f) forecasts.delete(cell.key); });
  }
  return p;
}

function addRow(dl: HTMLElement, label: string, value: string, before?: Element | null): void {
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  dl.insertBefore(dt, before ?? null);
  dl.insertBefore(dd, before ?? null);
}

/**
 * The card for a clicked spot: where it is, the nearest town, its height,
 * and the forecast for that exact spot, which arrives a moment later. It
 * replaces whatever popup was open; returns the new one.
 */
export function showPlaceCard({ map, ml, lngLat, point, previous, notify }: {
  map: MlMap;
  ml: typeof import('maplibre-gl');
  lngLat: { lng: number; lat: number };
  point: { x: number; y: number };
  previous: Popup | null;
  notify?: (message: string) => void;
}): Popup {
  const { lng, lat } = lngLat;
  const admin = map.getLayer('locallevels-hit') ? map.queryRenderedFeatures([point.x, point.y], { layers: ['locallevels-hit'] })[0]?.properties : undefined;
  const node = popupNode(placeCardContent({ lat, lng, admin, near: nearestPlace(lat, lng) }), [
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

  previous?.remove();
  const popup = new ml.Popup({ maxWidth: '320px', offset: 8 }).setLngLat([lng, lat]).setDOMContent(node).addTo(map);

  // The forecast row says it is coming, so the card does not jump when it lands.
  const inNepal = forecastCell(lat, lng, null) != null;
  if (dl && inNepal) addRow(dl, 'Weather', 'Loading the forecast…', coordinates);
  const weatherCell = cellOf('Weather')?.nextElementSibling;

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
    const weatherLabel = cellOf('Weather');
    if (!forecast) {
      if (weatherCell) weatherCell.textContent = 'The forecast is not available just now.';
      return;
    }
    const now = nowSummary(forecast);
    if (weatherLabel && weatherCell) {
      if (now) { weatherLabel.textContent = 'Now'; weatherCell.textContent = now; } else { weatherLabel.remove(); weatherCell.remove(); }
    }
    forecast.days.forEach((d, i) => addRow(dl, dayName(d.date, i), daySummary(d), coordinates));
    const note = document.createElement('p');
    note.className = 'nmap-place-note';
    note.textContent = FORECAST_NOTE;
    dl.parentNode?.insertBefore(note, dl.nextSibling);
  })();

  return popup;
}
