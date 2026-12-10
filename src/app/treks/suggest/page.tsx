'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import NepalMapLoader from '@/components/map/nepal-map-loader';
import { useRequireAuth } from '@/hooks/use-require-auth';
import { encodePolyline } from '@/lib/map/hash';
import { formatDistance, lineLengthMeters, type LngLat } from '@/lib/map/geo';
import { simplifyToCap } from '@/lib/map/saved-routes';
import { MAX_TREK_NOTE, MIN_SHARED_TREK_M, cleanTrekName, cleanTrekNote } from '@/lib/treks/shared';
import { singleFlight } from '@/lib/single-flight';
import '../treks.css';

interface Mine { id: string; slug: string; name: string; status: 'pending' | 'approved' | 'rejected'; lengthM: number }

const STATUS_TEXT: Record<Mine['status'], string> = { pending: 'Waiting for review', approved: 'Published', rejected: 'Not published' };

function boundsOf(points: LngLat[]): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of points) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
}

export default function SuggestTrekPage() {
  const { ready } = useRequireAuth('/treks/suggest');
  const [points, setPoints] = useState<LngLat[] | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'done'; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [mine, setMine] = useState<Mine[]>([]);
  // One request at a time: a double click must not send the trek twice.
  const once = useMemo(() => singleFlight((ids) => setSending(ids.length > 0)), []);

  const loadMine = () => {
    fetch('/api/treks/suggestions').then((r) => (r.ok ? r.json() : { treks: [] })).then((d) => setMine((d as { treks: Mine[] }).treks ?? [])).catch(() => {});
  };
  useEffect(() => { if (ready) loadMine(); }, [ready]);

  const onFile = async (file: File | undefined) => {
    setMessage(null);
    setPoints(null);
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) return setMessage({ kind: 'error', text: 'That file is over 25 MB. Export a smaller GPX from your app.' });
    // Loaded on demand: the file readers are only needed here.
    const { parseTrackFile } = await import('@/lib/map/tracks');
    const tracks = parseTrackFile(file.name, await file.text());
    if (tracks.length === 0) return setMessage({ kind: 'error', text: 'No track found in that file. GPX, KML and GeoJSON lines are supported.' });
    // One line per trek: the longest in the file.
    const longest = tracks.reduce((a, b) => (lineLengthMeters(b.points) > lineLengthMeters(a.points) ? b : a));
    if (lineLengthMeters(longest.points) < MIN_SHARED_TREK_M) return setMessage({ kind: 'error', text: 'That recording is under a kilometre. Share a recording of the whole trek.' });
    setPoints(longest.points);
    if (!name.trim()) setName(longest.name.replace(/[_-]+/g, ' ').slice(0, 80));
    if (tracks.length > 1) setMessage({ kind: 'done', text: `The file has ${tracks.length} lines; the longest one is shown and will be sent.` });
  };

  const send = () => once('send', async () => {
    if (!points) return;
    const cleanName = cleanTrekName(name);
    if (!cleanName) return setMessage({ kind: 'error', text: 'Give the trek a name of 3 to 80 characters.' });
    const cleanNote = cleanTrekNote(note);
    if (cleanNote == null) return setMessage({ kind: 'error', text: `Keep the note to one line of at most ${MAX_TREK_NOTE} characters.` });
    if (!agreed) return setMessage({ kind: 'error', text: 'Tick the box to confirm the recording is yours to share.' });
    try {
      const fitted = simplifyToCap(points);
      const res = await fetch('/api/treks/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, note: cleanNote, geometry: encodePolyline(fitted.points), agreed: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return setMessage({ kind: 'error', text: data.error || 'It could not be sent. Try again.' });
      setMessage({ kind: 'done', text: 'Sent. It will appear on the site once it has been reviewed; you will get a notification either way.' });
      setPoints(null);
      setName('');
      setNote('');
      setAgreed(false);
      loadMine();
    } catch {
      setMessage({ kind: 'error', text: 'It could not be sent. Check your connection and try again.' });
    }
  });

  const withdraw = async (t: Mine) => {
    if (!window.confirm(`Withdraw “${t.name}”?${t.status === 'approved' ? ' Its page will be taken down.' : ''}`)) return;
    const res = await fetch(`/api/treks/suggestions/${encodeURIComponent(t.id)}`, { method: 'DELETE' });
    if (res.ok || res.status === 404) loadMine();
  };

  if (!ready) return <main className="trek-hero"><p className="trek-lead">Loading…</p></main>;

  return (
    <main>
      <div className="trek-hero">
        <p className="trek-crumb"><Link href="/treks">Treks of Nepal</Link></p>
        <h1 className="t-display trek-title">Share a trek</h1>
        <p className="trek-lead">
          Walked a trek that is missing from the list? Send your own recording of it. It is looked over before anything
          appears on the site, then gets a page with a map, an elevation profile and downloads, credited to you.
        </p>
      </div>

      <div className="trek-shell">
        <section className="trek-section" aria-labelledby="suggest-file-h">
          <h2 id="suggest-file-h">Your recording</h2>
          <div className="trek-form">
            <label>
              <span>A GPX, KML or GeoJSON file from your watch, phone or mapping app</span>
              <input type="file" accept=".gpx,.kml,.geojson,.json,application/gpx+xml,application/vnd.google-earth.kml+xml,application/geo+json" onChange={(e) => void onFile(e.target.files?.[0])} />
            </label>

            {points && (
              <>
                <p className="trek-saved">{formatDistance(lineLengthMeters(points))}, {points.length.toLocaleString('en-US')} points</p>
                <NepalMapLoader key={points.length + ':' + points[0].join(',')} embed={{ sections: [points], bbox: boundsOf(points) }} />
                <label>
                  <span>Name of the trek</span>
                  <input type="text" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Pikey Peak trek" />
                </label>
                <label>
                  <span>One line about it, if you like: where it starts and ends, how many days</span>
                  <input type="text" value={note} maxLength={MAX_TREK_NOTE} onChange={(e) => setNote(e.target.value)} />
                </label>
                <label className="trek-check">
                  <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                  <span>
                    This is my own recording, or I have the right to share it. OnNepal may publish it, credited to my display name
                    as it is today, for anyone to download and reuse under the Creative Commons Attribution licence (CC BY 4.0).
                  </span>
                </label>
                <div className="trek-actions">
                  <button type="button" className="btn btn-primary" onClick={() => void send()} disabled={sending}>{sending ? 'Sending…' : 'Send for review'}</button>
                </div>
              </>
            )}
            {message && <p className="trek-note" role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}
          </div>
        </section>

        {mine.length > 0 && (
          <section className="trek-section" aria-labelledby="suggest-mine-h">
            <h2 id="suggest-mine-h">Treks you have sent</h2>
            <table className="trek-list">
              <thead><tr><th scope="col">Trek</th><th scope="col" className="num">Length</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {mine.map((t) => (
                  <tr key={t.id}>
                    <td>{t.status === 'approved' ? <Link href={`/treks/shared/${t.slug}`}>{t.name}</Link> : t.name}</td>
                    <td className="num">{formatDistance(t.lengthM)}</td>
                    <td>{STATUS_TEXT[t.status]}</td>
                    <td><button type="button" className="trek-withdraw" onClick={() => void withdraw(t)}>Withdraw</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <p className="trek-source">
          A shared trek is checked for obvious problems (wrong place, not a trek, someone else&rsquo;s file) but not walked,
          and its page says so. You can withdraw it at any time from this page: its page and downloads go at once, though
          copies people have already downloaded stay under the licence.
        </p>
      </div>
    </main>
  );
}
