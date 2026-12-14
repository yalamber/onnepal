'use client';

import { useState } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { capScale, creditText, footNote, imageFileName, keyColumns, metresPerPixel, scaleBar, wrapText } from '@/lib/map/save-image';

/** A key to draw into the image (the "Your data" classes, when it is on the map). */
export interface ImageKey { title: string; items: Array<{ colour: string; label: string }> }

const PAPER = '#fbfaf7';
const INK = '#0f1419';
const MUTED = '#5a6470';
const FONT = '"Inter Tight", "Inter", system-ui, sans-serif';

/** Resolves once the map has finished loading what is in view, or after `ms` whatever its state. */
function settled(map: MlMap, ms: number): Promise<void> {
  if (map.loaded() && map.areTilesLoaded()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { window.clearTimeout(t); map.off('idle', done); resolve(); };
    const t = window.setTimeout(done, ms);
    map.on('idle', done);
  });
}

/** The map's own picture, copied while the frame is still there (the drawing buffer is not kept after it). */
function grabMap(map: MlMap): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const onRender = () => {
      window.clearTimeout(timer);
      try {
        const src = map.getCanvas();
        const copy = document.createElement('canvas');
        copy.width = src.width;
        copy.height = src.height;
        const ctx = copy.getContext('2d');
        if (!ctx) throw new Error('no 2d context');
        ctx.drawImage(src, 0, 0);
        resolve(copy);
      } catch (e) { reject(e); }
    };
    // A map that draws no frame (a hidden tab) must not leave the button waiting for ever.
    const timer = window.setTimeout(() => { map.off('render', onRender); reject(new Error('no frame')); }, 8000);
    map.once('render', onRender);
    map.triggerRepaint();
  });
}

/** Frees a canvas's memory at once (iOS keeps it until the canvas is collected, and repeated saves add up). */
const release = (c: HTMLCanvasElement) => { c.width = 0; c.height = 0; };

function kathmanduDate(): { iso: string; label: string } {
  const now = new Date();
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const label = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  return { iso, label };
}

/** The finished picture: title, map with scale and north, key, then the credits and where it came from. */
async function compose(map: MlMap, title: string, source: string, key: ImageKey | null): Promise<{ canvas: HTMLCanvasElement; name: string }> {
  await settled(map, 6000);
  const shot = await grabMap(map);
  const r = shot.width / map.getContainer().clientWidth; // device pixels per CSS pixel
  const W = shot.width;
  const shotH = shot.height; // kept: the copy is released once drawn
  const pad = Math.round(16 * r);
  const inner = W - 2 * pad;
  const measureCanvas = document.createElement('canvas');
  const measure = measureCanvas.getContext('2d') as CanvasRenderingContext2D;
  const fits = (font: string) => { measure.font = font; return (s: string) => measure.measureText(s).width; };

  const titleSize = Math.round(22 * r);
  const small = Math.round(11.5 * r);
  const keySize = Math.round(12.5 * r);
  const titleFont = `600 ${titleSize}px ${FONT}`;
  const smallFont = `${small}px ${FONT}`;
  const keyFont = `${keySize}px ${FONT}`;
  const keyTitleFont = `600 ${keySize}px ${FONT}`;

  const titleLines = title.trim() ? wrapText(title.trim().slice(0, 140), inner, fits(titleFont)) : [];
  const titleLineH = Math.round(titleSize * 1.25);
  const attrib = creditText(map.getContainer().querySelector('.maplibregl-ctrl-attrib-inner')?.textContent ?? '');
  const date = kathmanduDate();
  const c = map.getCenter();
  const smallFits = fits(smallFont);
  const foot = [
    ...(source.trim() ? wrapText(`Data: ${source.trim()}`, inner, smallFits) : []),
    ...wrapText(`Map data: ${attrib}`, inner, smallFits),
    ...wrapText(footNote(date.label, c.lat, c.lng, map.getZoom()), inner, smallFits),
  ];
  const lineH = Math.round(small * 1.45);
  const keyLineH = Math.round(keySize * 1.6);
  const keyTitleLines = key ? wrapText(key.title.slice(0, 120), inner, fits(keyTitleFont)) : [];
  const keyFits = fits(keyFont);
  const cols = key ? keyColumns(key.items.map((it) => keyFits(it.label)), inner, keySize) : 1;
  const keyRows = key ? Math.ceil(key.items.length / cols) : 0;

  const head = titleLines.length ? titleLines.length * titleLineH + 2 * pad - (titleLineH - titleSize) : 0;
  const keyH = key ? (keyTitleLines.length + keyRows) * keyLineH + pad : 0;
  const footH = foot.length * lineH + 2 * pad;
  const H = head + shotH + keyH + footH;

  // Everything is laid out at the screen's resolution, then drawn scaled down if that is past the canvas limit.
  const s = capScale(W, H);
  const out = document.createElement('canvas');
  out.width = Math.floor(W * s);
  out.height = Math.floor(H * s);
  const g = out.getContext('2d') as CanvasRenderingContext2D;
  g.scale(s, s);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'top';

  g.fillStyle = INK;
  g.font = titleFont;
  titleLines.forEach((line, i) => g.fillText(line, pad, pad + i * titleLineH));
  g.drawImage(shot, 0, head);
  release(shot);

  // Scale bar, bottom left on the map, on a pale backing wide enough for what is written beside and under it.
  const bar = scaleBar(metresPerPixel(c.lat, map.getZoom()), 140);
  const tilted = map.getPitch() > 1;
  const tiltNote = 'Tilted view: the scale holds at the centre only';
  g.font = smallFont;
  measure.font = smallFont;
  const besideW = measure.measureText(bar.label).width;
  const backW = Math.max(bar.px * r + 8 * r + besideW, tilted ? measure.measureText(tiltNote).width : 0) + 12 * r;
  const bx = pad;
  const by = head + shotH - pad - Math.round((tilted ? 34 : 22) * r);
  g.fillStyle = 'rgba(251,250,247,0.88)';
  g.fillRect(bx - 6 * r, by - 6 * r, backW, (tilted ? 42 : 28) * r);
  g.strokeStyle = INK;
  g.lineWidth = 2 * r;
  g.beginPath();
  g.moveTo(bx, by);
  g.lineTo(bx, by + 8 * r);
  g.lineTo(bx + bar.px * r, by + 8 * r);
  g.lineTo(bx + bar.px * r, by);
  g.stroke();
  g.fillStyle = INK;
  g.fillText(bar.label, bx + bar.px * r + 8 * r, by - 1 * r);
  if (tilted) g.fillText(tiltNote, bx, by + 16 * r);

  // North, top right, turned with the map.
  const nx = W - pad - 14 * r;
  const ny = head + pad + 18 * r;
  g.save();
  g.translate(nx, ny);
  g.fillStyle = 'rgba(251,250,247,0.88)';
  g.beginPath();
  g.arc(0, 0, 17 * r, 0, Math.PI * 2);
  g.fill();
  g.rotate((-map.getBearing() * Math.PI) / 180);
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(0, -12 * r);
  g.lineTo(6 * r, 6 * r);
  g.lineTo(0, 2 * r);
  g.lineTo(-6 * r, 6 * r);
  g.closePath();
  g.fill();
  g.restore();
  g.fillStyle = INK;
  g.font = `600 ${small}px ${FONT}`;
  g.textAlign = 'center';
  g.fillText('N', nx, ny + 20 * r);
  g.textAlign = 'left';

  let y = head + shotH + pad;
  if (key) {
    g.fillStyle = INK;
    g.font = keyTitleFont;
    for (const line of keyTitleLines) { g.fillText(line, pad, y); y += keyLineH; }
    g.font = keyFont;
    const colW = inner / cols;
    key.items.forEach((it, i) => {
      const x = pad + (i % cols) * colW;
      const yy = y + Math.floor(i / cols) * keyLineH;
      g.fillStyle = it.colour;
      g.fillRect(x, yy, keySize, keySize);
      g.strokeStyle = 'rgba(15,20,25,0.25)';
      g.lineWidth = 1;
      g.strokeRect(x, yy, keySize, keySize);
      g.fillStyle = INK;
      g.fillText(it.label, x + keySize * 1.6, yy);
    });
  }

  g.fillStyle = MUTED;
  g.font = smallFont;
  let fy = H - footH + pad;
  for (const line of foot) { g.fillText(line, pad, fy); fy += lineH; }
  release(measureCanvas);

  return { canvas: out, name: imageFileName(title, date.iso) };
}

