import { DIASPORA_CITIES, type DiasporaCity } from './nepal-cities';

/** The cities abroad the time pages cover, by part of the world, in the order shown. */
const REGION_OF: Record<string, string> = {
  Qatar: 'The Gulf', UAE: 'The Gulf', 'Saudi Arabia': 'The Gulf', Kuwait: 'The Gulf', Oman: 'The Gulf', Bahrain: 'The Gulf',
  Malaysia: 'Asia', Singapore: 'Asia', 'Hong Kong': 'Asia', Japan: 'Asia', 'South Korea': 'Asia', India: 'Asia',
  UK: 'Europe', Portugal: 'Europe',
  USA: 'North America', Canada: 'North America',
  Australia: 'Australia',
};
export const TIME_REGIONS = ['The Gulf', 'Asia', 'Europe', 'North America', 'Australia'] as const;

export function timeCitiesByRegion(): Array<{ region: string; cities: DiasporaCity[] }> {
  return TIME_REGIONS.map((region) => ({ region, cities: DIASPORA_CITIES.filter((c) => REGION_OF[c.country] === region) }))
    .filter((g) => g.cities.length > 0);
}

/** Every city has a region: a new country in the list must be given one here. */
export const citiesWithoutRegion = (): string[] => DIASPORA_CITIES.filter((c) => !REGION_OF[c.country]).map((c) => c.name);

export const timePath = (slug: string) => `/time/${slug}`;
