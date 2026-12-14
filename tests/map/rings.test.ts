import { describe, expect, it } from 'vitest';
import { circleRing, countText, nearestText, ringCounts, ringsCsvRows, usableRadii, DEFAULT_RINGS, RING_SETS } from '@/lib/map/rings';
import { haversineMeters } from '@/lib/map/geo';
import { NEARBY_REACH_KM } from '@/lib/map/nearby';

const ktm = { lat: 27.7172, lng: 85.324 };

describe('rings', () => {
  it('offers only distances the nearby index can vouch for', () => {
    for (const set of RING_SETS) expect(Math.max(...set)).toBeLessThanOrEqual(NEARBY_REACH_KM);
    expect(usableRadii([20, 5, 5, 0, -1, 60, 10])).toEqual([5, 10, 20]);
    expect(DEFAULT_RINGS).toEqual([5, 10, 20]);
  });

  it('draws a closed circle whose every point is the radius away', () => {
    const ring = circleRing([ktm.lng, ktm.lat], 10);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    for (const p of ring) expect(haversineMeters([ktm.lng, ktm.lat], p) / 1000).toBeCloseTo(10, 1);
    // The first point is due north.
    expect(ring[0][0]).toBeCloseTo(ktm.lng, 5);
    expect(ring[0][1]).toBeGreaterThan(ktm.lat);
  });

  it('counts each ring including the smaller ones, and finds the nearest', () => {
    const north = (km: number) => ({ lat: ktm.lat + km / 111.2, lng: ktm.lng });
    const features = [
      { kind: 'hospital', name: 'Near', ...north(3) },
      { kind: 'hospital', name: null, ...north(8) },
      { kind: 'hospital', name: 'Far', ...north(30) },
      { kind: 'pharmacy', name: 'P', ...north(15) },
      { kind: 'clinic', name: 'Not counted', ...north(1) },
    ];
    const counts = ringCounts(ktm, [5, 10, 20], features);
    const h = counts.find((c) => c.kind === 'hospital')!;
    expect(h.within).toEqual([1, 2, 2]);
    expect(h.nearest?.name).toBe('Near');
    expect(h.nearest?.way).toBe('N');
    expect(nearestText(h.nearest)).toMatch(/^Near, 3\.0 km N$/);
    expect(counts.find((c) => c.kind === 'pharmacy')!.within).toEqual([0, 0, 1]);
    const police = counts.find((c) => c.kind === 'police')!;
    expect(police.within).toEqual([0, 0, 0]);
    expect(nearestText(police.nearest)).toBe('none within 45 km');
    // The nearest can lie beyond the widest ring.
    const far = ringCounts(ktm, [1, 2, 5], [{ kind: 'police', name: 'X', ...north(6) }]).find((c) => c.kind === 'police')!;
    expect(far.within).toEqual([0, 0, 0]);
    expect(far.nearest?.name).toBe('X');
  });

  it('never shows a bare 0', () => {
    expect(countText(0)).toBe('none mapped');
    expect(countText(1234)).toBe('1,234');
  });

  it('writes a CSV that says what it is before the table', () => {
    const counts = ringCounts(ktm, [5, 10], [{ kind: 'bank', name: 'B', lat: ktm.lat, lng: ktm.lng }]);
    const rows = ringsCsvRows(ktm, [5, 10], counts, '2026-12-14', 'Kathmandu Metropolitan City, Kathmandu');
    expect(rows[0][1]).toContain('27.71720, 85.32400 (Kathmandu Metropolitan City, Kathmandu)');
    expect(String(rows[2][1])).toContain('ODbL');
    expect(rows[3]).toEqual([]);
    expect(rows[4]).toEqual(['kind', 'within_5_km', 'within_10_km', 'nearest_name (within 45 km)', 'nearest_km']);
    expect(rows.find((r) => r[0] === 'Banks')).toEqual(['Banks', 1, 1, 'B', 0]);
  });
});
