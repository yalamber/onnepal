'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRequireAuth } from '@/hooks/use-require-auth';
import {
  KIND_LABEL, MAX_ANSWER, MAX_NOTE, MAX_QUESTION, MAX_TIP, PLACE_CATEGORIES, cleanCityPost, kathmanduToday,
  postFormHref, postHeadline, type CityPost, type CityPostKind, type CityPostStatus, type PlaceCategory,
} from '@/lib/city-posts';
import { diasporaCityBySlug } from '@/lib/nepal-cities';
import { singleFlight } from '@/lib/single-flight';
import './board.css';

type Mine = CityPost & { city: string; status: CityPostStatus };

const STATUS_TEXT: Record<CityPostStatus, string> = { pending: 'Waiting for review', approved: 'Published', rejected: 'Not published' };
const CHOICES: Array<{ kind: Exclude<CityPostKind, 'answer'>; label: string }> = [
  { kind: 'place', label: 'A place' },
  { kind: 'event', label: 'An event' },
  { kind: 'tip', label: 'A tip' },
  { kind: 'question', label: 'A question' },
];
const BODY_MAX: Record<CityPostKind, number> = { place: MAX_NOTE, event: MAX_NOTE, tip: MAX_TIP, question: MAX_QUESTION, answer: MAX_ANSWER };
const BODY_LABEL: Record<CityPostKind, string> = {
  place: 'A few words about it, if you like: what it is good for, when it is open',
  event: 'A few words about it, if you like: who it is for, whether to register',
  tip: 'Your tip',
  question: 'Your question',
  answer: 'Your answer',
};

/**
 * The form a signed-in member posts to a city page from, and the list of
 * what they have sent. `to` is the question an answer replies to.
 */
