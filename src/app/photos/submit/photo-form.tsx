'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { Combobox } from '@/components/ui/combobox';
import { useRequireAuth } from '@/hooks/use-require-auth';
import { MAX_CAPTION, MIN_LONG_EDGE, cleanPhotoCaption, cleanTakenOn, resizePlan, takenOnFromParts } from '@/lib/member-photos';
import { singleFlight } from '@/lib/single-flight';

type Group = { label: string; options: Array<{ value: string; label: string }> };
interface Mine { id: string; caption: string; placeName: string | null; status: 'pending' | 'approved' | 'rejected'; featured: boolean }

const STATUS_TEXT: Record<Mine['status'], string> = { pending: 'Waiting for review', approved: 'Published', rejected: 'Not published' };
const MAX_FILE_BYTES = 40 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** This year back to 1990: far enough for an old favourite. */
const YEARS = Array.from({ length: new Date().getFullYear() - 1989 }, (_, i) => String(new Date().getFullYear() - i));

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
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  // "2026-10" when both are chosen; '' when neither is; null when only one is.
  const takenOn = takenOnFromParts(month, year);
  /** About the chosen file: shown beside the photo box, where the reader is looking. */
  const [fileMessage, setFileMessage] = useState<string | null>(null);
  const [over, setOver] = useState(false);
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
    setFileMessage(null);
    // The photo already chosen stays until its replacement is ready (or is refused).
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return setFileMessage('That file is over 40 MB. Choose a smaller one.');
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return setFileMessage('That is not a photo. Choose a JPEG or PNG.');
    setReading(true);
    try {
      let bitmap: ImageBitmap;
      try {
        // Turned the right way up from the camera's orientation; older browsers do that anyway.
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
      } catch {
        return setFileMessage('This browser cannot read that file. Choose a JPEG or PNG (iPhone HEIC photos: export as JPEG first). A very large photo may need making smaller first.');
      }
      try {
        const plan = resizePlan(bitmap.width, bitmap.height);
        if (!plan) {
          return setFileMessage(`That photo is too small or too narrow. Choose one at least ${MIN_LONG_EDGE} pixels on its long side, and not a panorama strip.`);
        }
        const large = await copyAt(bitmap, plan.large.w, plan.large.h, 2_400_000);
        const small = await copyAt(bitmap, plan.small.w, plan.small.h, 650_000);
        if (pick === pickRef.current) setCopies({ large, small, preview: URL.createObjectURL(small) });
      } finally {
        bitmap.close();
      }
    } catch {
      setFileMessage('That photo could not be prepared. Try another one.');
    } finally {
      setReading(false);
    }
  };

  const send = () => once('send', async () => {
    setMessage(null);
    if (!copies) return setMessage({ kind: 'error', text: 'Choose a photo first.' });
    const clean = cleanPhotoCaption(caption);
    if (!clean) return setMessage({ kind: 'error', text: `Give the photo a caption of 3 to ${MAX_CAPTION} characters.` });
    if (takenOn == null) return setMessage({ kind: 'error', text: 'Choose both the month and the year it was taken, or leave both out.' });
    if (cleanTakenOn(takenOn, new Date()) == null) return setMessage({ kind: 'error', text: 'That month has not happened yet. Choose an earlier one, or leave it out.' });
    if (!own || !people) return setMessage({ kind: 'error', text: 'Tick both boxes to confirm the photo can be shared.' });
    const form = new FormData();
    form.set('large', copies.large, 'large.jpg');
    form.set('small', copies.small, 'small.jpg');
    form.set('caption', clean);
    form.set('place', place);
    form.set('takenOn', takenOn ?? '');
    form.set('agreed', 'yes');
    try {
      const res = await fetch('/api/photos', { method: 'POST', body: form });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        return setMessage({ kind: 'error', text: data.error && res.status < 500 ? data.error : 'That could not be sent just now. Try again in a moment.' });
      }
      setCopies(null); setCaption(''); setMonth(''); setYear(''); setOwn(false); setPeople(false);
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
      <form className="mpf mpf-steps" onSubmit={(e) => { e.preventDefault(); void send(); }} noValidate>
        <section className="mpf-step" aria-labelledby="mpf-s1">
          <h2 id="mpf-s1" className="t-display"><span className="mpf-step-n">1 of 3</span> The photo</h2>
          <div className="mpf-step-body">
            {!copies && (
              <label
                className="mpf-drop"
                data-over={over}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  // Handled here, not left to the input under the pointer: that works in Chrome but is not promised everywhere.
                  e.preventDefault();
                  setOver(false);
                  void onFile(e.dataTransfer.files?.[0]);
                }}
              >
                <ImagePlus aria-hidden="true" />
                <span className="mpf-drop-title">Choose a photo, or drop one here</span>
                <span className="mpf-drop-sub">JPEG or PNG, at least {MIN_LONG_EDGE} pixels on its long side</span>
                <input type="file" accept={ACCEPT} aria-label="Choose a photo" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            )}
            {copies && (
              <div className="mpf-chosen">
                <div className="mpf-preview">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={copies.preview} alt="The photo you chose" />
                </div>
                <div className="mpf-chosen-bar">
                  <span>Ready to send: {Math.round(copies.large.size / 1024).toLocaleString('en-US')} KB after resizing.</span>
                  <label className="mpf-swap">
                    Choose a different photo
                    <input type="file" accept={ACCEPT} aria-label="Choose a different photo" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                </div>
              </div>
            )}
            <p className="mpf-msg" role="status" aria-live="polite">{reading ? 'Preparing the photo…' : ''}</p>
            {fileMessage && <p className="mpf-msg" role="alert">{fileMessage}</p>}
            <p className="mpf-hint">
              It is made smaller in your browser before it is sent, and its camera data (including any GPS position) is left out.
            </p>
          </div>
        </section>

        <section className="mpf-step" aria-labelledby="mpf-s2">
          <h2 id="mpf-s2" className="t-display"><span className="mpf-step-n">2 of 3</span> About it</h2>
          <div className="mpf-step-body">
            <div className="mpf-field">
              <label htmlFor="mpf-caption">Caption: what and where it is</label>
              <input id="mpf-caption" type="text" value={caption} maxLength={MAX_CAPTION} onChange={(e) => setCaption(e.target.value)} placeholder="Machhapuchhre from Sarangkot at dawn" autoComplete="off" aria-describedby="mpf-caption-n" />
              <span id="mpf-caption-n" className="mpf-hint">{caption.trim().length} of {MAX_CAPTION} characters</span>
            </div>
            <Combobox
              label="Place"
              hint="A trek, a town in Nepal or a city abroad. Leave it empty if it is none of these."
              groups={groups}
              value={place}
              onChange={setPlace}
              placeholder="Type a trek, town or city"
            />
            <div className="mpf-when" role="group" aria-labelledby="mpf-when-l">
              <span id="mpf-when-l" className="mpf-field-label">When it was taken, if you know</span>
              <div className="mpf-when-row">
                <select className="dd-select" aria-label="Month" value={month} data-empty={!month} onChange={(e) => setMonth(e.target.value)}>
                  <option value="">Month</option>
                  {MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
                </select>
                <select className="dd-select" aria-label="Year" value={year} data-empty={!year} onChange={(e) => setYear(e.target.value)}>
                  <option value="">Year</option>
                  {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>
          </div>
        </section>

        <section className="mpf-step" aria-labelledby="mpf-s3">
          <h2 id="mpf-s3" className="t-display"><span className="mpf-step-n">3 of 3</span> Your say-so</h2>
          <div className="mpf-step-body">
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
          </div>
        </section>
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
