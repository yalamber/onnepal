import { describe, test, expect } from 'vitest';
import { quakesNear, type Quake } from '@/lib/open-data';
import { cityCoords, countryCurrency, diasporaCityBySlug } from '@/lib/nepal-cities';

const q = (id: string, lat: number, lon: number, mag = 5): Quake => ({
  mag, place: id, timeMs: 0, depthKm: 10, url: 'https://u', id, lat, lon,
});

describe('quakesNear', () => {
  test('filters by haversine distance from the city', () => {
    const quakes = [
      q('ktm-close', 27.8, 85.4),    // ~15 km from Kathmandu
      q('far-west', 29.5, 80.5),     // ~500 km away
    ];
    const near = quakesNear(quakes, 27.7172, 85.324, 150);
    expect(near.map((x) => x.id)).toEqual(['ktm-close']);
  });
});

describe('city metadata', () => {
  test('major Nepal and diaspora cities carry coordinates', () => {
    expect(cityCoords('kathmandu')).toMatchObject({ lat: expect.closeTo(27.72, 1), lon: expect.closeTo(85.32, 1) });
    expect(cityCoords('doha')).not.toBeNull();
    expect(cityCoords('sydney')).not.toBeNull();
  });

  test('diaspora countries map to their NRB currency', () => {
    expect(countryCurrency('Qatar')).toBe('QAR');
    expect(countryCurrency('Australia')).toBe('AUD');
    expect(countryCurrency('Hong Kong')).toBe('HKD');
    expect(countryCurrency('Nowhere')).toBeNull();
  });

  test('diaspora cities carry an IANA timezone', () => {
    expect(diasporaCityBySlug('sydney')?.tz).toBe('Australia/Sydney');
    expect(diasporaCityBySlug('dallas')?.tz).toBe('America/Chicago');
  });
});
