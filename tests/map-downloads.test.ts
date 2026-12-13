import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { CSV_ABOUT_LINES, DOWNLOAD_LAYERS, aboutRows, citation, downloadPath, fileSize, type DownloadManifest } from '@/lib/map-downloads';
import manifest from '@/lib/map-downloads.json';
import { OVERLAY_KEYS } from '@/lib/map/hash';

const M = manifest as DownloadManifest;

describe('map layer downloads', () => {
  it('has a built file of every format for every layer, with its count', () => {
    for (const l of DOWNLOAD_LAYERS) {
      expect(M.files[l.key]?.features, l.key).toBeGreaterThan(0);
      for (const f of l.formats) expect(existsSync(`public${downloadPath(l.key, f)}`), `${l.key}.${f}`).toBe(true);
    }
    expect(M.files.districts.features).toBe(77);
    expect(M.files['local-levels'].features).toBe(753);
    expect(JSON.parse(readFileSync('public/map-assets/downloads/local-levels.geojson', 'utf8')).features).toHaveLength(753);
    expect(M.files.provinces.features).toBe(7);
  });

  it('carries its source, licence and credit inside every file', () => {
    for (const l of DOWNLOAD_LAYERS) {
      if (l.formats.includes('geojson')) {
        const g = JSON.parse(readFileSync(`public${downloadPath(l.key, 'geojson')}`, 'utf8'));
        expect(g, l.key).toMatchObject({ type: 'FeatureCollection', licence: l.licence, credit: l.attribution });
        if (l.licence.startsWith('MIT')) expect(g.boundary_licence).toMatch(/Copyright \(c\) 2015 Camille Diez/);
      }
      if (l.formats.includes('csv')) {
        const head = readFileSync(`public${downloadPath(l.key, 'csv')}`, 'utf8').slice(0, 3000);
        expect(head, l.key).toContain(l.licence.split(' (')[0]);
        expect(head).toContain('bear in mind');
      }
    }
  });

  it('says what an OpenStreetMap layer asks of whoever reuses it', () => {
    for (const k of ['treks', 'peaks', 'health', 'essentials']) {
      const l = DOWNLOAD_LAYERS.find((x) => x.key === k)!;
      expect(l.licence).toMatch(/ODbL/);
      expect(l.attribution).toMatch(/OpenStreetMap contributors/);
    }
  });

  it('points each download at a map layer that exists', () => {
    for (const l of DOWNLOAD_LAYERS) if (l.mapLayer) expect(OVERLAY_KEYS as readonly string[]).toContain(l.mapLayer);
  });

  it('writes a citation with the source, licence, address and both dates', () => {
    const l = DOWNLOAD_LAYERS.find((x) => x.key === 'health')!;
    expect(citation(l, '2026-12-13', '2027-01-05')).toBe(
      'OnNepal (2026). Hospitals, clinics and health posts of Nepal [Data set]. Data from OpenStreetMap contributors. '
      + 'Open Database License (ODbL) 1.0. https://onnepal.com/data/map-layers#health (built 13 December 2026; accessed 5 January 2027).');
    expect(aboutRows(l, '2026-12-13').at(-1)).toEqual([]);
    expect(fileSize(2_964_487)).toBe('3.0 MB');
    expect(fileSize(6113)).toBe('6 KB');
  });
});

describe('review fixes', () => {
  const area2 = (r: number[][]) => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);

  it('winds outer rings counter-clockwise and holes clockwise (RFC 7946)', () => {
    for (const k of ['provinces', 'districts', 'local-levels']) {
      const g = JSON.parse(readFileSync(`public/map-assets/downloads/${k}.geojson`, 'utf8'));
      for (const f of g.features) for (const poly of f.geometry.coordinates) poly.forEach((r: number[][], i: number) => expect(area2(r) > 0, `${k} ${f.properties.name}`).toBe(i === 0));
    }
  });

  it('opens every CSV with the same number of lines before the table', () => {
    for (const l of DOWNLOAD_LAYERS.filter((x) => x.formats.includes('csv'))) {
      const lines = readFileSync(`public${downloadPath(l.key, 'csv')}`, 'utf8').replace(/^\uFEFF/, '').split('\r\n');
      expect(lines[CSV_ABOUT_LINES - 1], l.key).toBe('');
      expect(lines[CSV_ABOUT_LINES], l.key).not.toBe('');
    }
  });

  it('says where each sight position comes from', () => {
    const rows = JSON.parse(readFileSync('public/map-assets/downloads/sights.geojson', 'utf8')).features.map((f: { properties: { position_source: string } }) => f.properties.position_source);
    expect(rows.filter((s: string) => s === 'OpenStreetMap').length).toBeGreaterThan(0);
    expect(rows.every((s: string) => typeof s === 'string' && s.length > 0)).toBe(true);
  });
});
