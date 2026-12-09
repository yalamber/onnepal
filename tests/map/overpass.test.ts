import { describe, test, expect } from 'vitest';
import { overpassRoutesToGeoJSON, overpassPointsToGeoJSON, parseEle, latinLabel } from '@/lib/map/overpass';

describe('overpassRoutesToGeoJSON', () => {
  const json = {
    elements: [
      {
        type: 'relation', id: 1,
        tags: { name: 'Annapurna Circuit', 'name:ne': 'अन्नपूर्ण सर्किट', route: 'hiking' },
        members: [
          { type: 'way', ref: 10, geometry: [{ lat: 28.0, lon: 84.0 }, { lat: 28.0, lon: 84.01 }] },
          { type: 'way', ref: 11, geometry: [{ lat: 28.0, lon: 84.01 }, { lat: 28.01, lon: 84.01 }] },
          { type: 'node', ref: 12, lat: 28, lon: 84 },
          { type: 'way', ref: 13 }, // no geometry
        ],
      },
      { type: 'relation', id: 2, tags: { route: 'hiking' }, members: [{ type: 'way', ref: 20, geometry: [{ lat: 27, lon: 85 }, { lat: 27.1, lon: 85 }] }] },
      { type: 'relation', id: 3, tags: { name: 'Empty' }, members: [] },
    ],
  };

  test('one MultiLineString per relation, with names and length', () => {
    const fc = overpassRoutesToGeoJSON(json);
    expect(fc.features).toHaveLength(2);
    const f = fc.features[0];
    expect(f.geometry).toEqual({
      type: 'MultiLineString',
      coordinates: [[[84.0, 28.0], [84.01, 28.0]], [[84.01, 28.0], [84.01, 28.01]]],
    });
    expect(f.properties).toMatchObject({ name: 'Annapurna Circuit', name_ne: 'अन्नपूर्ण सर्किट', osm_id: 1 });
    // ≈ 0.98 km east + 1.11 km north
    expect(f.properties!.length_km).toBeCloseTo(2.1, 1);
  });

  test('unnamed relations are kept with a null name; empty ones are dropped', () => {
    const fc = overpassRoutesToGeoJSON(json);
    expect(fc.features[1].properties).toMatchObject({ name: null, name_ne: null });
  });

  test('junk input gives an empty collection', () => {
    expect(overpassRoutesToGeoJSON(null).features).toEqual([]);
    expect(overpassRoutesToGeoJSON({ elements: 'x' }).features).toEqual([]);
  });
});

describe('overpassPointsToGeoJSON', () => {
  test('peaks: name, Nepali name, numeric elevation', () => {
    const fc = overpassPointsToGeoJSON({
      elements: [
        { type: 'node', id: 1, lat: 27.988, lon: 86.925, tags: { name: 'Sagarmatha', 'name:en': 'Mount Everest', 'name:ne': 'सगरमाथा', ele: '8848.86 m' } },
        { type: 'node', id: 2, lat: 28, lon: 84, tags: { name: 'Hill', ele: 'abc' } },
        { type: 'node', id: 3, tags: { name: 'No coords', ele: '100' } },
      ],
    }, 'peak');
    expect(fc.features).toHaveLength(2);
    expect(fc.features[0]).toEqual({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [86.925, 27.988] },
      properties: { name: 'Mount Everest', name_ne: 'सगरमाथा', label: 'Mount Everest', ele: 8848.86 },
    });
    expect(fc.features[1].properties).toMatchObject({ name: 'Hill', ele: null });
  });

  test('health: type from amenity, falling back to healthcare', () => {
    const fc = overpassPointsToGeoJSON({
      elements: [
        { type: 'node', id: 1, lat: 27.7, lon: 85.3, tags: { name: 'Bir Hospital', amenity: 'hospital' } },
        { type: 'node', id: 2, lat: 27.8, lon: 85.4, tags: { healthcare: 'clinic' } },
      ],
    }, 'health');
    expect(fc.features.map((f) => f.properties)).toEqual([
      { name: 'Bir Hospital', name_ne: null, label: 'Bir Hospital', type: 'hospital' },
      { name: null, name_ne: null, label: null, type: 'clinic' },
    ]);
  });
});

describe('parseEle', () => {
  test('reads OSM ele values', () => {
    expect(parseEle('8848.86 m')).toBe(8848.86);
    expect(parseEle('5,364')).toBe(5364);
    expect(parseEle('4130')).toBe(4130);
    expect(parseEle('abc')).toBeNull();
    expect(parseEle(undefined)).toBeNull();
    expect(parseEle('99999')).toBeNull(); // higher than anything on Earth
  });
});

describe('latinLabel (what the map may draw as a label)', () => {
  test('Latin names pass through, diacritics included', () => {
    expect(latinLabel('Bir Hospital')).toBe('Bir Hospital');
    expect(latinLabel('Dārchulā')).toBe('Dārchulā');
    expect(latinLabel('Annapurna II (7,937 m)')).toBe('Annapurna II (7,937 m)');
  });
  test('Devanagari, Tibetan and Chinese names give no label: MapLibre cannot shape them', () => {
    expect(latinLabel('वीर अस्पताल')).toBeNull();
    expect(latinLabel('ཇོ་མོ་གླང་མ')).toBeNull();
    expect(latinLabel('珠穆朗玛峰')).toBeNull();
    expect(latinLabel(null)).toBeNull();
  });
  test('mixed names keep their Latin part', () => {
    expect(latinLabel('Bir Hospital वीर अस्पताल')).toBe('Bir Hospital');
    expect(latinLabel('सगरमाथा (Everest)')).toBe('Everest');
    expect(latinLabel('वीर - 2')).toBeNull(); // nothing readable left
  });
  test('a Devanagari-only OSM name stays out of labels but keeps its popup name', () => {
    const fc = overpassPointsToGeoJSON({ elements: [{ type: 'node', id: 1, lat: 27.7, lon: 85.3, tags: { name: 'वीर अस्पताल', amenity: 'hospital' } }] }, 'health');
    expect(fc.features[0].properties).toEqual({ name: 'वीर अस्पताल', name_ne: 'वीर अस्पताल', label: null, type: 'hospital' });
  });
});
