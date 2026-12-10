'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, Check, X, RefreshCw } from 'lucide-react';
import NepalMapLoader from '@/components/map/nepal-map-loader';
import { computeTrekStats } from '@/components/treks/compute-stats';
import { decodePolyline } from '@/lib/map/hash';
import { formatDistance, type LngLat } from '@/lib/map/geo';
import { singleFlight } from '@/lib/single-flight';

type Status = 'pending' | 'approved' | 'rejected';
interface Row { id: string; slug: string; name: string; note: string | null; lengthM: number; pointCount: number; status: Status; createdAt: number; by: string; geometry: string }

const TABS: Array<{ key: Status; label: string }> = [
  { key: 'pending', label: 'Waiting' },
  { key: 'approved', label: 'Published' },
  { key: 'rejected', label: 'Not published' },
];

function boundsOf(points: LngLat[]): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of points) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
}

export default function AdminTreksPage() {
  const [status, setStatus] = useState<Status>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One review at a time, whatever is clicked.
  const once = useMemo(() => singleFlight((ids) => setBusy(ids[0] ?? null)), []);

  const load = useCallback(async () => {
    setRows(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/treks?status=${status}`);
      if (!res.ok) throw new Error(String(res.status));
      setRows(((await res.json()) as { treks: Row[] }).treks);
    } catch {
      setError('Could not load the list.');
      setRows([]);
    }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const review = (row: Row, next: 'approved' | 'rejected') => once('review', async () => {
    setBusy(row.id);
    setError(null);
    try {
      // Heights and the profile are read from the terrain tiles here, once, at approval.
      const stats = next === 'approved' ? await computeTrekStats(decodePolyline(row.geometry)).catch(() => null) : null;
      if (next === 'approved' && !stats && !window.confirm('The heights could not be read from the terrain just now. Publish without an elevation profile? (Cancel to try again in a moment.)')) return;
      const res = await fetch(`/api/admin/treks/${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next, ...(stats ? { stats } : {}) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setRows((cur) => (cur ?? []).filter((r) => r.id !== row.id));
      if (open === row.id) setOpen(null);
    } catch {
      setError(`Could not ${next === 'approved' ? 'publish' : 'decline'} “${row.name}”. Try again.`);
    }
  });

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-950 tracking-tight">Shared treks</h1>
          <p className="mt-1 text-sm text-gray-500">Recordings members have sent. Nothing is public until you publish it.</p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-950 cursor-pointer">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="flex gap-2 mb-5" role="tablist" aria-label="Status">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={status === t.key} onClick={() => setStatus(t.key)}
            className={`px-3 py-1.5 rounded-md text-sm cursor-pointer ${status === t.key ? 'bg-gray-950 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="mb-4 text-sm text-red-700" role="alert">{error}</p>}
      {rows === null && <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>}
      {rows !== null && rows.length === 0 && !error && <p className="text-sm text-gray-500 py-8">Nothing here.</p>}

      <ul className="space-y-3">
        {(rows ?? []).map((row) => {
          const points = open === row.id ? decodePolyline(row.geometry) : null;
          return (
            <li key={row.id} className="border border-gray-200 rounded-lg p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-950 break-words">{row.name}</p>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {formatDistance(row.lengthM)}, {row.pointCount.toLocaleString('en-US')} points, from {row.by},{' '}
                    {new Date(row.createdAt * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                  {row.note && <p className="text-sm text-gray-700 mt-1.5 break-words">{row.note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setOpen(open === row.id ? null : row.id)} className="px-3 py-1.5 rounded-md text-sm border border-gray-200 hover:border-gray-400 cursor-pointer">
                    {open === row.id ? 'Hide map' : 'Show on map'}
                  </button>
                  {row.status === 'approved' && <Link href={`/treks/shared/${row.slug}`} className="px-3 py-1.5 rounded-md text-sm border border-gray-200 hover:border-gray-400">Open page</Link>}
                  {row.status !== 'approved' && (
                    <button type="button" disabled={busy !== null} onClick={() => void review(row, 'approved')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm bg-gray-950 text-white hover:bg-gray-800 disabled:opacity-50 cursor-pointer">
                      {busy === row.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Publish
                    </button>
                  )}
                  {row.status !== 'rejected' && (
                    <button type="button" disabled={busy !== null} onClick={() => void review(row, 'rejected')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm border border-gray-200 text-gray-700 hover:border-red-300 hover:text-red-700 disabled:opacity-50 cursor-pointer">
                      <X className="h-4 w-4" /> {row.status === 'approved' ? 'Take down' : 'Decline'}
                    </button>
                  )}
                </div>
              </div>
              {points && points.length >= 2 && (
                <div className="mt-4"><NepalMapLoader embed={{ sections: [points], bbox: boundsOf(points) }} /></div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
