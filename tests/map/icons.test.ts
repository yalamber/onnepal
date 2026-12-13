import { describe, test, expect } from 'vitest';
import { MAP_ICONS, iconSvg, iconDataUrl, isMapIcon, iconsUsedIn } from '@/lib/map/icons';
import { OVERLAYS } from '@/lib/map/overlays';

describe('map icons', () => {
  test('every icon a layer asks for exists, and every icon is used', () => {
    const used = new Set(OVERLAYS.flatMap((o) => [...iconsUsedIn(o.layers), ...(o.icon ? [o.icon] : [])]));
    expect([...used].sort()).toEqual(Object.keys(MAP_ICONS).sort());
    for (const id of used) expect(isMapIcon(id), id).toBe(true);
  });
  test('peaks, health, fires, the everyday essentials and what is on each have their own', () => {
    expect(Object.keys(MAP_ICONS).sort()).toEqual([
      'onn-airport', 'onn-atm', 'onn-bank', 'onn-bus', 'onn-clinic', 'onn-event', 'onn-festival', 'onn-fire', 'onn-fire-recent', 'onn-fuel', 'onn-hospital', 'onn-news', 'onn-peak', 'onn-pharmacy', 'onn-police',
      'onn-sight-built', 'onn-sight-heritage', 'onn-sight-sacred', 'onn-sight-water', 'onn-sight-wild',
    ]);
  });
  test('an icon is a self-contained SVG at the size asked for', () => {
    const svg = iconSvg('onn-hospital', 3);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="66" height="66" viewBox="0 0 24 24">/);
    expect(svg.endsWith('</svg>')).toBe(true);
    // nothing fetched from elsewhere, nothing scripted
    for (const id of Object.keys(MAP_ICONS)) expect(iconSvg(id as keyof typeof MAP_ICONS, 1), id).not.toMatch(/href|<script|<image|url\(/i);
    expect(iconDataUrl('onn-peak', 2)).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/);
  });
  test('a hospital is not drawn as a red cross on white, which is a protected emblem', () => {
    const svg = iconSvg('onn-hospital', 1);
    expect(svg).toContain('fill="#be123c"'); // the square is red; the letter H on it is white
    expect(svg).not.toMatch(/stroke="#(be123c|b3253a|ff0000)"/i);
  });
  test('names that are not ours are left to the basemap', () => {
    expect(isMapIcon('onn-peak')).toBe(true);
    expect(isMapIcon('airport')).toBe(false);
    expect(isMapIcon('constructor')).toBe(false);
  });
  test('icons are found wherever a layer names them', () => {
    expect(iconsUsedIn([{ layout: { 'icon-image': ['match', ['get', 'type'], 'hospital', 'onn-hospital', 'onn-clinic'] } }, { layout: { 'icon-image': 'onn-peak' } }, {}]).sort())
      .toEqual(['onn-clinic', 'onn-hospital', 'onn-peak']);
  });
});

describe('layers that use icons', () => {
  const layer = (id: string) => OVERLAYS.flatMap((o) => o.layers).find((l) => l.id === id);
  test('every layer a click looks in exists', () => {
    for (const o of OVERLAYS) for (const id of o.clickLayers) expect(layer(id), `${o.key} ${id}`).toBeTruthy();
  });
  test('peaks are icons at every zoom; health and fires are dots from afar and icons up close, with no gap between', () => {
    expect(layer('ov-peaks-dot')?.type).toBe('symbol');
    for (const [dot, icon] of [['ov-health-dot', 'ov-health-icon'], ['ov-fires-dot', 'ov-fires-icon']]) {
      expect(layer(dot)?.type, dot).toBe('circle');
      expect(layer(icon)?.type, icon).toBe('symbol');
      expect((layer(dot) as { maxzoom?: number }).maxzoom, dot).toBe((layer(icon) as { minzoom?: number }).minzoom);
    }
  });
  test('an icon never hides another: they are allowed to overlap, as the dots did', () => {
    for (const id of ['ov-peaks-dot', 'ov-health-icon', 'ov-fires-icon']) {
      expect((layer(id)?.layout as Record<string, unknown>)['icon-allow-overlap'], id).toBe(true);
    }
  });
});
