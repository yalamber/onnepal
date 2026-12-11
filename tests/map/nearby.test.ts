import { describe, expect, test } from 'vitest';
import { cellOf, cellsAround, packNearby, unpackNearby, NEARBY_CELL, NEARBY_REACH_KM } from '@/lib/map/nearby';
import { nearestEssentials } from '@/lib/map/place-card';

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

describe('the nearby index', () => {
  test('a spot is in one half-degree square, and asks for the nine around it', () => {
    expect(cellOf(27.7172, 85.324)).toBe('170_55');
    expect(cellOf(27.999, 85.499)).toBe('170_55');
    expect(cellOf(28.0, 85.5)).toBe('171_56');
    expect(cellsAround(27.7172, 85.324).sort()).toEqual(['169_54', '169_55', '169_56', '170_54', '170_55', '170_56', '171_54', '171_55', '171_56']);
  });

  test('the nine squares reach further than the distance the card trusts, anywhere in Nepal', () => {
    // Worst case: a spot in a corner of its square, at Nepal's northern edge, looking due east or west.
    for (const lat of [26.4, 28, 30.45]) {
      for (const [dLat, dLng] of [[0, NEARBY_CELL], [NEARBY_CELL, 0]]) {
        expect(km({ lat, lng: 84 }, { lat: lat + dLat, lng: 84 + dLng })).toBeGreaterThan(NEARBY_REACH_KM);
      }
    }
  });

  test('places are sorted into squares and come back as they went in', () => {
    const cells = packNearby([
      { kind: 'hospital', name: 'Bir Hospital', lat: 27.704912, lng: 85.313678 },
      { kind: 'atm', name: null, lat: 27.71, lng: 85.32 },
      { kind: 'fuel', name: 'Sajha Petrol Pump', lat: 28.2, lng: 83.98 },
      { kind: 'clinic', name: 'Not looked for', lat: 27.7, lng: 85.3 },
      { kind: 'bus', name: 'Nor this', lat: 27.7, lng: 85.3 },
    ]);
    expect([...cells.keys()].sort()).toEqual(['167_56', '170_55']);
    expect(unpackNearby(JSON.parse(JSON.stringify(cells.get('170_55'))))).toEqual([
      { kind: 'hospital', name: 'Bir Hospital', lat: 27.70491, lng: 85.31368 },
      { kind: 'atm', name: null, lat: 27.71, lng: 85.32 },
    ]);
  });

  test('a file that is not an index gives nothing, not an error', () => {
    expect(unpackNearby(null)).toEqual([]);
    expect(unpackNearby('<html>')).toEqual([]);
    expect(unpackNearby({ f: [[9, 85, 27, 'no such kind'], ['x'], [0, 'a', 'b', 'c'], [0, 85.3, 27.7, 0]] })).toEqual([{ kind: 'hospital', name: null, lat: 27.7, lng: 85.3 }]);
  });

  test('nothing further than the index can vouch for is called nearest', () => {
    const here = { lat: 28.0, lng: 84.0 };
    expect(nearestEssentials(here, [{ kind: 'hospital', name: 'Beyond', lat: 28.0, lng: 84.5 }])).toEqual([]); // 49 km
    expect(nearestEssentials(here, [{ kind: 'hospital', name: 'Within', lat: 28.0, lng: 84.4 }])).toEqual([['Hospital', 'Within, 39 km E']]);
  });
});
