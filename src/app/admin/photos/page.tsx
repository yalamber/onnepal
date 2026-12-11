'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, Check, X, RefreshCw, Star } from 'lucide-react';
import { canFeature, takenOnLabel } from '@/lib/member-photos';
import { placeHrefFromParts } from '@/components/photos/place-href';
import { singleFlight } from '@/lib/single-flight';

type Status = 'pending' | 'approved' | 'rejected';
interface Row {
  id: string; caption: string; place: string | null; placeName: string | null; takenOn: string | null;
  w: number; h: number; by: string; status: Status; featured: boolean; createdAt: number;
}

const TABS: Array<{ key: Status; label: string }> = [
  { key: 'pending', label: 'Waiting' },
  { key: 'approved', label: 'Published' },
  { key: 'rejected', label: 'Not published' },
];

export default function AdminPhotosPage() {
  const [status, setStatus] = useState<Status>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One change at a time, whatever is clicked.
  const once = useMemo(() => singleFlight(), []);

  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    setRows(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/photos?status=${status}`);
      if (!res.ok) throw new Error(String(res.status));
      const photos = ((await res.json()) as { photos: Row[] }).photos;
      if (isCurrent()) setRows(photos);
    } catch {
      if (!isCurrent()) return;
      setError('Could not load the list.');
      setRows([]);
    }
  }, [status]);
  useEffect(() => {
    let current = true;
    void load(() => current);
    return () => { current = false; };
  }, [load]);

  const send = (row: Row, body: Record<string, unknown>, failText: string, after: (cur: Row[]) => Row[]) => once('change', async () => {
    setBusy(row.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/photos/${encodeURIComponent(row.id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      if (res.status === 404) {
        setRows((cur) => (cur ?? []).filter((r) => r.id !== row.id));
        return setError('That photo was withdrawn by its member and is gone.');
      }
      if (res.status === 409 || res.status === 503) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? failText);
      if (!res.ok) throw new Error(String(res.status));
      setRows((cur) => after(cur ?? []));
    } catch {
      setError(failText);
    } finally {
      setBusy(null);
    }
  });

  const review = (row: Row, next: 'approved' | 'rejected') => send(row, { status: next },
    `Could not ${next === 'approved' ? 'publish' : row.status === 'approved' ? 'take down' : 'decline'} “${row.caption}”. Try again.`,
    (cur) => cur.filter((r) => r.id !== row.id));
  const feature = (row: Row, on: boolean) => send(row, { featured: on }, 'Could not change the page photo. Try again.',
    (cur) => cur.map((r) => (r.id === row.id ? { ...r, featured: on } : on && r.place === row.place ? { ...r, featured: false } : r)));

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-950 tracking-tight">Member photos</h1>
          <p className="mt-1 text-sm text-gray-500">
            Photos members have shared under CC BY 4.0. Nothing is public until you publish it. Look for other people&rsquo;s
            work (watermarks, a stock look, a famous photo), adverts, and recognisable people who may not have agreed.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-950 cursor-pointer">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="flex gap-2 mb-5" role="group" aria-label="Which photos to show">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={status === t.key} onClick={() => setStatus(t.key)}
            className={`px-3 py-1.5 rounded-md text-sm cursor-pointer ${status === t.key ? 'bg-gray-950 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="mb-4 text-sm text-red-700" role="alert">{error}</p>}
      {rows === null && <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>}
      {rows !== null && rows.length === 0 && !error && <p className="text-sm text-gray-500 py-8">Nothing here.</p>}

      <ul className="space-y-4">
        {(rows ?? []).map((row) => {
          const href = placeHrefFromParts(row.place);
          const when = takenOnLabel(row.takenOn);
          return (
            <li key={row.id} className="border border-gray-200 rounded-lg p-4 grid gap-4 md:grid-cols-[320px_1fr]">
              <a href={`/api/photos/${encodeURIComponent(row.id)}/image?size=1600`} target="_blank" rel="noopener noreferrer" className="block bg-gray-100 rounded-md overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/photos/${encodeURIComponent(row.id)}/image?size=800`} alt={row.caption} className="w-full h-auto block" loading="lazy" />
              </a>
              <div className="min-w-0">
                <p className="font-medium text-gray-950 break-words">{row.caption}</p>
                <p className="text-sm text-gray-500 mt-1">
                  {row.placeName && href ? <Link href={href} className="underline underline-offset-2">{row.placeName}</Link> : 'No place'}
                  {when ? `, ${when}` : ''}. {row.w} × {row.h}. Sent {new Date(row.createdAt * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.
                </p>
                <p className="text-sm text-gray-700 mt-1">Will be credited to <bdi className="font-medium text-gray-950">{row.by}</bdi></p>
                {row.featured && <p className="text-sm text-gray-700 mt-1 inline-flex items-center gap-1"><Star className="h-4 w-4" /> Heads the {row.placeName} page</p>}
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {row.status !== 'approved' && (
                    <button type="button" disabled={busy !== null} onClick={() => void review(row, 'approved')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm bg-gray-950 text-white hover:bg-gray-800 disabled:opacity-50 cursor-pointer">
                      {busy === row.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Publish
                    </button>
                  )}
                  {row.status === 'approved' && row.place && canFeature(row.w, row.h) && (
                    <button type="button" disabled={busy !== null} onClick={() => void feature(row, !row.featured)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm border border-gray-200 text-gray-700 hover:border-gray-400 disabled:opacity-50 cursor-pointer">
                      <Star className="h-4 w-4" /> {row.featured ? 'Stop using as page photo' : `Use as the ${row.placeName} page photo`}
                    </button>
                  )}
                  {row.status !== 'rejected' && (
                    <button type="button" disabled={busy !== null} onClick={() => void review(row, 'rejected')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm border border-gray-200 text-gray-700 hover:border-gray-400 disabled:opacity-50 cursor-pointer">
                      <X className="h-4 w-4" /> {row.status === 'approved' ? 'Take down' : 'Decline'}
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
