'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useCurrentUser } from '@/hooks/use-current-user';
import { NEWS_DESCRIPTION_MAX, NEWS_TITLE_MAX } from '@/lib/candidate-news';

interface News { id: string; url: string; title: string; description: string; site: string; by: string; createdAt: number }

/**
 * News about a candidate: links to reports elsewhere, sent by members and published by an admin. Read in the browser
 * and never cached, so a link taken down is gone at once. OnNepal shows the headline, a short summary and the site;
 * the report itself is on the publisher's site.
 */
export function CandidateNews({ subject, name }: { subject: string; name: string }) {
  const [news, setNews] = useState<News[] | null>(null);
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const user = useCurrentUser();

  const load = useCallback(() => {
    fetch(`/api/candidate-news?subject=${encodeURIComponent(subject)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ news: News[]; note: string }>) : Promise.reject(new Error(String(r.status)))))
      .then((j) => { setNews(j.news); setNote(j.note); })
      .catch(() => setNews([]));
  }, [subject]);
  useEffect(load, [load]);

  return (
    <section aria-labelledby="cand-news-h">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
        <h2 id="cand-news-h" className="t-display" style={{ fontSize: 22 }}>In the news</h2>
        {!open && (
          user.loading ? null : user.userId
            ? <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>Send a news link</button>
            : <Link href={`/login?next=${encodeURIComponent(typeof window === 'undefined' ? '/elections' : window.location.pathname)}`} className="text-sm text-[var(--accent)] underline underline-offset-4">Sign in to send a news link</Link>
        )}
      </div>
      {open && <NewsForm subject={subject} name={name} onDone={() => setOpen(false)} />}
      {news === null && <p className="t-meta">Loading…</p>}
      {news !== null && news.length === 0 && <p className="text-sm text-[var(--ink-500)]">No news links yet.</p>}
      {news && news.length > 0 && (
        <ul className="space-y-4">
          {news.map((n) => (
            <li key={n.id} className="border-t border-[var(--ink-100)] pt-3">
              <a href={n.url} target="_blank" rel="nofollow ugc noopener noreferrer" className="font-medium text-[var(--ink-900)] underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{n.title}</a>
              {n.description && <p className="text-sm text-[var(--ink-700)] mt-1">{n.description}</p>}
              <p className="t-meta mt-1">{n.site} · sent by {n.by} · {new Date(n.createdAt * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
            </li>
          ))}
        </ul>
      )}
      {note && news && news.length > 0 && <p className="t-meta mt-3">{note}</p>}
    </section>
  );
}

function NewsForm({ subject, name, onDone }: { subject: string; name: string; onDone: () => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<'idle' | 'looking' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  const lookUp = async () => {
    setError(null);
    setState('looking');
    try {
      const r = await fetch('/api/candidate-news/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
      const j = (await r.json()) as { title?: string; description?: string; error?: string };
      if (!r.ok) { setError(j.error ?? 'Could not read that link.'); return; }
      if (!j.title && !j.description) setError('That page did not say what it is: type the headline yourself.');
      if (j.title) setTitle(j.title);
      if (j.description) setDescription(j.description);
    } catch {
      setError('Could not read that link just now: type the headline yourself.');
    } finally {
      setState('idle');
    }
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setState('sending');
    try {
      const r = await fetch('/api/candidate-news', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, url, title, description, agreed }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) { setError(j.error ?? 'Could not send that just now. Try again.'); setState('idle'); return; }
      setState('sent');
    } catch {
      setError('Could not send that just now. Try again.');
      setState('idle');
    }
  };

  if (state === 'sent') {
    return (
      <div className="rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper-2)] p-4 mb-4 text-sm" role="status">
        Thank you. The link will appear here once it has been checked. You will get a notification either way.{' '}
        <button type="button" className="underline underline-offset-4" onClick={onDone}>Close</button>
      </div>
    );
  }

  return (
    <form onSubmit={send} className="rounded-[var(--r-md)] border border-[var(--ink-200)] p-4 mb-6 space-y-3 text-sm">
      <p className="text-[var(--ink-700)]">A link to a report about {name} published on a news site. OnNepal shows the headline, a short summary and the site, and links to the report; nothing appears until it has been checked.</p>
      <label className="block">
        <span className="t-meta">Link to the report</span>
        <span className="flex gap-2 mt-1">
          <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" className="flex-1 min-w-0 rounded-[var(--r-sm)] border border-[var(--ink-200)] px-3 py-2" />
          <button type="button" className="btn btn-ghost" disabled={!url || state !== 'idle'} onClick={() => void lookUp()}>{state === 'looking' ? 'Reading…' : 'Fill from the link'}</button>
        </span>
      </label>
      <label className="block">
        <span className="t-meta">Headline</span>
        <input required minLength={8} maxLength={NEWS_TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-[var(--r-sm)] border border-[var(--ink-200)] px-3 py-2" />
      </label>
      <label className="block">
        <span className="t-meta">Short summary (optional, {NEWS_DESCRIPTION_MAX} characters at most)</span>
        <textarea maxLength={NEWS_DESCRIPTION_MAX} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-[var(--r-sm)] border border-[var(--ink-200)] px-3 py-2" />
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required className="mt-1" />
        <span>This link can be shown publicly as sent by my display name.</span>
      </label>
      {error && <p className="text-[var(--crimson-700)]" role="alert">{error}</p>}
      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary" disabled={state !== 'idle' || !agreed}>{state === 'sending' ? 'Sending…' : 'Send for checking'}</button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
