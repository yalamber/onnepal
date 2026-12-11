'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, Check, X, RefreshCw } from 'lucide-react';
import { KIND_LABEL, PLACE_CATEGORIES, type CityPostDetails, type CityPostKind } from '@/lib/city-posts';
import { diasporaCityBySlug } from '@/lib/nepal-cities';
import { singleFlight } from '@/lib/single-flight';

type Status = 'pending' | 'approved' | 'rejected';
interface Row {
  id: string; city: string; kind: CityPostKind; parentId: string | null; title: string; body: string;
  details: CityPostDetails; by: string; createdAt: number; status: Status; question: string | null;
}

const TABS: Array<{ key: Status; label: string }> = [
  { key: 'pending', label: 'Waiting' },
  { key: 'approved', label: 'Published' },
  { key: 'rejected', label: 'Not published' },
];

export default function AdminCityPostsPage() {
  const [status, setStatus] = useState<Status>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One review at a time, whatever is clicked.
  const once = useMemo(() => singleFlight(), []);

  const load = useCallback(async () => {
    setRows(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/city-posts?status=${status}`);
      if (!res.ok) throw new Error(String(res.status));
      setRows(((await res.json()) as { posts: Row[] }).posts);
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
      const res = await fetch(`/api/admin/city-posts/${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setRows((cur) => (cur ?? []).filter((r) => r.id !== row.id));
    } catch {
      setError(`Could not ${next === 'approved' ? 'publish' : 'decline'} that ${KIND_LABEL[row.kind].toLowerCase()}. Try again.`);
    } finally {
      setBusy(null);
    }
  });

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-950 tracking-tight">City page posts</h1>
          <p className="mt-1 text-sm text-gray-500">Places, events, tips, questions and answers members have sent for the pages of cities abroad. Nothing is public until you publish it.</p>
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
        {(rows ?? []).map((row) => (
          <li key={row.id} className="border border-gray-200 rounded-lg p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-gray-500">
                  {KIND_LABEL[row.kind]} for <Link href={`/city/${row.city}`} className="underline underline-offset-2">{diasporaCityBySlug(row.city)?.name ?? row.city}</Link>, from {row.by},{' '}
                  {new Date(row.createdAt * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
                {row.kind === 'answer' && (
                  <p className="text-sm text-gray-500 mt-1.5 break-words">Answering: {row.question ? `“${row.question}”` : 'a question that is no longer there'}</p>
                )}
                {row.title && <p className="font-medium text-gray-950 break-words mt-1.5">{row.title}</p>}
                <dl className="text-sm text-gray-700 mt-1 space-y-0.5">
                  {row.details.category && <div><dt className="inline text-gray-500">Kind: </dt><dd className="inline">{PLACE_CATEGORIES[row.details.category] ?? row.details.category}</dd></div>}
                  {row.details.date && <div><dt className="inline text-gray-500">Date: </dt><dd className="inline">{row.details.date}{row.details.time ? `, ${row.details.time}` : ''}</dd></div>}
                  {row.details.venue && <div><dt className="inline text-gray-500">Venue: </dt><dd className="inline break-words">{row.details.venue}</dd></div>}
                  {row.details.address && <div><dt className="inline text-gray-500">Address: </dt><dd className="inline break-words">{row.details.address}</dd></div>}
                  {row.details.link && (
                    <div>
                      <dt className="inline text-gray-500">Link (open it before publishing): </dt>
                      <dd className="inline break-all"><a href={row.details.link} target="_blank" rel="nofollow ugc noopener noreferrer" className="underline underline-offset-2">{row.details.link}</a></dd>
                    </div>
                  )}
                </dl>
                {row.body && <p className="text-sm text-gray-900 mt-2 break-words whitespace-pre-line">{row.body}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {row.status !== 'approved' && (
                  <button type="button" disabled={busy !== null} onClick={() => void review(row, 'approved')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm bg-gray-950 text-white hover:bg-gray-800 disabled:opacity-50 cursor-pointer">
                    {busy === row.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Publish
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
        ))}
      </ul>
    </div>
  );
}
