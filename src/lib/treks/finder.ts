/**
 * "Find a trek": the facts the finder filters on, the filters, and the
 * words it uses. `finderItems` runs on the server (it reads the trek
 * table); everything else is pure and also runs in the browser, so this
 * file imports types only.
 */
import type { TrekEntry } from './types';

export interface TrekFinderItem {
  slug: string;
  name: string;
  /** Length as mapped, km. */
  km: number;
  highM: number | null;
  provinces: string[];
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** OpenStreetMap ids of the lines that draw it in the map's trek layer; empty for a trek traced by OnNepal. */
  ids: number[];
  traced: boolean;
  /** Mapped as one unbroken line. */
  whole: boolean;
}

export function finderItems(treks: TrekEntry[]): TrekFinderItem[] {
  return treks.map((t) => ({
    slug: t.slug, name: t.name, km: t.lengthKm, highM: t.highM, provinces: t.provinces, bbox: t.bbox,
    ids: t.traced ? [] : t.memberIds?.length ? t.memberIds : t.osmId > 0 ? [t.osmId] : [],
    traced: !!t.traced, whole: t.completeness === 'one-line' && !t.partial,
  }));
}

export type LengthBand = 'any' | 'short' | 'medium' | 'long' | 'epic';
export type HeightBand = 'any' | 'low' | 'mid' | 'high' | 'extreme';
export type TrekSort = 'name' | 'length' | 'height';
export interface TrekFilter { length: LengthBand; height: HeightBand; province: string; sort: TrekSort }

export const LENGTH_BANDS: Array<{ key: LengthBand; label: string; test: (km: number) => boolean }> = [
  { key: 'any', label: 'Any length', test: () => true },
  { key: 'short', label: 'Under 25 km', test: (km) => km < 25 },
  { key: 'medium', label: '25 to 60 km', test: (km) => km >= 25 && km < 60 },
  { key: 'long', label: '60 to 120 km', test: (km) => km >= 60 && km < 120 },
  { key: 'epic', label: 'Over 120 km', test: (km) => km >= 120 },
];

/** By the highest point on the route: what matters for altitude. */
export const HEIGHT_BANDS: Array<{ key: HeightBand; label: string; test: (m: number) => boolean }> = [
  { key: 'any', label: 'Any highest point', test: () => true },
  { key: 'low', label: 'Below 3,000 m', test: (m) => m < 3000 },
  { key: 'mid', label: '3,000 to 4,000 m', test: (m) => m >= 3000 && m < 4000 },
  { key: 'high', label: '4,000 to 5,000 m', test: (m) => m >= 4000 && m < 5000 },
  { key: 'extreme', label: 'Above 5,000 m', test: (m) => m >= 5000 },
];

export const PROVINCES = ['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'];
export const SORTS: Array<{ key: TrekSort; label: string }> = [
  { key: 'name', label: 'Name' },
  { key: 'length', label: 'Longest first' },
  { key: 'height', label: 'Highest first' },
];

export const ANY_TREK: TrekFilter = { length: 'any', height: 'any', province: '', sort: 'name' };

export function parseTrekFilter(v: unknown): TrekFilter {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const pick = <T extends string>(val: unknown, allowed: readonly T[], fallback: T): T => (typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback);
  return {
    length: pick(o.length, LENGTH_BANDS.map((b) => b.key), 'any'),
    height: pick(o.height, HEIGHT_BANDS.map((b) => b.key), 'any'),
    province: pick(o.province, PROVINCES, ''),
    sort: pick(o.sort, SORTS.map((s) => s.key), 'name'),
  };
}

export function filterTreks(items: TrekFinderItem[], f: TrekFilter): TrekFinderItem[] {
  const length = LENGTH_BANDS.find((b) => b.key === f.length) ?? LENGTH_BANDS[0];
  const height = HEIGHT_BANDS.find((b) => b.key === f.height) ?? HEIGHT_BANDS[0];
  const found = items.filter((t) =>
    length.test(t.km)
    // A trek whose height could not be read is not claimed for any height band.
    && (f.height === 'any' || (t.highM != null && height.test(t.highM)))
    && (!f.province || t.provinces.includes(f.province)));
  const byName = (a: TrekFinderItem, b: TrekFinderItem) => a.name.localeCompare(b.name);
  if (f.sort === 'length') return found.sort((a, b) => b.km - a.km || byName(a, b));
  if (f.sort === 'height') return found.sort((a, b) => (b.highM ?? -1) - (a.highM ?? -1) || byName(a, b));
  return found.sort(byName);
}

/** A trek in one line for the list: how long, how high, where, and how it is mapped. */
export function trekLine(t: TrekFinderItem): string {
  const parts = [`${t.km < 10 ? t.km.toFixed(1) : Math.round(t.km)} km`];
  if (t.highM != null) parts.push(`up to ${Math.round(t.highM).toLocaleString('en-US')} m`);
  if (t.provinces.length) parts.push(t.provinces.join(' and '));
  if (t.traced) parts.push('traced by OnNepal');
  else if (!t.whole) parts.push('mapped in parts');
  return parts.join(', ');
}

export function finderSummary(n: number, f: TrekFilter): string {
  if (n === 0) return 'No trek matches. Loosen one of the filters.';
  return `${n} trek${n === 1 ? '' : 's'}${f.province ? ` in ${f.province}` : ''}`;
}
