'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRequireAuth } from '@/hooks/use-require-auth';
import { MAX_CAPTION, MIN_LONG_EDGE, cleanPhotoCaption, cleanTakenOn, resizePlan } from '@/lib/member-photos';
import { singleFlight } from '@/lib/single-flight';

type Group = { label: string; options: Array<{ value: string; label: string }> };
interface Mine { id: string; caption: string; placeName: string | null; status: 'pending' | 'approved' | 'rejected'; featured: boolean }

const STATUS_TEXT: Record<Mine['status'], string> = { pending: 'Waiting for review', approved: 'Published', rejected: 'Not published' };
const MAX_FILE_BYTES = 40 * 1024 * 1024;

/**
 * A JPEG copy of the photo at the given size. Drawing it on a canvas and
 * saving it again keeps only the picture: the camera data (GPS position,
 * camera, owner) is not carried over.
 */
async function copyAt(bitmap: ImageBitmap, w: number, h: number, maxBytes: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  for (const q of [0.86, 0.78, 0.7]) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q));
    if (blob && blob.size <= maxBytes) return blob;
  }
  throw new Error('too large');
}

export function PhotoForm({ groups, initialPlace }: { groups: Group[]; initialPlace: string }) {
  const { ready } = useRequireAuth(`/photos/submit${initialPlace ? `?place=${encodeURIComponent(initialPlace)}` : ''}`);
  const [copies, setCopies] = useState<{ large: Blob; small: Blob; preview: string } | null>(null);
  const [caption, setCaption] = useState('');
  const [place, setPlace] = useState(initialPlace);
  const [takenOn, setTakenOn] = useState('');
  const [own, setOwn] = useState(false);
  const [people, setPeople] = useState(false);
  const [reading, setReading] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'done'; text: string } | null>(null);
  const [mine, setMine] = useState<Mine[]>([]);
  // One request at a time: a double click must not send the photo twice.
  const once = useMemo(() => singleFlight((ids) => setSending(ids.includes('send'))), []);
  // Only the latest chosen file counts, if two are chosen in quick succession.
  const pickRef = useRef(0);

  const loadMine = () => {
    fetch('/api/photos/mine').then((r) => (r.ok ? r.json() : { photos: [] })).then((d) => setMine((d as { photos: Mine[] }).photos ?? [])).catch(() => {});
  };
  useEffect(() => { if (ready) loadMine(); }, [ready]);
  useEffect(() => () => { if (copies) URL.revokeObjectURL(copies.preview); }, [copies]);

  const onFile = async (file: File | undefined) => {
    const pick = ++pickRef.current;
    setMessage(null);
    setCopies(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return setMessage({ kind: 'error', text: 'That file is over 40 MB. Choose a smaller one.' });
    setReading(true);
    try {
      let bitmap: ImageBitmap;
      try {
        // Turned the right way up from the camera's orientation; older browsers do that anyway.
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
      } catch {
        return setMessage({ kind: 'error', text: 'This browser cannot read that file. Choose a JPEG or PNG (iPhone HEIC photos: export as JPEG first). A very large photo may need making smaller first.' });
      }
      try {
        const plan = resizePlan(bitmap.width, bitmap.height);
        if (!plan) {
          return setMessage({ kind: 'error', text: `That photo is too small or too narrow. Choose one at least ${MIN_LONG_EDGE} pixels on its long side, and not a panorama strip.` });
        }
        const large = await copyAt(bitmap, plan.large.w, plan.large.h, 2_400_000);
        const small = await copyAt(bitmap, plan.small.w, plan.small.h, 650_000);
        if (pick === pickRef.current) setCopies({ large, small, preview: URL.createObjectURL(small) });
      } finally {
        bitmap.close();
      }
    } catch {
      setMessage({ kind: 'error', text: 'That photo could not be prepared. Try another one.' });
    } finally {
      setReading(false);
    }
  };

  const send = () => once('send', async () => {
    setMessage(null);
    if (!copies) return setMessage({ kind: 'error', text: 'Choose a photo first.' });
    const clean = cleanPhotoCaption(caption);
    if (!clean) return setMessage({ kind: 'error', text: `Give the photo a caption of 3 to ${MAX_CAPTION} characters.` });
    if (cleanTakenOn(takenOn, new Date()) == null) return setMessage({ kind: 'error', text: 'Give the month it was taken, or leave it out.' });
    if (!own || !people) return setMessage({ kind: 'error', text: 'Tick both boxes to confirm the photo can be shared.' });
    const form = new FormData();
    form.set('large', copies.large, 'large.jpg');
    form.set('small', copies.small, 'small.jpg');
    form.set('caption', clean);
    form.set('place', place);
    form.set('takenOn', takenOn);
    form.set('agreed', 'yes');
    try {
      const res = await fetch('/api/photos', { method: 'POST', body: form });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        return setMessage({ kind: 'error', text: data.error && res.status < 500 ? data.error : 'That could not be sent just now. Try again in a moment.' });
      }
      setCopies(null); setCaption(''); setTakenOn(''); setOwn(false); setPeople(false);
      setMessage({ kind: 'done', text: 'Sent. It will appear once it has been checked, and you will get a notification either way.' });
      loadMine();
    } catch {
      setMessage({ kind: 'error', text: 'That could not be sent just now. Check your connection and try again.' });
    }
  });

  const withdraw = (p: Mine) => once(`withdraw:${p.id}`, async () => {
    if (!window.confirm(`Withdraw “${p.caption}”? It is deleted from OnNepal and cannot be brought back.`)) return;
    try {
      const res = await fetch(`/api/photos/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(String(res.status));
      setMine((cur) => cur.filter((x) => x.id !== p.id));
    } catch {
      setMessage({ kind: 'error', text: 'That could not be withdrawn just now. Try again in a moment.' });
    }
  });

  if (!ready) return <p className="mp-empty">Checking that you are signed in…</p>;

  return (
    <>
      <form className="mpf" onSubmit={(e) => { e.preventDefault(); void send(); }} noValidate>
        <label>
          <span>Your photo: JPEG or PNG, at least {MIN_LONG_EDGE} pixels on its long side</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
          <span className="mpf-hint">It is made smaller in your browser before it is sent, and its camera data (including any GPS position) is left out.</span>
        </label>
        <p className="mp-empty" role="status" aria-live="polite">{reading ? 'Preparing the photo…' : ''}</p>
        {copies && (
          <div className="mpf-preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={copies.preview} alt="The photo you chose" />
          </div>
        )}
        <label>
          <span>Caption: what and where it is</span>
          <input type="text" value={caption} maxLength={MAX_CAPTION} onChange={(e) => setCaption(e.target.value)} placeholder="Machhapuchhre from Sarangkot at dawn" autoComplete="off" />
        </label>
        <label>
          <span>Place, if it is on a trek, in a town in Nepal, or in a city abroad</span>
          <select value={place} onChange={(e) => setPlace(e.target.value)}>
            <option value="">None of these</option>
            {groups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label>
          <span>Month it was taken, if you know it</span>
          <input type="month" value={takenOn} onChange={(e) => setTakenOn(e.target.value)} max={new Date().toISOString().slice(0, 7)} />
        </label>
        <label className="mpf-check">
          <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} />
          <span>
            I took this photo. OnNepal may publish it credited to my display name as it is today, and anyone may reuse
            it under the Creative Commons Attribution licence (CC BY 4.0), with that credit.
          </span>
        </label>
        <label className="mpf-check">
          <input type="checkbox" checked={people} onChange={(e) => setPeople(e.target.checked)} />
          <span>Anyone who can be recognised in it agreed to be photographed and to the photo being shared.</span>
        </label>
        <div>
          <button type="submit" className="btn btn-primary" disabled={sending || reading}>{sending ? 'Sending…' : 'Send for review'}</button>
        </div>
        {message && <p className="mpf-msg" role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      </form>

      {mine.length > 0 && (
        <section className="mpf-mine" aria-labelledby="mpf-mine-h">
          <h2 id="mpf-mine-h" className="t-display">Photos you have shared</h2>
          <ul>
            {mine.map((p) => (
              <li key={p.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/photos/${encodeURIComponent(p.id)}/image?size=800`} alt="" loading="lazy" />
                <span className="mpf-what">
                  {p.caption}{p.placeName ? ` (${p.placeName})` : ''}
                  <span className="mpf-status">{STATUS_TEXT[p.status]}{p.featured ? ', heading its page' : ''}</span>
                </span>
                <button type="button" className="mpf-withdraw" onClick={() => void withdraw(p)} aria-label={`Withdraw “${p.caption}”`}>Withdraw</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mpf-foot">
        Photos are checked before they appear, to keep out other people&rsquo;s work, adverts, and anything unkind.
        You can withdraw yours at any time: it leaves OnNepal at once, though copies others have already made stay
        under the licence.
      </p>
    </>
  );
}
