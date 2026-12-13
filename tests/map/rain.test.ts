import { describe, it, expect } from 'vitest';
import { parseRainDomain, rainDomainUrl, rainTiles, rainWhen, RAIN_CLASSES } from '@/lib/map/rain';
import { OVERLAYS } from '@/lib/map/overlays';

describe('rain', () => {
  it('reads the newest half hour from GIBS', () => {
    const xml = "<Domains><DimensionDomain><ows:Identifier>time</ows:Identifier><Domain>2026-12-11/2026-12-13T06:30:00Z/PT30M</Domain><Size>1</Size></DimensionDomain></Domains>";
    expect(parseRainDomain(xml)).toBe('2026-12-13T06:30:00Z');
    expect(parseRainDomain('<Domain>2026-12-12T01:00:00Z/2026-12-12T03:00:00Z/PT30M,2026-12-12T05:30:00Z/2026-12-12T07:00:00Z/PT30M</Domain>')).toBe('2026-12-12T07:00:00Z');
    expect(parseRainDomain('<html>error</html>')).toBeNull();
    // Asked with bare dates, GIBS echoes them: no half hour to draw.
    expect(parseRainDomain('<Domain>2026-12-11/2026-12-13/PT30M</Domain>')).toBeNull();
    expect(rainDomainUrl('2026-12-11', '2026-12-13')).toMatch(/all\/2026-12-11T00:00:00Z--2026-12-13T23:59:59Z\.xml$/);
  });

  it('asks for that half hour, and for nothing that is not a time', () => {
    expect(rainTiles('2026-12-13T06:30:00Z')).toBe('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate_30min/default/2026-12-13T06:30:00Z/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png');
    expect(rainTiles('../../x')).toContain('/default/default/');
  });

  it("says when the picture is for by Nepal's clock, and how long ago", () => {
    // 06:30 to 07:00 UTC is 12:15 to 12:45 pm in Nepal.
    expect(rainWhen('2026-12-13T06:30:00Z', Date.parse('2026-12-13T12:45:00Z'))).toBe('12:15 to 12:45 pm Nepal time, about 6 hours ago');
    expect(rainWhen('2026-12-13T05:30:00Z', Date.parse('2026-12-13T06:10:00Z'))).toBe('11:15 to 11:45 am Nepal time, within the hour');
    expect(rainWhen('2026-12-13T06:00:00Z', Date.parse('2026-12-13T06:50:00Z'))).toBe('11:45 am to 12:15 pm Nepal time, within the hour');
    expect(rainWhen('2026-12-12T00:00:00Z', Date.parse('2026-12-13T00:00:00Z'))).toBe('5:45 to 6:15 am Nepal time on 2026-12-12, about 24 hours ago');
    expect(rainWhen('nonsense', 0)).toBeNull();
  });

  it('is an image layer beneath the rest, credited to NASA, with a key and a warning against reading it as a forecast', () => {
    const rain = OVERLAYS.find((o) => o.key === 'rain')!;
    expect(rain.under).toBe(true);
    expect(rain.raster?.credit).toMatch(/NASA GPM IMERG/);
    expect(rain.raster?.timeUrl).toBe('/api/map/rain');
    expect(rain.legend).toMatch(/not a forecast or a warning/);
    expect(RAIN_CLASSES.length).toBeGreaterThan(3);
  });
});
