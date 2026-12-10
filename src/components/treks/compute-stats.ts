import { densify, profileStats, sampleElevations } from '@/lib/map/elevation';
import { fetchDemRaster } from '@/lib/map/dem-raster';
import type { LngLat } from '@/lib/map/geo';
import { sampleProfile } from '@/lib/treks/facts';
import type { SharedTrekStats } from '@/lib/treks/shared';

/**
 * Heights and a profile for a line, read from the terrain tiles in the
 * browser (the same way the map's route tool does). Null when the terrain
 * could not be read.
 */
export async function computeTrekStats(points: LngLat[]): Promise<SharedTrekStats | null> {
  const samples = densify(points, 50, 20_000);
  const elev = await sampleElevations(samples.map((s) => s.pt), fetchDemRaster, 12);
  const ok = samples.map((s, i) => ({ d: s.dist, e: elev[i] })).filter((p) => !Number.isNaN(p.e));
  if (ok.length < 2) return null;
  const stats = profileStats(ok.map((p) => p.e), 7);
  return {
    highM: Math.round(stats.max),
    lowM: Math.round(stats.min),
    climbM: stats.ascent,
    descentM: stats.descent,
    profile: sampleProfile(ok.map((p) => p.d), ok.map((p) => p.e), 120),
  };
}
