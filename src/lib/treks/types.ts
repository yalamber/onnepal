import type { Completeness } from './join';

/** One trek in the committed index (`index.json`), written by scripts/map/build-treks.ts. */
export interface TrekEntry {
  slug: string;
  /** OpenStreetMap relation id (negative for a trek traced by OnNepal). */
  osmId: number;
  name: string;
  nameNe?: string;
  /** For a trek stored as a route of routes: the OpenStreetMap ids of its legs (the lines on the map carry these). */
  memberIds?: number[];
  /** Length of all mapped sections together. */
  lengthKm: number;
  sections: number;
  longestKm: number;
  completeness: Completeness;
  /**
   * Set when OpenStreetMap has no route relation for this trek and the line
   * was traced by OnNepal along paths mapped in OpenStreetMap: the places it
   * was routed through, the date, and whether some legs follow a motor road.
   * `osmId` is then a negative number of our own.
   */
  traced?: { via: string[]; on: string; roads: boolean; summary?: string };
  /** Curated: an unbroken line that is plainly only part of the trek. */
  partial?: boolean;
  /** Heights are null when the terrain tiles could not be read at build time. */
  highM: number | null;
  lowM: number | null;
  climbM: number | null;
  descentM: number | null;
  districts: string[];
  provinces: string[];
  protectedAreas: string[];
  /** Municipality and district at each end of the longest section. */
  start: string | null;
  end: string | null;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** Midpoint of the longest section, [lon, lat]. */
  mid: [number, number];
  /** Along the longest section: [km from its start, metres above sea level]. */
  profile: Array<[number, number]>;
}

export interface TrekIndex {
  /** YYYY-MM-DD the data was built. */
  built: string;
  treks: TrekEntry[];
}

/** A trek's geometry file, `public/map-assets/treks/<slug>.json`. */
export interface TrekGeometry {
  /** Encoded polylines (precision 5), longest section first. */
  sections: string[];
}
