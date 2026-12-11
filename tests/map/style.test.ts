import { describe, test, expect } from 'vitest';
import { buildStyle, baseVisibility, labelTextFields, satelliteDate, pitchForTerrainToggle, tileSourceFor, resolveTileSource } from '@/lib/map/style';
import { BASE_KEYS } from '@/lib/map/hash';
import { MAP_TILES } from '@/lib/map/manifest';

const origin = 'https://onnepal.com';
const now = new Date('2026-12-09T20:00:00Z'); // already Dec 10 in Nepal
const style = (base: (typeof BASE_KEYS)[number], lang: 'en' | 'ne' = 'en') => buildStyle({ base, origin, now, lang });
const vis = (s: ReturnType<typeof buildStyle>, id: string) =>
  (s.layers.find((l) => l.id === id)?.layout as { visibility?: string } | undefined)?.visibility ?? 'visible';

describe('satelliteDate', () => {
  test("is yesterday's date in Nepal (today's passes are still arriving)", () => {
    expect(satelliteDate(now)).toBe('2026-12-09');
    expect(satelliteDate(new Date('2026-12-09T10:00:00Z'))).toBe('2026-12-08');
    expect(satelliteDate(new Date('2026-03-01T00:00:00Z'))).toBe('2026-02-28');
  });
});

