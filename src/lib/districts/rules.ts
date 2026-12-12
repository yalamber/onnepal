/**
 * Districts: the shape of the facts and the few rules about them. Free of
 * the data itself, so the build script and the browser can use it.
 */
export const LOCAL_LEVEL_TYPES = ['Metropolitan City', 'Sub-Metropolitan City', 'Municipality', 'Rural Municipality'] as const;
export type LocalLevelType = (typeof LOCAL_LEVEL_TYPES)[number];

export interface DistrictFacts {
  slug: string;
  name: string;
  province: string;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  localLevels: Array<{ name: string; type: string }>;
  /**
   * Places OpenStreetMap has inside the district, as tagged: not a count of what exists. Tags are
   * not checked (many health posts are tagged as hospitals) and some places are mapped twice, so
   * hospitals and clinics are shown as one figure, "health facilities".
   */
  mapped: { hospitals: number; clinics: number; pharmacies: number; banks: number; atms: number; fuel: number; police: number };
}

/** The page address for a district: "Nawalparasi East" → "nawalparasi-east". Kept stable: links depend on it. */
export function districtSlug(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * How else a district's name is commonly written. The pages use the
 * spelling of the boundary files; these are shown beside it ("also written
 * Chitwan") so the page can be found, and their addresses lead to it.
 */
export const ALSO_WRITTEN: Record<string, string[]> = {
  chitawan: ['Chitwan'],
  kabhrepalanchok: ['Kavrepalanchok', 'Kavre'],
  kapilbastu: ['Kapilvastu'],
  tanahu: ['Tanahun'],
  sindhupalchok: ['Sindhupalchowk'],
  makawanpur: ['Makwanpur'],
  terhathum: ['Tehrathum'],
  dhanusha: ['Dhanusa'],
  'nawalparasi-east': ['Nawalpur'],
  'nawalparasi-west': ['Parasi'],
  'rukum-east': ['Eastern Rukum'],
  'rukum-west': ['Western Rukum'],
  udayapur: ['Udaypur'],
};

/** An address someone might type or follow, as the address of the page: lowercased, and by any other spelling. Null if it is not a district. */
export function canonicalDistrictSlug(asked: string, known: readonly string[]): string | null {
  const slug = districtSlug(asked);
  if (known.includes(slug)) return slug;
  for (const [canonical, others] of Object.entries(ALSO_WRITTEN)) {
    if (others.some((o) => districtSlug(o) === slug)) return canonical;
  }
  return null;
}

/** "1 metropolitan city, 1 municipality and 3 rural municipalities" */
export function localLevelSummary(levels: Array<{ type: string }>): string {
  const parts: string[] = [];
  for (const type of LOCAL_LEVEL_TYPES) {
    const n = levels.filter((l) => l.type === type).length;
    if (n === 0) continue;
    const word = type.toLowerCase();
    parts.push(`${n} ${n === 1 ? word : word.replace(/city$/, 'cities').replace(/municipality$/, 'municipalities')}`);
  }
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** A view of the full map that frames the district, with some layers on. */
export function districtMapHref(d: Pick<DistrictFacts, 'bbox'>, overlays: string[]): string {
  const [w, s, e, n] = d.bbox;
  const span = Math.max(e - w, (n - s) * 1.3);
  // About the zoom at which the district fills a desktop map.
  const zoom = Math.max(7, Math.min(12, Math.log2(360 / span) + 0.4));
  return `/map#map=${zoom.toFixed(1)}/${((s + n) / 2).toFixed(4)}/${((w + e) / 2).toFixed(4)}/0/0&o=${overlays.join(',')}`;
}
