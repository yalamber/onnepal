import { describe, expect, test } from 'vitest';
import { EMERGENCY, HOSPITALS, hospitalLabel, hospitalMapHref, hospitalsIn } from '@/lib/hospitals';
import { DISTRICTS } from '@/lib/districts';
import { decodeState } from '@/lib/map/hash';

describe('the hospitals directory, as built', () => {
  test('several hundred hospitals, each with a name, a place in Nepal and a real district', () => {
    expect(HOSPITALS.length).toBeGreaterThan(600);
    expect(HOSPITALS.length).toBeLessThan(1200);
    const districts = new Set(DISTRICTS.map((d) => d.name));
    for (const h of HOSPITALS) {
      expect(h.name.trim().length, JSON.stringify(h)).toBeGreaterThan(0);
      expect(districts.has(h.district), h.name).toBe(true);
      expect(h.lat).toBeGreaterThan(26.3);
      expect(h.lat).toBeLessThan(30.5);
      expect(h.lon).toBeGreaterThan(80);
      expect(h.lon).toBeLessThan(88.3);
      if (h.nameNe != null) expect(h.nameNe).not.toBe(h.name);
    }
  });
  test('none is a health post or a clinic by its own name', () => {
    const smaller = HOSPITALS.filter((h) => /health\s*-?\s*post|clinic|medical\s+hall|स्वास्थ्य\s*चौकी/i.test(`${h.name} ${h.nameNe ?? ''}`));
    expect(smaller.map((h) => h.name)).toEqual([]);
  });
  test('the ones everyone knows are there, in their districts', () => {
    const named = (re: RegExp, district: string) => hospitalsIn(district).some((h) => re.test(h.name));
    expect(named(/Bir Hospital/i, 'Kathmandu')).toBe(true);
    expect(named(/Patan/i, 'Lalitpur')).toBe(true);
    expect(named(/Koirala Institute of Health/i, 'Sunsari')).toBe(true);
    expect(hospitalsIn('Atlantis')).toEqual([]);
    const kaski = hospitalsIn('Kaski').map((h) => h.name);
    expect(kaski).toEqual([...kaski].sort((a, b) => a.localeCompare(b)));
  });
});

describe('how a hospital is shown', () => {
  test('a name that is only the word is said to be unnamed', () => {
    expect(hospitalLabel({ name: 'HOSPITAL' })).toBe('A hospital (no name mapped)');
    expect(hospitalLabel({ name: ' hospital ' })).toBe('A hospital (no name mapped)');
    expect(hospitalLabel({ name: 'District Hospital' })).toBe('District Hospital');
    expect(hospitalLabel({ name: 'Bir Hospital' })).toBe('Bir Hospital');
  });
  test('its link opens the map on it with the health layer on', () => {
    const href = hospitalMapHref({ lat: 27.704912, lon: 85.313678 });
    const state = decodeState(href.slice(href.indexOf('#')));
    expect(state).toMatchObject({ overlays: ['health'] });
    expect(state.lat).toBeCloseTo(27.70491, 4);
    expect(state.lon).toBeCloseTo(85.31368, 4);
    expect(state.zoom).toBeGreaterThan(14);
  });
  test('the emergency numbers', () => {
    expect(EMERGENCY).toEqual([['Ambulance', '102'], ['Police', '100'], ['Fire', '101']]);
  });
});
