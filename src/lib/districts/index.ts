/**
 * The 77 districts, for /districts and /district/<slug>. The facts in
 * index.json are written by scripts/map/build-districts.ts; what else a
 * page shows is joined here from what the site already has: people (the
 * UNFPA projection), treks and town pages. Server only: it pulls in the
 * trek and town tables.
 */
import data from './index.json';
import { TREKS } from '@/lib/treks';
import type { TrekEntry } from '@/lib/treks/types';
import { NEPAL_CITIES } from '@/lib/nepal-cities';
import { cityFacts } from '@/lib/city-facts';
import { PROVINCES } from '@/lib/treks/finder';
import type { DistrictFacts } from './rules';

export * from './rules';

export const DISTRICTS = (data as unknown as { built: string; districts: DistrictFacts[] }).districts;
export const DISTRICTS_BUILT = (data as unknown as { built: string }).built;

const BY_SLUG = new Map(DISTRICTS.map((d) => [d.slug, d]));
export const districtBySlug = (slug: string): DistrictFacts | undefined => BY_SLUG.get(slug);

/** Provinces east to west as the constitution numbers them, each with its districts A to Z. */
export function districtsByProvince(): Array<{ province: string; districts: DistrictFacts[] }> {
  return PROVINCES.map((province) => ({ province, districts: DISTRICTS.filter((d) => d.province === province) })).filter((g) => g.districts.length > 0);
}

/** The treks whose mapped line passes through the district, longest first. */
export function districtTreks(name: string): TrekEntry[] {
  return TREKS.filter((t) => t.districts.includes(name)).sort((a, b) => b.lengthKm - a.lengthKm || a.name.localeCompare(b.name));
}

/** The towns in the district that have a page here. */
export function districtTowns(name: string): Array<{ slug: string; name: string }> {
  return NEPAL_CITIES.filter((c) => cityFacts(c.slug)?.district === name).map((c) => ({ slug: c.slug, name: c.name }));
}

export interface Province {
  slug: string;
  name: string;
  /** Its seat of government, as designated. */
  capital: string;
  districts: DistrictFacts[];
  /** [west, south, east, north]: its districts' extents together. */
  bbox: [number, number, number, number];
}

/** Each province's capital. Lumbini's is Deukhuri in Dang and Sudurpashchim's is Godawari in Kailali, as designated; Butwal and Dhangadhi served before. */
const CAPITALS: Record<string, string> = {
  Koshi: 'Biratnagar', Madhesh: 'Janakpur', Bagmati: 'Hetauda', Gandaki: 'Pokhara', Lumbini: 'Deukhuri', Karnali: 'Birendranagar', Sudurpashchim: 'Godawari',
};

export const PROVINCE_LIST: Province[] = districtsByProvince().map(({ province, districts }) => ({
  slug: province.toLowerCase(),
  name: province,
  capital: CAPITALS[province] ?? '',
  districts,
  bbox: [
    Math.min(...districts.map((d) => d.bbox[0])), Math.min(...districts.map((d) => d.bbox[1])),
    Math.max(...districts.map((d) => d.bbox[2])), Math.max(...districts.map((d) => d.bbox[3])),
  ],
}));

/** By address, in any capitals ("Koshi", "koshi"); null if it is not a province. */
export function provinceBySlug(slug: string): Province | null {
  const asked = slug.trim().toLowerCase();
  return PROVINCE_LIST.find((p) => p.slug === asked) ?? null;
}

/** The treks whose mapped line passes through the province, longest first. */
export function provinceTreks(name: string): TrekEntry[] {
  return TREKS.filter((t) => t.provinces.includes(name)).sort((a, b) => b.lengthKm - a.lengthKm || a.name.localeCompare(b.name));
}
