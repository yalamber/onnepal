import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { decodeNation, guessCoordColumns, indexLevels, locate, nearestOf, parseCoordinate, parsePair, readPoints, type LevelShape } from '@/lib/coords';
import { parseTable } from '@/lib/data-join';

const FILE = JSON.parse(readFileSync('public/map-assets/locallevels-all.json', 'utf8')) as { levels: LevelShape[]; nation: string[] };
const INDEX = indexLevels(FILE.levels);
const NATION = decodeNation(FILE.nation);
const at = (lat: number, lon: number) => locate(lon, lat, INDEX, NATION);

describe('reading coordinates', () => {
  it('reads decimal degrees, degrees-minutes-seconds and hemisphere letters', () => {
    expect(parseCoordinate('27.7172')).toBe(27.7172);
    expect(parseCoordinate('27.7172 N')).toBe(27.7172);
    expect(parseCoordinate('S 27.5')).toBe(-27.5);
    expect(parseCoordinate(`27°43'2"N`)).toBeCloseTo(27.71722, 4);
    expect(parseCoordinate('85 19 26 E')).toBeCloseTo(85.32389, 4);
    expect(parseCoordinate("27°43.5'")).toBeCloseTo(27.725, 4);
    expect(parseCoordinate("27°63'")).toBeNull();
    expect(parseCoordinate('-27.5 S')).toBeNull();
    expect(parseCoordinate('n/a')).toBeNull();
  });

  it('reads a latitude and longitude in one cell', () => {
    expect(parsePair('27.7172, 85.3240')).toEqual([27.7172, 85.324]);
    expect(parsePair('27.7172 85.3240')).toEqual([27.7172, 85.324]);
    expect(parsePair('27.7')).toBeNull();
  });

  it('finds the columns by heading, by Nepal-like numbers, or a column of pairs', () => {
    expect(guessCoordColumns(parseTable('id,Latitude,Longitude\na,27.7,85.3'))).toEqual({ lat: 1, lon: 2 });
    expect(guessCoordColumns(parseTable('site,x,y\na,85.3,27.7'))).toEqual({ lat: 2, lon: 1 });
    expect(guessCoordColumns(parseTable('site,east,north\na,85.3,27.7\nb,84.0,28.2'))).toEqual({ lat: 2, lon: 1 });
    expect(guessCoordColumns(parseTable('site,GPS\na,"27.7, 85.3"\nb,"28.2, 84.0"'))).toEqual({ pair: 1 });
  });

  it('swaps a point given the wrong way round, and says so; lists rows it cannot read', () => {
    const r = readPoints(parseTable('lat,lon\n85.3240,27.7172\n27.7,85.3\nabc,85\n'), { lat: 0, lon: 1 });
    expect(r.points).toEqual([{ line: 2, lat: 27.7172, lon: 85.324, swapped: true }, { line: 3, lat: 27.7, lon: 85.3, swapped: false }]);
    expect(r.bad.map((b) => b.line)).toEqual([4]);
  });
});

describe('finding the place', () => {
  it('names the local level, district and province of known places', () => {
    const durbar = at(27.7045, 85.3073);
    expect(durbar).toMatchObject({ kind: 'in', level: { name: 'Kathmandu', type: 'Metropolitan City', district: 'Kathmandu', province: 'Bagmati' } });
    expect(at(28.2096, 83.9586)).toMatchObject({ kind: 'in', level: { district: 'Kaski', province: 'Gandaki' } });
    expect(at(27.8069, 86.714)).toMatchObject({ kind: 'in', level: { district: 'Solukhumbu', type: 'Rural Municipality' } });
  });

  it('measures the distance to the boundary, so points near one can be checked', () => {
    const p = at(27.7045, 85.3073);
    expect(p.kind === 'in' && p.edgeM > 500 && p.edgeM < 3000).toBe(true);
  });

  it('tells a hole in the boundary data from a point across the border', () => {
    expect(at(27.4694, 83.2759)).toMatchObject({ kind: 'hole', level: { name: 'Lumbini Sanskritik' } });
    expect(at(26.98, 84.85).kind).toBe('between'); // Raxaul, in India, about a kilometre from Birgunj
    expect(at(26.76, 83.37).kind).toBe('outside'); // Gorakhpur
    expect(at(29.65, 91.1).kind).toBe('outside'); // Lhasa
  });

  it('finds the nearest of a list', () => {
    const n = nearestOf(27.7, 85.3, [{ name: 'A', lat: 28.2, lon: 84 }, { name: 'B', lat: 27.68, lon: 85.32 }]);
    expect(n?.item.name).toBe('B');
    expect(n!.km).toBeLessThan(5);
  });
});

describe('review fixes', () => {
  it('gives a sliver between two simplified outlines, inside Nepal, its nearest local level to check', () => {
    for (const [lat, lon] of [[27.25434, 85.03211], [28.5369, 84.11955]]) {
      const p = at(lat, lon);
      expect(['in', 'gap']).toContain(p.kind);
    }
    expect(at(26.98, 84.85).kind).toBe('between'); // Raxaul stays outside
  });

  it('reads headings that contain the word, and never takes a whole-number column for a coordinate', () => {
    expect(guessCoordColumns(parseTable('ward,_gps_latitude,_gps_longitude\n27,27.71,85.32\n28,28.21,83.98'))).toEqual({ lat: 1, lon: 2 });
    expect(guessCoordColumns(parseTable('LATITUDE_DD,LONGITUDE_DD\n27.71,85.32'))).toEqual({ lat: 0, lon: 1 });
    expect(guessCoordColumns(parseTable('ward,a,b\n27,27.71,85.32\n28,28.21,83.98'))).toEqual({ lat: 1, lon: 2 });
  });

  it('says when the numbers are projected metres, not degrees', () => {
    const r = readPoints(parseTable('Easting,Northing\n335000,3067000\n340000,3070000'), { lat: 1, lon: 0 });
    expect(r.points).toHaveLength(0);
    expect(r.metres).toBe(true);
  });
});