describe('buildStyle', () => {
  test('tiles, fonts and sprites come from our own origin', () => {
    const s = style('streets');
    expect(s.glyphs).toBe(`${origin}/map-assets/fonts/{fontstack}/{range}.pbf`);
    expect(s.sprite).toBe(`${origin}/map-assets/sprites/v4/light`);
    expect((s.sources.basemap as { url: string }).url).toBe(`${origin}/tiles/${MAP_TILES.basemap}/tilejson.json`);
    expect((s.sources.overlays as { url: string }).url).toBe(`${origin}/tiles/${MAP_TILES.overlays}/tilejson.json`);
  });

  test("the basemap's own country border (OSM's line) is never drawn; ours always is", () => {
    for (const base of BASE_KEYS) {
      const s = style(base);
      expect(s.layers.some((l) => l.id === 'boundaries_country')).toBe(false);
      expect(vis(s, 'nepal-outline')).toBe('visible');
      const outline = s.layers.find((l) => l.id === 'nepal-outline') as { source: string; 'source-layer': string };
      expect([outline.source, outline['source-layer']]).toEqual(['overlays', 'outline']);
    }
  });

  test('satellite uses NASA GIBS for the date, with y before x, up to zoom 9', () => {
    const gibs = style('satellite').sources.gibs as { tiles: string[]; maxzoom: number; tileSize: number };
    expect(gibs.tiles[0]).toBe(
      'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/2026-12-09/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg',
    );
    expect(gibs.maxzoom).toBe(9);
  });

  test('terrain DEM is the AWS terrarium tileset', () => {
    const dem = style('terrain').sources.dem as { tiles: string[]; encoding: string; maxzoom: number };
    expect(dem.tiles[0]).toBe('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png');
    expect(dem.encoding).toBe('terrarium');
  });

  test('each base shows the right layers', () => {
    const streets = style('streets');
    expect(vis(streets, 'roads_major')).toBe('visible');
    expect(vis(streets, 'hillshade')).toBe('none');
    expect(vis(streets, 'satellite')).toBe('none');

    const terrain = style('terrain');
    expect(vis(terrain, 'hillshade')).toBe('visible');
    expect(vis(terrain, 'roads_major')).toBe('visible');

    const sat = style('satellite');
    expect(vis(sat, 'satellite')).toBe('visible');
    expect(vis(sat, 'earth')).toBe('none');
    expect(vis(sat, 'landcover')).toBe('none');
    expect(vis(sat, 'hillshade')).toBe('none');
    expect(vis(sat, 'places_locality')).toBe('visible'); // labels stay on top of the imagery
  });

  test('baseVisibility matches what buildStyle sets, so switching needs no style reload', () => {
    for (const base of BASE_KEYS) {
      const s = buildStyle({ base, origin, now, lang: 'en', contourTiles: 'contour://{z}/{x}/{y}' });
      const v = baseVisibility(base);
      for (const [id, want] of Object.entries(v)) {
        expect(s.layers.some((l) => l.id === id), `${id} exists`).toBe(true);
        expect(vis(s, id), `${base}/${id}`).toBe(want);
      }
    }
    // Every basemap layer is covered.
    expect(Object.keys(baseVisibility('streets')).length).toBeGreaterThan(50);
  });

  test('contour lines are included on request and belong to terrain', () => {
    const s = buildStyle({ base: 'terrain', origin, now, lang: 'en', contourTiles: 'contour://{z}/{x}/{y}?x=1' });
    expect((s.sources.contours as { tiles: string[] }).tiles).toEqual(['contour://{z}/{x}/{y}?x=1']);
    expect(vis(s, 'contour-lines')).toBe('visible');
    expect(baseVisibility('streets')['contour-lines']).toBe('none');
    expect(style('terrain').sources.contours).toBeUndefined();
  });

  test('Nepali labels: the language changes label text fields', () => {
    const en = labelTextFields('en');
    const ne = labelTextFields('ne');
    expect(Object.keys(en)).toContain('places_locality');
    expect(JSON.stringify(ne.places_locality)).not.toBe(JSON.stringify(en.places_locality));
    expect(JSON.stringify(ne.places_locality)).toContain('name:ne');
    const s = style('streets', 'ne');
    const layer = s.layers.find((l) => l.id === 'places_locality') as { layout: { 'text-field': unknown } };
    expect(JSON.stringify(layer.layout['text-field'])).toBe(JSON.stringify(ne.places_locality));
  });

  test('each source carries its own credit, so the map shows credits for what is on screen', () => {
    const src = style('streets').sources as Record<string, { attribution?: string }>;
    expect(src.overlays.attribution).toContain('Open Knowledge Nepal');
    // The overlay source is always in use (the national outline), so the
    // basemap maker's credit rides on it and is always shown.
    expect(src.overlays.attribution).toContain('href="https://protomaps.com"');
    expect(src.overlays.attribution).toContain('OpenStreetMap');
    expect(src.dem.attribution).toContain('AWS Terrain Tiles');
    expect(src.dem.attribution).toContain('href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md"');
    expect(src.dem3d.attribution).toContain('AWS Terrain Tiles');
    expect(src.gibs.attribution).toContain('NASA EOSDIS GIBS');
  });

  test('toggling 3D tilts or flattens the camera; a shared link keeps its own pitch', () => {
    expect(pitchForTerrainToggle(true, 0)).toBe(60);
    expect(pitchForTerrainToggle(true, 45)).toBeNull(); // already tilted: leave it
    expect(pitchForTerrainToggle(false, 45)).toBe(0);
    expect(pitchForTerrainToggle(false, 0)).toBeNull();
  });

  test('on the live site tiles are read straight from R2 (no Worker request per tile)', () => {
    expect(tileSourceFor('onnepal.com')).toEqual({ mode: 'direct', base: 'https://images.onnepal.com/tiles' });
    const s = buildStyle({ base: 'streets', origin, now, lang: 'en', tiles: tileSourceFor('onnepal.com') });
    const src = s.sources as Record<string, { url?: string; attribution?: string }>;
    expect(src.basemap.url).toBe(`pmtiles://https://images.onnepal.com/tiles/${MAP_TILES.basemap}.pmtiles`);
    expect(src.overlays.url).toBe(`pmtiles://https://images.onnepal.com/tiles/${MAP_TILES.overlays}.pmtiles`);
    expect(src.essentials.url).toBe(`pmtiles://https://images.onnepal.com/tiles/${MAP_TILES.essentials}.pmtiles`);
    // The archive protocol carries no credit of its own: the basemap must state it.
    expect(src.basemap.attribution).toContain('OpenStreetMap');
    expect(src.overlays.attribution).toContain('Open Knowledge Nepal');
    // Fonts and icons still come from the site itself.
    expect(s.glyphs).toBe(`${origin}/map-assets/fonts/{fontstack}/{range}.pbf`);
  });

  test('everywhere else (local dev, previews) tiles come through the site\'s own /tiles route', () => {
    for (const host of ['localhost', '127.0.0.1', 'preview.example.workers.dev', 'shop.onnepal.com']) {
      expect(tileSourceFor(host)).toEqual({ mode: 'worker' });
    }
    const s = buildStyle({ base: 'streets', origin, now, lang: 'en', tiles: { mode: 'worker' } });
    expect((s.sources.basemap as { url: string }).url).toBe(`${origin}/tiles/${MAP_TILES.basemap}/tilejson.json`);
  });

  test('direct mode is used only if a test read from R2 succeeds; otherwise the Worker route', async () => {
    const probed: string[] = [];
    const ok = async (url: string) => { probed.push(url); return true; };
    expect(await resolveTileSource('onnepal.com', ok)).toEqual({ mode: 'direct', base: 'https://images.onnepal.com/tiles' });
    expect(probed).toEqual([`https://images.onnepal.com/tiles/${MAP_TILES.basemap}.pmtiles`]);

    expect(await resolveTileSource('onnepal.com', async () => false)).toEqual({ mode: 'worker' });
    expect(await resolveTileSource('onnepal.com', async () => { throw new Error('CORS'); })).toEqual({ mode: 'worker' });

    // Other hosts never probe.
    let called = false;
    expect(await resolveTileSource('localhost', async () => { called = true; return true; })).toEqual({ mode: 'worker' });
    expect(called).toBe(false);
  });
});
