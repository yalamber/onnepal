'use client';

import { useEffect, useState } from 'react';
import { citation, type DownloadLayer } from '@/lib/map-downloads';

/** A layer's citation, with today's date filled in where the reader is, and a button to copy it. */
export function CiteBox({ layer, built }: { layer: DownloadLayer; built: string }) {
  const [today, setToday] = useState(built);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const d = new Date();
    setToday(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }, []);
  const text = citation(layer, built, today);
  return (
    <div className="ml-cite">
      <p>{text}</p>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}
      >
        {copied ? 'Copied' : 'Copy the citation'}
      </button>
    </div>
  );
}
