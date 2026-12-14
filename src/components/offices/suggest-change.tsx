'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useCurrentUser } from '@/hooks/use-current-user';
import { CHANGE_NAME_MAX, CHANGE_NOTE_MAX, LEFT_REASONS, TOOK_HOW, type ChangeKind } from '@/lib/offices/changes';

interface Own { id: string; kind: ChangeKind; reason: string; personEn: string; date: string; status: 'pending' | 'approved' | 'rejected' }

const STATUS: Record<Own['status'], string> = { pending: 'waiting to be checked', approved: 'recorded', rejected: 'not recorded' };
const field = 'mt-1 w-full rounded-[var(--r-sm)] border border-[var(--ink-200)] px-3 py-2';

/**
 * "Has this changed?" on an office page: a link to the form (its own page, /offices/<slug>/suggest, where no ads
 * load) and the member's own suggestions for this office, which can be withdrawn while they wait.
 */
export function SuggestChange({ office }: { office: string }) {
  const user = useCurrentUser();
  const [mine, setMine] = useState<Own[]>([]);

  const load = useCallback(() => {
    if (!user.userId) return;
    fetch(`/api/offices/changes/mine?office=${encodeURIComponent(office)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ changes: Own[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((j) => setMine(j.changes))
      .catch(() => setMine([]));
  }, [office, user.userId]);
  useEffect(load, [load]);

  const withdraw = async (id: string) => {
    const r = await fetch(`/api/offices/changes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (r.ok) setMine((cur) => cur.filter((c) => c.id !== id));
  };

  return (
    <section aria-labelledby="suggest-h">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
        <h2 id="suggest-h" className="t-display" style={{ fontSize: 22 }}>Has this changed?</h2>
        {user.loading ? null : user.userId
          ? <Link href={`/offices/${office}/suggest`} className="btn btn-ghost">Suggest a change</Link>
          : <Link href={`/login?next=${encodeURIComponent(`/offices/${office}/suggest`)}`} className="text-sm text-[var(--accent)] underline underline-offset-4">Sign in to suggest a change</Link>}
      </div>
      <p className="text-sm text-[var(--ink-700)] max-w-3xl">
        If someone has left this office or taken it, tell us with a link to a source that says so: a notice on a government, Parliament or Election Commission site is best, a news report will do. It is checked before it appears.
      </p>
      {mine.length > 0 && (
        <div className="mt-4">
          <h3 className="t-meta mb-1">Your suggestions for this office</h3>
          <ul className="text-sm space-y-1">
            {mine.map((c) => (
              <li key={c.id}>
                {c.kind === 'left' ? LEFT_REASONS[c.reason as keyof typeof LEFT_REASONS] : TOOK_HOW[c.reason as keyof typeof TOOK_HOW]}
                {c.personEn && <>: {c.personEn}</>}, {c.date} · <span className="text-[var(--ink-500)]">{STATUS[c.status]}</span>
                {c.status === 'pending' && <> · <button type="button" className="underline underline-offset-4" onClick={() => void withdraw(c.id)}>Withdraw</button></>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** The form itself, on /offices/<slug>/suggest. */
export function ChangeForm({ office, title, holder, earliest, today }: { office: string; title: string; holder: string | null; earliest: string; today: string }) {
  const user = useCurrentUser();
  const back = `/offices/${office}`;
  const [kind, setKind] = useState<ChangeKind>('left');
  const [reason, setReason] = useState('resigned');
  const [personEn, setPersonEn] = useState(holder ?? '');
  const [personNe, setPersonNe] = useState('');
  const [party, setParty] = useState('');
  const [date, setDate] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [note, setNote] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  const pickKind = (k: ChangeKind) => {
    setKind(k);
    setReason(k === 'left' ? 'resigned' : 'by-election');
    setPersonEn(k === 'left' ? holder ?? '' : '');
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setState('sending');
    try {
      const r = await fetch('/api/offices/changes', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ office, kind, reason, personEn, personNe, party, date, sourceUrl, note, agreed }),
      });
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
      <div className="rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper-2)] p-4 my-4 text-sm" role="status">
        Thank you. The change will appear once it has been checked against the source. You will get a notification either way.{' '}
        <Link href={back} className="underline underline-offset-4">Back to the office</Link>
      </div>
    );
  }

  const reasons = kind === 'left' ? LEFT_REASONS : TOOK_HOW;
  if (!user.loading && !user.userId) {
    return <p className="text-sm"><Link href={`/login?next=${encodeURIComponent(`${back}/suggest`)}`} className="underline underline-offset-4">Sign in</Link> to suggest a change.</p>;
  }
  return (
    <form onSubmit={send} className="rounded-[var(--r-md)] border border-[var(--ink-200)] p-4 space-y-3 text-sm max-w-2xl">
      <fieldset>
        <legend className="t-meta">What happened to the office of {title}</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          <label className="flex items-center gap-2"><input type="radio" name="kind" checked={kind === 'left'} onChange={() => pickKind('left')} /> Someone left it</label>
          <label className="flex items-center gap-2"><input type="radio" name="kind" checked={kind === 'took'} onChange={() => pickKind('took')} /> Someone took it</label>
        </div>
      </fieldset>
      <label className="block">
        <span className="t-meta">{kind === 'left' ? 'Why' : 'How'}</span>
        <select className={`${field} dd-select`} value={reason} onChange={(e) => setReason(e.target.value)}>
          {Object.entries(reasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="t-meta">{kind === 'left' ? 'Who left' : 'Who took it'}, in English letters{kind === 'left' ? '' : ' (required)'}</span>
          <input className={field} value={personEn} required={kind === 'took'} maxLength={CHANGE_NAME_MAX} onChange={(e) => setPersonEn(e.target.value)} />
        </label>
        <label className="block">
          <span className="t-meta">The name in Nepali (optional)</span>
          <input className={field} lang="ne" value={personNe} maxLength={CHANGE_NAME_MAX} onChange={(e) => setPersonNe(e.target.value)} />
        </label>
      </div>
      {kind === 'took' && (
        <label className="block">
          <span className="t-meta">Their party (optional)</span>
          <input className={field} value={party} maxLength={CHANGE_NAME_MAX} onChange={(e) => setParty(e.target.value)} />
        </label>
      )}
      <label className="block">
        <span className="t-meta">The date it happened</span>
        <input type="date" className={field} required min={earliest} max={today} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="block">
        <span className="t-meta">Link to the source</span>
        <input type="url" className={field} required placeholder="https://" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} />
      </label>
      <label className="block">
        <span className="t-meta">Anything the checker should know (optional, {CHANGE_NOTE_MAX} characters at most)</span>
        <textarea className={field} rows={2} maxLength={CHANGE_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required className="mt-1" />
        <span>The source I give says this.</span>
      </label>
      {error && <p className="text-[var(--crimson-700)]" role="alert">{error}</p>}
      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary" disabled={state !== 'idle' || !agreed}>{state === 'sending' ? 'Sending…' : 'Send for checking'}</button>
        <Link href={back} className="btn btn-ghost">Cancel</Link>
      </div>
    </form>
  );
}
