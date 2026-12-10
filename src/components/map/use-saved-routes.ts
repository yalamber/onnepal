'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { decodePolyline, encodePolyline } from '@/lib/map/hash';
import type { LngLat } from '@/lib/map/geo';
import { latestOnly, simplifyToCap, type SavedRouteSummary, type SavedRoutesStatus } from '@/lib/map/saved-routes';

export type Result<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

async function call<T>(url: string, init: RequestInit | undefined, pick: (body: Record<string, unknown>) => T): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: 'same-origin', ...init });
  } catch {
    return { ok: false, status: 0, error: 'Couldn’t reach the site. Check your connection and try again.' };
  }
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    // an error page instead of JSON: the status says enough
  }
  if (!res.ok) return { ok: false, status: res.status, error: typeof body.error === 'string' ? body.error : 'Something went wrong. Try again.' };
  return { ok: true, value: pick(body) };
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

function encodeForSaving(points: LngLat[]): { geometry: string; simplified: boolean } {
  const fitted = simplifyToCap(points);
  return { geometry: encodePolyline(fitted.points), simplified: fitted.simplified };
}

/**
 * The signed-in member's saved routes. Nothing is requested until `enabled`
 * is true, so visitors who never open the route tools cost no request.
 */
export function useSavedRoutes(enabled = true) {
  const [status, setStatus] = useState<SavedRoutesStatus>('loading');
  const [routes, setRoutes] = useState<SavedRouteSummary[]>([]);
  const started = useRef(false);
  const order = useRef(latestOnly());

  const reload = useCallback(async () => {
    const token = order.current.start();
    setStatus((s) => (s === 'error' ? 'loading' : s)); // a retry shows it is trying
    // A list that hangs must not leave the Save buttons waiting for ever.
    const r = await call('/api/routes', { signal: AbortSignal.timeout(15_000) }, (b) => (Array.isArray(b.routes) ? (b.routes as SavedRouteSummary[]) : []));
    if (!order.current.isCurrent(token)) return; // a newer request is on its way: its answer wins
    if (r.ok) {
      setRoutes(r.value);
      setStatus('ready');
    } else if (r.status === 401) {
      setRoutes([]);
      setStatus('signed-out');
    } else {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    void reload();
  }, [enabled, reload]);

  const afterWrite = useCallback(
    <T,>(r: Result<T>): Result<T> => {
      if (!r.ok && r.status === 401) setStatus('signed-out');
      else void reload();
      return r;
    },
    [reload],
  );

  const save = useCallback(
    async (name: string, points: LngLat[]): Promise<Result<{ id: string; simplified: boolean }>> => {
      const { geometry, simplified } = encodeForSaving(points);
      return afterWrite(await call('/api/routes', jsonInit('POST', { name, geometry }), (b) => ({ id: String(b.id), simplified })));
    },
    [afterWrite],
  );

  const update = useCallback(
    async (id: string, patch: { name?: string; points?: LngLat[] }): Promise<Result<{ simplified: boolean }>> => {
      const enc = patch.points ? encodeForSaving(patch.points) : null;
      const body = { ...(patch.name !== undefined ? { name: patch.name } : {}), ...(enc ? { geometry: enc.geometry } : {}) };
      return afterWrite(await call(`/api/routes/${encodeURIComponent(id)}`, jsonInit('PATCH', body), () => ({ simplified: enc?.simplified ?? false })));
    },
    [afterWrite],
  );

  const remove = useCallback(
    async (id: string): Promise<Result<null>> => afterWrite(await call(`/api/routes/${encodeURIComponent(id)}`, { method: 'DELETE' }, () => null)),
    [afterWrite],
  );

  const load = useCallback(async (id: string): Promise<Result<{ name: string; points: LngLat[] }>> => {
    const r = await call(`/api/routes/${encodeURIComponent(id)}`, undefined, (b) => {
      const route = (b.route ?? {}) as { name?: unknown; geometry?: unknown };
      return { name: typeof route.name === 'string' ? route.name : 'Saved route', points: typeof route.geometry === 'string' ? decodePolyline(route.geometry) : [] };
    });
    if (r.ok && r.value.points.length < 2) return { ok: false, status: 404, error: 'That saved route no longer exists.' };
    if (!r.ok && r.status === 401) setStatus('signed-out');
    return r;
  }, []);

  return { status, routes, reload, save, update, remove, load };
}
