'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useSavedRoutes } from '@/components/map/use-saved-routes';
import { formatDistance } from '@/lib/map/geo';
import { cleanRouteName, MAX_ROUTE_NAME, type SavedRouteSummary } from '@/lib/map/saved-routes';
import { singleFlight } from '@/lib/single-flight';

const savedOn = (epochSeconds: number) =>
  new Date(epochSeconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function download(name: string, mime: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The member's saved map routes: open on the map, download, rename, delete. */
export function SavedRoutes() {
  const saved = useSavedRoutes();
  const [busy, setBusy] = useState<string[]>([]);
  const run = useMemo(() => singleFlight(setBusy), []);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);

  const fail = (status: number, error: string) =>
    toast.error(status === 404 ? 'That saved route no longer exists.' : status === 401 ? 'Sign in again to manage your saved routes.' : error);

  const downloadRoute = (route: SavedRouteSummary, format: 'gpx' | 'kml') =>
    run(route.id, async () => {
      const r = await saved.load(route.id);
      if (!r.ok) {
        fail(r.status, r.error);
        if (r.status === 404) saved.reload();
        return;
      }
      // Loaded on demand: the file writers are only needed for a download.
      const { toGPX, toKML } = await import('@/lib/map/tracks');
      const track = [{ id: route.id, name: r.value.name, points: r.value.points }];
      const base = r.value.name.replace(/[^\w\- ]+/g, '').trim() || 'route';
      if (format === 'gpx') download(`${base}.gpx`, 'application/gpx+xml', toGPX(track));
      else download(`${base}.kml`, 'application/vnd.google-earth.kml+xml', toKML(track));
    });

  const commitRename = (route: SavedRouteSummary) => {
    if (!renaming) return;
    const name = cleanRouteName(renaming.value);
    if (!name) {
      toast.error(`Give the route a name of 1 to ${MAX_ROUTE_NAME} characters.`);
      return;
    }
    if (name === route.name) {
      setRenaming(null);
      return;
    }
    void run(route.id, async () => {
      const r = await saved.update(route.id, { name });
      if (r.ok) {
        setRenaming(null);
        toast.success('Renamed');
      } else {
        fail(r.status, r.error);
      }
    });
  };

  const deleteRoute = (route: SavedRouteSummary) => {
    if (!window.confirm(`Delete “${route.name}” from your account? This can’t be undone.`)) return;
    void run(route.id, async () => {
      const r = await saved.remove(route.id);
      if (r.ok || r.status === 404) toast.success('Deleted');
      else fail(r.status, r.error);
    });
  };

  return (
    <section className="saved-section" aria-labelledby="saved-routes-h">
      <h2 id="saved-routes-h">Routes</h2>

      {saved.status === 'loading' && <p className="saved-note">Loading…</p>}
      {saved.status === 'error' && (
        <p className="saved-note">Couldn’t load your saved routes. <button type="button" onClick={() => saved.reload()}>Retry</button></p>
      )}
      {saved.status === 'ready' && saved.routes.length === 0 && (
        <p className="saved-note">No saved routes yet. Draw or import one on <Link href="/map">the map</Link>, then press Save.</p>
      )}

      {saved.status === 'ready' && saved.routes.map((route) => {
        const isBusy = busy.includes(route.id);
        const editing = renaming?.id === route.id;
        return (
          <div key={route.id} className="saved-route">
            <div className="saved-route-main">
              {editing ? (
                <form className="saved-rename" onSubmit={(e) => { e.preventDefault(); commitRename(route); }}>
                  <input
                    autoFocus
                    aria-label={`New name for ${route.name}`}
                    maxLength={MAX_ROUTE_NAME}
                    value={renaming.value}
                    onChange={(e) => setRenaming({ id: route.id, value: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Escape') setRenaming(null); }}
                  />
                  <span className="saved-route-actions">
                    <button type="submit" disabled={isBusy}>Save name</button>
                    <button type="button" onClick={() => setRenaming(null)}>Cancel</button>
                  </span>
                </form>
              ) : (
                <p className="saved-route-name">{route.name}</p>
              )}
              <p className="saved-route-meta">{formatDistance(route.lengthM)}, saved {savedOn(route.updatedAt)}</p>
            </div>
            {!editing && (
              <div className="saved-route-actions">
                <Link href={`/map#r=${route.id}`}>View on map</Link>
                <button type="button" disabled={isBusy} aria-label={`Download ${route.name} as GPX`} onClick={() => void downloadRoute(route, 'gpx')}>GPX</button>
                <button type="button" disabled={isBusy} aria-label={`Download ${route.name} as KML`} onClick={() => void downloadRoute(route, 'kml')}>KML</button>
                <button type="button" disabled={isBusy} aria-label={`Rename ${route.name}`} onClick={() => setRenaming({ id: route.id, value: route.name })}>Rename</button>
                <button type="button" className="is-danger" disabled={isBusy} aria-label={`Delete ${route.name}`} onClick={() => deleteRoute(route)}>Delete</button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
