'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSavedRoutes } from '@/components/map/use-saved-routes';
import { decodePolyline } from '@/lib/map/hash';
import type { TrekGeometry } from '@/lib/treks/types';

type State = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; note: string } | { kind: 'error'; message: string };

/**
 * Adds the trek to the signed-in member's saved routes. Nothing is asked of
 * the server until the button is pressed; signed-out visitors are sent to
 * sign in and come back to this page.
 */
export function SaveTrek({ slug, name, sections }: { slug: string; name: string; sections: number }) {
  const saved = useSavedRoutes(false);
  const [state, setState] = useState<State>({ kind: 'idle' });

  const save = async () => {
    if (state.kind === 'saving') return;
    setState({ kind: 'saving' });
    try {
      const res = await fetch(`/map-assets/treks/${slug}.json`);
      if (!res.ok) throw new Error('geometry');
      const geometry = (await res.json()) as TrekGeometry;
      const longest = decodePolyline(geometry.sections[0] ?? '');
      const r = await saved.save(name, longest);
      if (r.ok) {
        const notes = [sections > 1 ? 'the longest section' : '', r.value.simplified ? 'simplified to fit' : ''].filter(Boolean);
        setState({ kind: 'saved', note: notes.length ? ` (${notes.join(', ')})` : '' });
      } else if (r.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(`/treks/${slug}`)}`);
      } else {
        setState({ kind: 'error', message: r.error });
      }
    } catch {
      setState({ kind: 'error', message: 'Couldn’t save it just now. Try again.' });
    }
  };

  if (state.kind === 'saved') {
    return <span className="trek-saved" role="status">Saved to your routes{state.note}. <Link href="/saved">See your saved routes</Link></span>;
  }
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => void save()} disabled={state.kind === 'saving'}>
        {state.kind === 'saving' ? 'Saving…' : 'Save to my routes'}
      </button>
      {state.kind === 'error' && <span className="trek-saved" role="alert">{state.message}</span>}
    </>
  );
}