export function CityPostForm({ slug, city, initialKind, to }: { slug: string; city: string; initialKind: CityPostKind; to: string | null }) {
  const { ready } = useRequireAuth(postFormHref(slug, initialKind, to ?? undefined));
  const [kind, setKind] = useState<CityPostKind>(initialKind);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<PlaceCategory | ''>('');
  const [address, setAddress] = useState('');
  const [link, setLink] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'done'; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [mine, setMine] = useState<Mine[]>([]);
  // The question being answered: undefined while loading, null when it is not on the page, 'failed' when it could not be read.
  const [question, setQuestion] = useState<CityPost | null | undefined | 'failed'>(undefined);
  // One request at a time: a double click must not send the post twice.
  const once = useMemo(() => singleFlight((ids) => setSending(ids.length > 0)), []);
  // Withdrawing is its own lane, so it does not make the Send button read "Sending…".
  const onceWithdraw = useMemo(() => singleFlight(), []);

  const loadMine = () => {
    fetch('/api/city-posts/mine').then((r) => (r.ok ? r.json() : { posts: [] })).then((d) => setMine((d as { posts: Mine[] }).posts ?? [])).catch(() => {});
  };
  useEffect(() => { if (ready) loadMine(); }, [ready]);

  useEffect(() => {
    if (initialKind !== 'answer') return;
    fetch(`/api/city-posts?city=${encodeURIComponent(slug)}`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d) => setQuestion(((d as { posts?: CityPost[] }).posts ?? []).find((p) => p.id === to && p.kind === 'question') ?? null))
      .catch(() => setQuestion('failed'));
  }, [initialKind, slug, to]);

  const pick = (k: CityPostKind) => { setKind(k); setMessage(null); };

  const send = () => once('send', async () => {
    setMessage(null);
    const draft = { kind, parentId: to, title, body, category, address, link, date, time, venue };
    const checked = cleanCityPost(draft, kathmanduToday());
    if (!checked.ok) return setMessage({ kind: 'error', text: checked.error });
    if (!agreed) return setMessage({ kind: 'error', text: 'Tick the box to confirm this can be shown publicly under your display name.' });
    try {
      const res = await fetch('/api/city-posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, city: slug, agreed: true }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        return setMessage({ kind: 'error', text: data.error && res.status < 500 ? data.error : 'That could not be sent just now. Try again in a moment.' });
      }
      setTitle(''); setBody(''); setCategory(''); setAddress(''); setLink(''); setDate(''); setTime(''); setVenue(''); setAgreed(false);
      setMessage({ kind: 'done', text: `Sent. It will appear on the ${city} page once it has been read, and you will get a notification either way.` });
      loadMine();
    } catch {
      setMessage({ kind: 'error', text: 'That could not be sent just now. Check your connection and try again.' });
    }
  });

  const withdraw = (post: Mine) => onceWithdraw(`withdraw:${post.id}`, async () => {
    const what = post.kind === 'question' ? 'this question and any answers to it' : `this ${KIND_LABEL[post.kind].toLowerCase()}`;
    if (!window.confirm(`Withdraw ${what}? It is deleted and cannot be brought back.`)) return;
    try {
      const res = await fetch(`/api/city-posts/${encodeURIComponent(post.id)}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(String(res.status));
      setMine((cur) => cur.filter((p) => p.id !== post.id));
      if (post.kind === 'question') loadMine(); // its answers went with it
    } catch {
      setMessage({ kind: 'error', text: 'That could not be withdrawn just now. Try again in a moment.' });
    }
  });

  if (!ready) return <p className="cb-empty">Checking that you are signed in…</p>;

  const answering = kind === 'answer';
  const gone = answering && question === null;

  return (
    <div className="cpf-shell">
      {!answering && (
        <div className="cpf-kinds" role="group" aria-label="What are you posting?">
          {CHOICES.map((c) => (
            <button key={c.kind} type="button" className="cpf-kind" aria-pressed={kind === c.kind} onClick={() => pick(c.kind)}>{c.label}</button>
          ))}
        </div>
      )}

      {answering && question && question !== 'failed' && <p className="cpf-quote">{question.body}</p>}
      {answering && question === 'failed' && <p className="cpf-msg" role="alert">The question could not be loaded just now. You can still write your answer; it is checked when you send it.</p>}
      {answering && question === undefined && <p className="cb-empty">Loading the question…</p>}
      {gone && (
        <p className="cpf-msg" role="alert">
          That question is no longer on the page. <Link className="cb-more" href={`/city/${slug}#board`}>Back to {city}</Link>
        </p>
      )}

      {!gone && (
        <form className="cpf-form" onSubmit={(e) => { e.preventDefault(); void send(); }} noValidate>
          {kind === 'place' && (
            <>
              <label>
                <span>Name of the place</span>
                <input type="text" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />
              </label>
              <label>
                <span>Kind of place</span>
                <select value={category} onChange={(e) => setCategory(e.target.value as PlaceCategory | '')}>
                  <option value="">Choose one</option>
                  {Object.entries(PLACE_CATEGORIES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label>
                <span>Address or area, if you know it</span>
                <input type="text" value={address} maxLength={160} onChange={(e) => setAddress(e.target.value)} autoComplete="off" />
              </label>
            </>
          )}
          {kind === 'event' && (
            <>
              <label>
                <span>Title of the event</span>
                <input type="text" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />
              </label>
              <label>
                <span>Date</span>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <label>
                <span>Time, if set</span>
                <input type="text" value={time} maxLength={40} onChange={(e) => setTime(e.target.value)} placeholder="6 pm" autoComplete="off" />
              </label>
              <label>
                <span>Venue</span>
                <input type="text" value={venue} maxLength={120} onChange={(e) => setVenue(e.target.value)} autoComplete="off" />
              </label>
            </>
          )}
          {(kind === 'place' || kind === 'event') && (
            <label>
              <span>Website or map link, if there is one</span>
              <input type="url" inputMode="url" value={link} maxLength={300} onChange={(e) => setLink(e.target.value)} placeholder="https://" autoComplete="off" />
            </label>
          )}
          <label>
            <span>{BODY_LABEL[kind]}</span>
            <textarea value={body} maxLength={BODY_MAX[kind]} onChange={(e) => setBody(e.target.value)} />
            <span className="cpf-hint">Plain text, up to {BODY_MAX[kind]} characters. Leave out phone numbers and anything private: this will be public.</span>
          </label>
          <label className="cpf-check">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              This is true as far as I know and is mine to post. OnNepal may show it publicly on the {city} page, credited
              to my display name as it is today.
            </span>
          </label>
          <div>
            <button type="submit" className="btn btn-primary" disabled={sending}>{sending ? 'Sending…' : 'Send for review'}</button>
          </div>
          {message && <p className="cpf-msg" role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}
        </form>
      )}

      {mine.length > 0 && (
        <section className="cpf-mine" aria-labelledby="cpf-mine-h">
          <h2 id="cpf-mine-h" className="t-display">What you have sent</h2>
          <ul>
            {mine.map((p) => (
              <li key={p.id}>
                <span className="cpf-what">
                  {KIND_LABEL[p.kind]} for{' '}
                  <Link className="cb-more" href={`/city/${p.city}#board`}>{diasporaCityBySlug(p.city)?.name ?? p.city}</Link>: {postHeadline(p)}
                </span>
                <span>{STATUS_TEXT[p.status]}</span>
                <button type="button" className="cpf-withdraw" onClick={() => void withdraw(p)}>Withdraw</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="cb-foot">
        Every post is read before it appears, to keep out spam, adverts and anything unkind or untrue. You can withdraw
        yours at any time from this page and it leaves the site at once.
      </p>
    </div>
  );
}
