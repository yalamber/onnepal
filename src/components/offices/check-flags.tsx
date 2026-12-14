'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';

interface Flag { key: string; kind: string; office: string; officeTitle: string; recorded: string | null; found: string; source: { label: string; url: string } }

const KIND: Record<string, string> = {
  'not-listed': 'Not on Parliament’s list',
  'different-member': 'Parliament lists someone else',
  'role-unrecorded': 'Not recorded here',
  'role-different': 'Parliament lists someone else',
  headline: 'In the news',
};

/** The daily check's flags, on the admin page for office changes: each to look into, then record or dismiss. */
export function CheckFlags() {
  const [data, setData] = useState<{ flags: Flag[]; dismissed: number; note: string; parliamentAsOf: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await fetch('/api/admin/office-check', { cache: 'no-store' });
      const j = (await r.json()) as { flags: Flag[]; dismissed: number; note: string; parliamentAsOf: string; error?: string };
      if (!r.ok) throw new Error(j.error ?? String(r.status));
      setData(j);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not run the check.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const dismiss = async (f: Flag) => {
    setBusy(f.key);
    try {
      const r = await fetch('/api/admin/office-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: f.key }) });
      if (!r.ok) throw new Error(String(r.status));
      setData((d) => (d ? { ...d, flags: d.flags.filter((x) => x.key !== f.key), dismissed: d.dismissed + 1 } : d));
    } catch {
      setError('Could not dismiss that. Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="check-h" className="mb-8 border border-gray-200 rounded-lg p-4">
      <h2 id="check-h" className="font-semibold text-gray-950">Daily check</h2>
      {data && <p className="mt-1 text-sm text-gray-500">{data.note} Parliament&rsquo;s list is read daily; it last changed on {data.parliamentAsOf}.{data.dismissed ? ` ${data.dismissed} dismissed.` : ''}</p>}
      {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
      {!data && !error && <div className="py-6 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>}
      {data && data.flags.length === 0 && <p className="mt-3 text-sm text-gray-700">Nothing to look at: every recorded holder matches.</p>}
      {data && data.flags.length > 0 && (
        <ul className="mt-3 space-y-2">
          {data.flags.map((f) => (
            <li key={f.key} className="text-sm border-t border-gray-100 pt-2 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p><span className="text-xs uppercase tracking-wide text-gray-500">{KIND[f.kind] ?? f.kind}</span> · <Link href={`/offices/${f.office}`} className="underline underline-offset-2">{f.officeTitle}</Link></p>
                <p className="text-gray-950 mt-0.5">Recorded: <bdi>{f.recorded ?? 'no one'}</bdi></p>
                <p className="text-gray-700 break-words"><bdi>{f.found}</bdi> (<a href={f.source.url} target="_blank" rel="nofollow noopener noreferrer" className="underline underline-offset-2">{f.source.label}</a>)</p>
              </div>
              <div className="flex gap-2">
                <Link href={`/offices/${f.office}/suggest`} className="px-3 py-1.5 rounded-md text-sm bg-gray-950 text-white hover:bg-gray-800">Record a change</Link>
                <button type="button" disabled={busy !== null} onClick={() => void dismiss(f)} className="px-3 py-1.5 rounded-md text-sm border border-gray-200 text-gray-700 hover:border-gray-400 disabled:opacity-50 cursor-pointer">Dismiss</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