/** The "Save image" panel in the dock. */
export function SaveImagePanel({ map, imageKey, onClose }: { map: MlMap; imageKey: ImageKey | null; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [withKey, setWithKey] = useState(true);
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle');

  const save = async () => {
    setState('working');
    try {
      await document.fonts?.ready;
      const { canvas, name } = await compose(map, title, source, withKey ? imageKey : null);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      release(canvas);
      if (!blob) throw new Error('no image');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setState('idle');
    } catch {
      setState('failed');
    }
  };

  return (
    <div>
      <div className="nmap-dock-head">
        <strong>Save the map as an image</strong>
        <button type="button" className="nmap-link" onClick={onClose}>Close</button>
      </div>
      <p className="nmap-hint">The view as it is now, as a PNG, with a scale bar, north, the date and the credit for every source on the map drawn in. Keep the credits with the image. Pins drawn over the map (photos, your location, measuring points) are not in it.</p>
      <div className="nmap-area">
        <label className="nmap-saveimg-field">
          Title <span className="nmap-hint">(optional)</span>
          <input className="nmap-input" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="Schools by district, 2026" />
        </label>
        <label className="nmap-saveimg-field">
          Source of your figures <span className="nmap-hint">(optional)</span>
          <input className="nmap-input" value={source} maxLength={200} onChange={(e) => setSource(e.target.value)} placeholder="Ministry of Education, 2025" />
        </label>
        {imageKey && (
          <label className="nmap-area-check">
            <input type="checkbox" checked={withKey} onChange={(e) => setWithKey(e.target.checked)} />
            Include the key for your data
          </label>
        )}
        <div className="nmap-area-row">
          <button type="button" className="nmap-btn" data-active="true" disabled={state === 'working'} onClick={() => void save()}>
            {state === 'working' ? 'Saving…' : 'Download PNG'}
          </button>
        </div>
        <p className="nmap-hint" aria-live="polite">
          {state === 'failed' && 'The image could not be made. Try again, or make the window smaller.'}
        </p>
      </div>
    </div>
  );
}
