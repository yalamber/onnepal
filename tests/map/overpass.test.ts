import { describe, test, expect } from 'vitest';
import { overpassRoutesToGeoJSON, overpassPointsToGeoJSON, overpassEssentialsToGeoJSON, healthType, parseEle, latinLabel } from '@/lib/map/overpass';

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

  test('health: a hospital is one that is tagged as a hospital and named as one', () => {
    const t = (tags: Record<string, string>) => healthType(tags);
    expect(t({ amenity: 'hospital', name: 'Bir Hospital' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'वीर अस्पताल' })).toBe('hospital');
    expect(t({ healthcare: 'hospital', name: 'Manipal Teaching Hospital' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'National Trauma Center' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'Nepalgunj Medical College' })).toBe('hospital');
    // Romanised Nepali, and the big institutions that are hospitals without the word.
    expect(t({ amenity: 'hospital', name: 'Nepal Aankha Aspatal' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'chisapani aaspatal' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'BP Koirala Institute of Health Science' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'Karnali Academy of Health Sciences' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'Shahid Gangalal National Heart Centre' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'Tilganga Institute of Opthalmology' })).toBe('hospital');
    expect(t({ amenity: 'hospital', name: 'Manipal College of Medical Sciences' })).toBe('hospital');
    // An institute of something else is not one.
    expect(t({ amenity: 'hospital', name: 'school of science' })).toBe('clinic');
    expect(t({ amenity: 'hospital', name: 'Samir Optical Centre' })).toBe('clinic');
    // Tagged as hospitals in OpenStreetMap, but by their own names they are not.
    expect(t({ amenity: 'hospital', name: 'Sahare Health Post' })).toBe('clinic');
    expect(t({ amenity: 'hospital', name: 'Ward 1 Deutichour Sub-Health post' })).toBe('clinic');
    expect(t({ amenity: 'hospital', name: 'JanaSewa Medical Hall' })).toBe('clinic');
    expect(t({ amenity: 'hospital', name: 'Hospital Road Clinic' })).toBe('clinic');
    expect(t({ amenity: 'hospital', name: 'साहारे स्वास्थ्य चौकी' })).toBe('clinic');
    expect(t({ amenity: 'hospital', name: 'Haridwar Urban Health Center' })).toBe('clinic');
    expect(t({ amenity: 'hospital' })).toBe('clinic'); // no name: nothing says it is a hospital
    // And a clinic that calls itself a hospital stays what it is tagged.
    expect(t({ amenity: 'clinic', name: 'City Hospital' })).toBe('clinic');
  });
  test('health: a place mapped twice under one name is kept once', () => {
    const fc = overpassPointsToGeoJSON({
      elements: [
        { type: 'node', id: 1, lat: 28.9951, lon: 82.8192, tags: { name: 'Dolpa District Hospital', amenity: 'hospital' } },
        { type: 'way', id: 2, center: { lat: 28.9953, lon: 82.8195 }, tags: { name: 'Dolpa  District hospital', amenity: 'hospital' } },
        { type: 'node', id: 3, lat: 27.7, lon: 85.3, tags: { name: 'Dolpa District Hospital', amenity: 'hospital' } }, // the same name far away is another place
        { type: 'node', id: 4, lat: 28.9951, lon: 82.8192, tags: { amenity: 'clinic' } },
        { type: 'node', id: 5, lat: 28.9951, lon: 82.8192, tags: { amenity: 'clinic' } }, // unnamed ones cannot be told apart: both kept
      ],
    }, 'health');
    expect(fc.features.map((f) => [f.properties?.name, f.properties?.type])).toEqual([['Dolpa District Hospital', 'hospital'], ['Dolpa District Hospital', 'hospital'], [null, 'clinic'], [null, 'clinic']]);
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

describe('overpassEssentialsToGeoJSON', () => {
  const fc = overpassEssentialsToGeoJSON({
    elements: [
      { type: 'node', id: 1, lat: 27.7, lon: 85.3, tags: { amenity: 'fuel', name: 'Sajha Petrol Pump', operator: 'Nepal Oil Corporation' } },
      { type: 'node', id: 2, lat: 27.71, lon: 85.31, tags: { amenity: 'bank', name: 'Nabil Bank', 'name:ne': 'नबिल बैंक', atm: 'yes', brand: 'Nabil Bank' } },
      { type: 'node', id: 3, lat: 27.72, lon: 85.32, tags: { amenity: 'atm' } },
      { type: 'way', id: 4, center: { lat: 27.73, lon: 85.33 }, tags: { amenity: 'pharmacy', name: 'जनता फार्मेसी' } },
      { type: 'node', id: 5, lat: 27.74, lon: 85.34, tags: { amenity: 'police', name: 'Metropolitan Police Circle' } },
      { type: 'node', id: 6, lat: 27.75, lon: 85.35, tags: { amenity: 'bus_station', name: 'Gongabu Bus Park' } },
      { type: 'way', id: 7, center: { lat: 27.697, lon: 85.359 }, tags: { aeroway: 'aerodrome', name: 'Tribhuvan International Airport', iata: 'ktm' } },
      { type: 'node', id: 8, lat: 28.05, lon: 81.6, tags: { aeroway: 'aerodrome', name: 'Nepalgunj Travels Pvt.Ltd.' } }, // not an airport
      { type: 'node', id: 9, lat: 27.76, lon: 85.36, tags: { amenity: 'fuel', disused: 'yes' } },
      { type: 'node', id: 10, tags: { amenity: 'bank', name: 'No coordinates' } },
      { type: 'node', id: 11, lat: 27.77, lon: 85.37, tags: { amenity: 'cafe', name: 'Not an essential' } },
      { type: 'node', id: 12, lat: 28.2, lon: 83.98, tags: { aeroway: 'aerodrome', name: 'Suntharali Airstrip' } },
      { type: 'node', id: 13, lat: 27.6966, lon: 85.3591, tags: { aeroway: 'aerodrome', name: 'Tribhuvan International Airport' } }, // the same airport, mapped again as a point
      { type: 'node', id: 14, lat: 27.78, lon: 85.38, tags: { amenity: 'pharmacy', name: 'Sewa Pharmacy', operator: 'Private' } },
    ],
  });
  const by = (type: string) => fc.features.filter((f) => f.properties?.type === type).map((f) => f.properties);
  test('each kind is recognised, and what is not one is left out', () => {
    expect(fc.features.map((f) => f.properties?.type)).toEqual(['fuel', 'bank', 'atm', 'pharmacy', 'police', 'bus', 'airport', 'airport', 'pharmacy']);
  });
  test('who runs a pump, whether a bank has a cash machine, an airport\'s code', () => {
    expect(by('fuel')[0]).toMatchObject({ name: 'Sajha Petrol Pump', label: 'Sajha Petrol Pump', operator: 'Nepal Oil Corporation' });
    expect(by('bank')[0]).toMatchObject({ name: 'Nabil Bank', name_ne: 'नबिल बैंक', atm: true });
    expect(by('bank')[0]).not.toHaveProperty('operator'); // the same as its name: not said twice
    expect(by('atm')[0]).toMatchObject({ name: null, label: null });
    expect(by('airport')[0]).toMatchObject({ name: 'Tribhuvan International Airport', code: 'KTM' });
    expect(by('airport')[1]).toMatchObject({ name: 'Suntharali Airstrip' });
  });
  test('an airport mapped twice is kept once', () => {
    expect(by('airport').map((p) => p?.name)).toEqual(['Tribhuvan International Airport', 'Suntharali Airstrip']);
  });
  test('"run by" is kept only when it names someone', () => {
    expect(by('pharmacy')[1]).toMatchObject({ name: 'Sewa Pharmacy' });
    expect(by('pharmacy')[1]).not.toHaveProperty('operator');
  });
  test('a Nepali-only name is kept for the popup; the map draws no label for it', () => {
    expect(by('pharmacy')[0]).toMatchObject({ name: 'जनता फार्मेसी', name_ne: 'जनता फार्मेसी', label: null });
  });
  test('a place given by its outline is put at its centre', () => {
    expect(fc.features[3].geometry.coordinates).toEqual([85.33, 27.73]);
  });
});
