'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, Check, X, RefreshCw } from 'lucide-react';
import { singleFlight } from '@/lib/single-flight';

type Status = 'pending' | 'approved' | 'rejected';
interface Row {
  id: string; subject: string; url: string; title: string; description: string; site: string; by: string; createdAt: number; status: Status;
  about: { name: string; href: string } | null;
}

const TABS: Array<{ key: Status; label: string }> = [
  { key: 'pending', label: 'Waiting' },
  { key: 'approved', label: 'Published' },
  { key: 'rejected', label: 'Not published' },
];

export default function AdminCandidateNewsPage() {
  const [status, setStatus] = useState<Status>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const once = useMemo(() => singleFlight(), []);

  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    setRows(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/candidate-news?status=${status}`);
      if (!res.ok) throw new Error(String(res.status));
      const news = ((await res.json()) as { news: Row[] }).news;
      if (isCurrent()) setRows(news);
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

  const review = (row: Row, next: 'approved' | 'rejected') => once('review', async () => {
    setBusy(row.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/candidate-news/${encodeURIComponent(row.id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: next }),
      });
      if (res.status === 404) {
        setRows((cur) => (cur ?? []).filter((r) => r.id !== row.id));
        return setError('That link was withdrawn by the member who sent it.');
      }
      if (!res.ok) throw new Error(String(res.status));
      setRows((cur) => (cur ?? []).filter((r) => r.id !== row.id));
    } catch {
      setError(`Could not ${next === 'approved' ? 'publish' : 'decline'} that link. Try again.`);
    } finally {
      setBusy(null);
    }
  });

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-950 tracking-tight">Candidate news</h1>
          <p className="mt-1 text-sm text-gray-500">
            Links to news reports members have sent for candidates&rsquo; pages. Open each link before publishing: the report should be on a real news site, about this candidate, and the headline and summary should be the report&rsquo;s.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-950 cursor-pointer">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-5" role="group" aria-label="Which links to show">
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

      <ul className="space-y-3">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="border border-gray-200 rounded-lg p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-gray-500">
                  For {row.about ? <Link href={row.about.href} className="underline underline-offset-2">{row.about.name}</Link> : <span className="text-red-700">a page that no longer exists ({row.subject})</span>},{' '}
                  sent by <bdi className="font-medium text-gray-950">{row.by}</bdi>, {new Date(row.createdAt * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
                <p className="font-medium text-gray-950 break-words mt-1.5">{row.title}</p>
                {row.description && <p className="text-sm text-gray-700 mt-1 break-words">{row.description}</p>}
                <p className="text-sm mt-1 break-all">
                  <span className="text-gray-500">{row.site}: </span>
                  <a href={row.url} target="_blank" rel="nofollow ugc noopener noreferrer" className="underline underline-offset-2">{row.url}</a>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {row.status !== 'approved' && (
                  <button type="button" disabled={busy !== null || !row.about} onClick={() => void review(row, 'approved')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm bg-gray-950 text-white hover:bg-gray-800 disabled:opacity-50 cursor-pointer">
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
