/**
 * The places a member photo can be tagged to: a trek, a town in Nepal or a
 * city abroad, written "trek:<slug>" or "city:<slug>". Server-side (it
 * reads the trek table); the form gets the choices as props.
 */
import { TREKS, trekBySlug } from './treks';
import { DIASPORA_CITIES, NEPAL_CITIES } from './nepal-cities';

export interface PhotoPlace { kind: 'trek' | 'city'; slug: string; name: string }

const CITY = new Map([...NEPAL_CITIES, ...DIASPORA_CITIES].map((c) => [c.slug, c.name]));

/** null when not given; 'invalid' when it names no place we have. */
export function parsePlace(v: unknown): PhotoPlace | null | 'invalid' {
  if (v == null || v === '') return null;
  if (typeof v !== 'string') return 'invalid';
  const m = /^(trek|city):([a-z0-9-]{1,80})$/.exec(v);
  if (!m) return 'invalid';
  if (m[1] === 'trek') {
    const t = trekBySlug(m[2]);
    return t ? { kind: 'trek', slug: t.slug, name: t.name } : 'invalid';
  }
  const name = CITY.get(m[2]);
  return name ? { kind: 'city', slug: m[2], name } : 'invalid';
}

export function placeLabel(place: string | null): string | null {
  const p = parsePlace(place);
  return p && p !== 'invalid' ? p.name : null;
}

/** Where a place's own page is. */
export function placeHref(place: string | null): string | null {
  const p = parsePlace(place);
  if (!p || p === 'invalid') return null;
  return p.kind === 'trek' ? `/treks/${p.slug}` : `/city/${p.slug}`;
}

export function placeGroups(): Array<{ label: string; options: Array<{ value: string; label: string }> }> {
  const byName = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label);
  return [
    { label: 'Treks', options: TREKS.map((t) => ({ value: `trek:${t.slug}`, label: t.name })).sort(byName) },
    { label: 'Towns in Nepal', options: NEPAL_CITIES.map((c) => ({ value: `city:${c.slug}`, label: c.name })).sort(byName) },
    { label: 'Cities abroad', options: DIASPORA_CITIES.map((c) => ({ value: `city:${c.slug}`, label: c.name })).sort(byName) },
  ];
}
