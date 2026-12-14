import { describe, expect, test } from 'vitest';
import {
  classesFor, columnValues, districtFill, districtLines, joinTable, labelColumn, numericColumns, pointColour, pointFeatures, pointsBox, readMyTable, rowDetails,
} from '@/lib/map/my-data';
import { readPoints } from '@/lib/coords';
import { POPULATION } from '@/lib/population';
import names from '@/lib/districts/news-names.json';

describe('reading a table for the map', () => {
  test('a table with coordinates is points', () => {
    const t = readMyTable('School,Lat,Lon,Pupils\nA,27.7,85.3,120\nB,28.2,83.98,"1,400"\nC,26.45,87.27,90');
    expect(t.kind).toBe('points');
    expect(t.coords).toEqual({ lat: 1, lon: 2 });
    expect(t.valueCols).toEqual([3]);
  });

  test('a table of figures by district is districts', () => {
    const t = readMyTable('District\tSchools\nKavre\t310\nChitwan\t280\nKathmandu\t900');
    expect(t.kind).toBe('districts');
    expect(t.nameCol).toBe(0);
    expect(t.valueCols).toEqual([1]);
  });

  test('a table that is neither is said to be neither', () => {
    expect(readMyTable('a,b\nx,y\nz,w').kind).toBeNull();
    expect(readMyTable('').kind).toBeNull();
  });

  test('very long tables are cut, and the cut is counted', () => {
    const body = Array.from({ length: 20_010 }, (_, i) => `p${i},27.${i % 9},85.${i % 7}`).join('\n');
    const t = readMyTable(`name,lat,lon\n${body}`);
    expect(t.rows.length).toBe(20_001);
    expect(t.cut).toBe(10);
  });
});

describe('district colours', () => {
  test('the names joinTable gives are the names the map tiles carry', () => {
    // The population layer colours the tiles by these names, so they are known to match the tiles.
    const tileNames = new Set(POPULATION.districts.map((d) => d.name));
    for (const d of names.districts) expect(tileNames.has(d.name), d.name).toBe(true);
  });

  test('each district gets its class colour, and the rest nothing', () => {
    const rows = [['District', 'N'], ['Kavre', '1'], ['Chitwan', '2'], ['Kaski', '3'], ['Jhapa', '4']];
    const join = joinTable(rows, 0, 1);
    const classes = classesFor(join.rows.map((r) => r.value), 2, 'equal');
    const fill = districtFill(join, classes);
    expect(fill.slice(0, 2)).toEqual(['match', ['get', 'name']]);
    expect(fill[2]).toEqual(['Kabhrepalanchok', 'Chitawan']);
    expect(fill[4]).toEqual(['Kaski', 'Jhapa']);
    expect(fill[fill.length - 1]).toBe('rgba(0,0,0,0)');
    expect(classes.counts).toEqual([2, 2]);
  });

  test('a table with no rows colours nothing, without an invalid expression', () => {
    const join = joinTable([['District', 'N']], 0, 1);
    expect(districtFill(join, classesFor([], 5, 'quantile'))).toEqual(['literal', 'rgba(0,0,0,0)']);
  });

  test('finds the row each district’s figure came from, skipping a row with no figure', () => {
    const lines = districtLines(joinTable([['d', 'n'], ['Kaski', ''], ['Kavre', '5'], ['Kaski', '412']], 0, 1));
    expect(lines.get('Kaski')).toBe(4);
    expect(lines.get('Kabhrepalanchok')).toBe(3);
  });

  test('a table in metres is points, so the panel can say to convert it', () => {
    const t = readMyTable('id,x,y\na,334000.5,3065000.2\nb,335000.1,3066000.9');
    expect(t.kind).toBe('points');
  });
});

describe('points', () => {
  const rows = [['Name', 'Lat', 'Lon', 'Count', 'Ward'], ['Clinic A', '27.7', '85.3', '12', '3'], ['', '28.2', '83.98', '', '4'], ['Clinic C', '85.1', '27.6', '30', '5']];
  const read = readPoints(rows, { lat: 1, lon: 2 });

  test('label, value and class travel with each point; a swapped row is put right', () => {
    const classes = classesFor(columnValues(rows, 3), 2, 'equal');
    const f = pointFeatures(rows, read, 0, 3, classes);
    expect(f.map((x) => x.properties.label)).toEqual(['Clinic A', 'Row 3', 'Clinic C']);
    expect(f.map((x) => x.properties.v)).toEqual([12, null, 30]);
    expect(f.map((x) => x.properties.c)).toEqual([0, -1, 1]);
    expect(f[2].geometry.coordinates).toEqual([85.1, 27.6]);
    expect(pointsBox(f)).toEqual([83.98, 27.6, 85.3, 28.2]);
  });

  test('picks the label column and the columns of figures', () => {
    expect(labelColumn(rows, [1, 2])).toBe(0);
    expect(numericColumns(rows, [1, 2])).toEqual([3, 4]);
  });

  test('a card lists a row’s filled cells under their headings', () => {
    expect(rowDetails(rows, 2, [1, 2])).toEqual([['Name', 'Clinic A'], ['Count', '12'], ['Ward', '3']]);
    expect(rowDetails(rows, 3, [1, 2])).toEqual([['Ward', '4']]);
  });

  test('colours by class, or one colour', () => {
    expect(pointColour(null, '#123')).toBe('#123');
    const c = classesFor([1, 2, 3], 2, 'equal');
    expect(pointColour(c, '#123')).toEqual(['match', ['get', 'c'], 0, c.colours[0], 1, c.colours[1], '#9aa1a8']);
  });
});

import { placeRows } from '@/lib/map/my-data';

describe('a point’s place', () => {
  const level = { name: 'Banepa', type: 'Municipality', district: 'Kabhrepalanchok', province: 'Bagmati', polys: [], box: [0, 0, 0, 0] as [number, number, number, number] };
  test('names the level, district and province, and flags what needs checking', () => {
    expect(placeRows({ kind: 'in', level, edgeM: 900 })).toEqual([['Local level', 'Banepa (Municipality)'], ['District', 'Kabhrepalanchok'], ['Province', 'Bagmati']]);
    expect(placeRows({ kind: 'in', level, edgeM: 40 }).at(-1)?.[1]).toMatch(/40 m from the edge/);
    expect(placeRows({ kind: 'gap', level, edgeM: 12 }).at(-1)?.[1]).toMatch(/Check it/);
    expect(placeRows({ kind: 'outside' })).toEqual([['Where', 'Outside Nepal']]);
  });
});

import { districtOutline } from '@/lib/map/my-data';
test('outlines only the districts in the table', () => {
  expect(districtOutline(joinTable([['d', 'n'], ['Kaski', '1']], 0, 1))).toEqual(['match', ['get', 'name'], ['Kaski'], '#0a4a5e', 'rgba(0,0,0,0)']);
  expect(districtOutline(joinTable([['d', 'n']], 0, 1))).toBe('rgba(0,0,0,0)');
});

import { isTableFile } from '@/lib/map/my-data';
test('tables go to Your data, tracks to Import, whatever a .txt is called', () => {
  expect(isTableFile('schools.csv')).toBe(true);
  expect(isTableFile('a.TSV')).toBe(true);
  expect(isTableFile('walk.gpx')).toBe(false);
  expect(isTableFile('list.txt', 'name\tlat\tlon')).toBe(true);
  expect(isTableFile('track.txt', '<?xml version="1.0"?><gpx>')).toBe(false);
  expect(isTableFile('route.txt', ' {"type":"FeatureCollection"}')).toBe(false);
});
