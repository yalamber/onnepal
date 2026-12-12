export interface City {
  name: string;
  slug: string;
}

export const NEPAL_CITIES: City[] = [
  { name: 'Kathmandu', slug: 'kathmandu' },
  { name: 'Pokhara', slug: 'pokhara' },
  { name: 'Lalitpur', slug: 'lalitpur' },
  { name: 'Bhaktapur', slug: 'bhaktapur' },
  { name: 'Biratnagar', slug: 'biratnagar' },
  { name: 'Birgunj', slug: 'birgunj' },
  { name: 'Bharatpur', slug: 'bharatpur' },
  { name: 'Butwal', slug: 'butwal' },
  { name: 'Dharan', slug: 'dharan' },
  { name: 'Hetauda', slug: 'hetauda' },
  { name: 'Janakpur', slug: 'janakpur' },
  { name: 'Nepalgunj', slug: 'nepalgunj' },
  { name: 'Dhangadhi', slug: 'dhangadhi' },
  { name: 'Itahari', slug: 'itahari' },
  { name: 'Damak', slug: 'damak' },
  { name: 'Tulsipur', slug: 'tulsipur' },
  { name: 'Ghorahi', slug: 'ghorahi' },
  { name: 'Siddharthanagar', slug: 'siddharthanagar' },
  { name: 'Kirtipur', slug: 'kirtipur' },
  { name: 'Lumbini', slug: 'lumbini' },
  { name: 'Tansen', slug: 'tansen' },
  { name: 'Gorkha', slug: 'gorkha' },
  { name: 'Damauli', slug: 'damauli' },
  { name: 'Baglung', slug: 'baglung' },
  { name: 'Ilam', slug: 'ilam' },
  { name: 'Dhankuta', slug: 'dhankuta' },
  { name: 'Rajbiraj', slug: 'rajbiraj' },
  { name: 'Lahan', slug: 'lahan' },
  { name: 'Gaur', slug: 'gaur' },
  { name: 'Kalaiya', slug: 'kalaiya' },
  { name: 'Mechinagar', slug: 'mechinagar' },
  { name: 'Banepa', slug: 'banepa' },
  { name: 'Dhulikhel', slug: 'dhulikhel' },
  { name: 'Thamel', slug: 'thamel' },
  { name: 'Patan', slug: 'patan' },
  { name: 'Namche Bazaar', slug: 'namche-bazaar' },
  { name: 'Lukla', slug: 'lukla' },
  { name: 'Chitwan', slug: 'chitwan' },
  { name: 'Manang', slug: 'manang' },
  { name: 'Mustang', slug: 'mustang' },
  { name: 'Jomsom', slug: 'jomsom' },
  { name: 'Nagarkot', slug: 'nagarkot' },
  { name: 'Bandipur', slug: 'bandipur' },
  { name: 'Daman', slug: 'daman' },
  { name: 'Besisahar', slug: 'besisahar' },
  { name: 'Tatopani', slug: 'tatopani' },
  { name: 'Jumla', slug: 'jumla' },
  { name: 'Surkhet', slug: 'surkhet' },
  { name: 'Dailekh', slug: 'dailekh' },
  { name: 'Darchula', slug: 'darchula' },
  { name: 'Mahendranagar', slug: 'mahendranagar' },
  { name: 'Tikapur', slug: 'tikapur' },
  { name: 'Bhadrapur', slug: 'bhadrapur' },
  { name: 'Birtamod', slug: 'birtamod' },
  { name: 'Inaruwa', slug: 'inaruwa' },
  { name: 'Charikot', slug: 'charikot' },
  { name: 'Bidur', slug: 'bidur' },
  { name: 'Malangwa', slug: 'malangwa' },
  { name: 'Lekhnath', slug: 'lekhnath' },
  { name: 'Waling', slug: 'waling' },
  { name: 'Palpa', slug: 'palpa' },
  { name: 'Kapilvastu', slug: 'kapilvastu' },
  { name: 'Dang', slug: 'dang' },
  { name: 'Bardiya', slug: 'bardiya' },
  { name: 'Solukhumbu', slug: 'solukhumbu' },
];

// ---- Diaspora ---------------------------------------------------------------

export interface DiasporaCity extends City {
  country: string;
  flag: string; // emoji
  tz: string;   // IANA timezone, for "local time" on city pages
}

/**
 * Cities abroad with significant Nepali communities. Same shape as City so
 * everything downstream (selectors, validators, /city/<slug> pages, content
 * city columns) treats them uniformly; `country`/`flag` add display context.
 *
 * Curated around where Nepalis actually live and work: the Gulf labor
 * corridor, Malaysia/East Asia, the Gurkha towns in the UK, and the big
 * student/PR destinations in the US/Canada/Australia.
 */
export const DIASPORA_CITIES: DiasporaCity[] = [
  // Gulf
  { name: 'Doha', slug: 'doha', country: 'Qatar', flag: '🇶🇦', tz: 'Asia/Qatar' },
  { name: 'Dubai', slug: 'dubai', country: 'UAE', flag: '🇦🇪', tz: 'Asia/Dubai' },
  { name: 'Abu Dhabi', slug: 'abu-dhabi', country: 'UAE', flag: '🇦🇪', tz: 'Asia/Dubai' },
  { name: 'Riyadh', slug: 'riyadh', country: 'Saudi Arabia', flag: '🇸🇦', tz: 'Asia/Riyadh' },
  { name: 'Jeddah', slug: 'jeddah', country: 'Saudi Arabia', flag: '🇸🇦', tz: 'Asia/Riyadh' },
  { name: 'Kuwait City', slug: 'kuwait-city', country: 'Kuwait', flag: '🇰🇼', tz: 'Asia/Kuwait' },
  { name: 'Muscat', slug: 'muscat', country: 'Oman', flag: '🇴🇲', tz: 'Asia/Muscat' },
  { name: 'Manama', slug: 'manama', country: 'Bahrain', flag: '🇧🇭', tz: 'Asia/Bahrain' },
  // Asia-Pacific
  { name: 'Kuala Lumpur', slug: 'kuala-lumpur', country: 'Malaysia', flag: '🇲🇾', tz: 'Asia/Kuala_Lumpur' },
  { name: 'Singapore', slug: 'singapore', country: 'Singapore', flag: '🇸🇬', tz: 'Asia/Singapore' },
  { name: 'Hong Kong', slug: 'hong-kong', country: 'Hong Kong', flag: '🇭🇰', tz: 'Asia/Hong_Kong' },
  { name: 'Tokyo', slug: 'tokyo', country: 'Japan', flag: '🇯🇵', tz: 'Asia/Tokyo' },
  { name: 'Seoul', slug: 'seoul', country: 'South Korea', flag: '🇰🇷', tz: 'Asia/Seoul' },
  { name: 'New Delhi', slug: 'new-delhi', country: 'India', flag: '🇮🇳', tz: 'Asia/Kolkata' },
  // Europe
  { name: 'London', slug: 'london', country: 'UK', flag: '🇬🇧', tz: 'Europe/London' },
  { name: 'Aldershot', slug: 'aldershot', country: 'UK', flag: '🇬🇧', tz: 'Europe/London' },
  { name: 'Lisbon', slug: 'lisbon', country: 'Portugal', flag: '🇵🇹', tz: 'Europe/Lisbon' },
  // Americas
  { name: 'New York', slug: 'new-york', country: 'USA', flag: '🇺🇸', tz: 'America/New_York' },
  { name: 'Boston', slug: 'boston', country: 'USA', flag: '🇺🇸', tz: 'America/New_York' },
  { name: 'Dallas', slug: 'dallas', country: 'USA', flag: '🇺🇸', tz: 'America/Chicago' },
  { name: 'Toronto', slug: 'toronto', country: 'Canada', flag: '🇨🇦', tz: 'America/Toronto' },
  // Australia
  { name: 'Sydney', slug: 'sydney', country: 'Australia', flag: '🇦🇺', tz: 'Australia/Sydney' },
  { name: 'Melbourne', slug: 'melbourne', country: 'Australia', flag: '🇦🇺', tz: 'Australia/Melbourne' },
  { name: 'Brisbane', slug: 'brisbane', country: 'Australia', flag: '🇦🇺', tz: 'Australia/Brisbane' },
];

// ---- Per-city metadata for live data ---------------------------------------

/**
 * Coordinates for city pages' live local numbers (Open-Meteo weather/AQI,
 * nearby-quake filtering, the city map, district and elevation). Every Nepal
 * city has an entry, placed by hand at the town itself: a name match against
 * municipalities put Patan in Baitadi and Tatopani in Jumla.
 */
const CITY_COORDS: Record<string, { lat: number; lon: number }> = {
  // Nepal — majors
  'kathmandu': { lat: 27.7172, lon: 85.324 },
  'lalitpur': { lat: 27.6644, lon: 85.3188 },
  'bhaktapur': { lat: 27.671, lon: 85.4298 },
  'kirtipur': { lat: 27.6667, lon: 85.2833 },
  'pokhara': { lat: 28.2096, lon: 83.9856 },
  'biratnagar': { lat: 26.4525, lon: 87.2718 },
  'birgunj': { lat: 27.0104, lon: 84.877 },
  'bharatpur': { lat: 27.6833, lon: 84.4333 },
  'chitwan': { lat: 27.5833, lon: 84.5 },
  'butwal': { lat: 27.7006, lon: 83.4484 },
  'dharan': { lat: 26.8125, lon: 87.2836 },
  'hetauda': { lat: 27.4287, lon: 85.0322 },
  'janakpur': { lat: 26.7288, lon: 85.9266 },
  'nepalgunj': { lat: 28.05, lon: 81.6167 },
  'dhangadhi': { lat: 28.6948, lon: 80.5898 },
  'itahari': { lat: 26.6646, lon: 87.2718 },
  'damak': { lat: 26.6586, lon: 87.7029 },
  'ghorahi': { lat: 28.0333, lon: 82.4833 },
  'tulsipur': { lat: 28.131, lon: 82.2973 },
  'lumbini': { lat: 27.4692, lon: 83.2752 },
  'gorkha': { lat: 28.0, lon: 84.6333 },
  'baglung': { lat: 28.2719, lon: 83.5898 },
  'ilam': { lat: 26.9087, lon: 87.9286 },
  'surkhet': { lat: 28.602, lon: 81.634 },
  'mahendranagar': { lat: 28.9634, lon: 80.1823 },
  'jumla': { lat: 29.2742, lon: 82.1838 },
  'namche-bazaar': { lat: 27.8069, lon: 86.714 },
  // Towns and trekking hubs that are not a municipality of the same name
  'damauli': { lat: 27.9667, lon: 84.2833 },
  'thamel': { lat: 27.7154, lon: 85.3123 },
  'lukla': { lat: 27.6869, lon: 86.7298 },
  'manang': { lat: 28.6667, lon: 84.0167 },
  'mustang': { lat: 29.183, lon: 83.957 }, // Lo Manthang
  'jomsom': { lat: 28.7806, lon: 83.7231 },
  'nagarkot': { lat: 27.7155, lon: 85.5205 },
  'daman': { lat: 27.6085, lon: 85.0936 },
  'besisahar': { lat: 28.2333, lon: 84.3833 },
  'dailekh': { lat: 28.844, lon: 81.71 },
  'darchula': { lat: 29.8477, lon: 80.552 }, // Khalanga, on the Nepal bank of the Mahakali
  'charikot': { lat: 27.6667, lon: 86.0333 },
  'malangwa': { lat: 26.8566, lon: 85.5586 },
  'lekhnath': { lat: 28.15, lon: 84.0667 },
  'palpa': { lat: 27.8667, lon: 83.55 }, // Tansen
  'kapilvastu': { lat: 27.55, lon: 83.05 }, // Taulihawa
  'bardiya': { lat: 28.2333, lon: 81.3333 }, // Gulariya
  'solukhumbu': { lat: 27.505, lon: 86.585 }, // Salleri
  // Towns whose name is also a (larger or different) municipality: placed at the bazaar
  'patan': { lat: 27.6727, lon: 85.3253 }, // Patan Durbar Square, Lalitpur (not Patan in Baitadi)
  'tatopani': { lat: 28.4959, lon: 83.6558 }, // the hot springs in Myagdi (not Tatopani in Jumla)
  'dang': { lat: 28.0333, lon: 82.4833 }, // Ghorahi, the district headquarters
  'siddharthanagar': { lat: 27.5065, lon: 83.4517 },
  'tansen': { lat: 27.8673, lon: 83.5467 },
  'dhankuta': { lat: 26.9833, lon: 87.3333 },
  'rajbiraj': { lat: 26.54, lon: 86.75 },
  'lahan': { lat: 26.72, lon: 86.4833 },
  'gaur': { lat: 26.7667, lon: 85.2833 },
  'kalaiya': { lat: 27.0333, lon: 85.0 },
  'mechinagar': { lat: 26.65, lon: 88.15 }, // Kakarbhitta
  'banepa': { lat: 27.6297, lon: 85.5211 },
  'dhulikhel': { lat: 27.619, lon: 85.553 },
  'bandipur': { lat: 27.9383, lon: 84.4083 },
  'tikapur': { lat: 28.5333, lon: 81.1167 },
  'bhadrapur': { lat: 26.544, lon: 88.094 },
  'birtamod': { lat: 26.644, lon: 87.992 },
  'inaruwa': { lat: 26.605, lon: 87.148 },
  'bidur': { lat: 27.9167, lon: 85.15 },
  'waling': { lat: 27.9833, lon: 83.7667 },
  // Diaspora
  'doha': { lat: 25.2854, lon: 51.531 },
  'dubai': { lat: 25.2048, lon: 55.2708 },
  'abu-dhabi': { lat: 24.4539, lon: 54.3773 },
  'riyadh': { lat: 24.7136, lon: 46.6753 },
  'jeddah': { lat: 21.4858, lon: 39.1925 },
  'kuwait-city': { lat: 29.3759, lon: 47.9774 },
  'muscat': { lat: 23.588, lon: 58.3829 },
  'manama': { lat: 26.2285, lon: 50.586 },
  'kuala-lumpur': { lat: 3.139, lon: 101.6869 },
  'singapore': { lat: 1.3521, lon: 103.8198 },
  'hong-kong': { lat: 22.3193, lon: 114.1694 },
  'tokyo': { lat: 35.6762, lon: 139.6503 },
  'seoul': { lat: 37.5665, lon: 126.978 },
  'new-delhi': { lat: 28.6139, lon: 77.209 },
  'london': { lat: 51.5074, lon: -0.1278 },
  'aldershot': { lat: 51.2484, lon: -0.7607 },
  'lisbon': { lat: 38.7223, lon: -9.1393 },
  'new-york': { lat: 40.7128, lon: -74.006 },
  'boston': { lat: 42.3601, lon: -71.0589 },
  'dallas': { lat: 32.7767, lon: -96.797 },
  'toronto': { lat: 43.6532, lon: -79.3832 },
  'sydney': { lat: -33.8688, lon: 151.2093 },
  'melbourne': { lat: -37.8136, lon: 144.9631 },
  'brisbane': { lat: -27.4698, lon: 153.0251 },
};

export function cityCoords(slug: string): { lat: number; lon: number } | null {
  return Object.prototype.hasOwnProperty.call(CITY_COORDS, slug) ? CITY_COORDS[slug] : null;
}

/**
 * Entries in NEPAL_CITIES that are districts, not towns: "in Mustang" may mean Jomsom, Muktinath or
 * Lo Manthang, so nothing is pinned at one point for them.
 */
const DISTRICTS_NOT_TOWNS = new Set(['chitwan', 'manang', 'mustang', 'palpa', 'kapilvastu', 'dang', 'bardiya', 'solukhumbu']);

/** The Nepal entries that are towns placed at a point (not the district-named ones), in list order. */
export function nepalTowns(): Array<{ name: string; slug: string; lat: number; lon: number }> {
  return NEPAL_CITIES.flatMap((c) => {
    const at = DISTRICTS_NOT_TOWNS.has(c.slug) ? null : cityCoords(c.slug);
    return at ? [{ name: c.name, slug: c.slug, ...at }] : [];
  });
}

/**
 * The centre of a Nepal town, and the name we list it under, from its name as typed
 * ("Pokhara", " pokhara "); null if it is not a town we place.
 */
export function nepalTownCoords(name: string): { name: string; lat: number; lon: number } | null {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return null;
  const town = NEPAL_CITIES.find((c) => c.name.toLowerCase() === wanted || c.slug === wanted);
  if (!town || DISTRICTS_NOT_TOWNS.has(town.slug)) return null;
  const at = cityCoords(town.slug);
  return at ? { name: town.name, ...at } : null;
}

const dateIn = (tz: string, now: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/**
 * The cities abroad where, at this moment, the date is still the day before Nepal's. An event there
 * on "yesterday" is still on. (West of Nepal only, and only until their own midnight: never Sydney.)
 */
export function citiesBehindNepal(now: Date): string[] {
  const nepal = dateIn('Asia/Kathmandu', now);
  return DIASPORA_CITIES.filter((c) => dateIn(c.tz, now) < nepal).map((c) => c.name);
}

/** Diaspora country → the NRB-published currency Nepalis there remit in. */
const COUNTRY_CURRENCY: Record<string, string> = {
  'Qatar': 'QAR',
  'UAE': 'AED',
  'Saudi Arabia': 'SAR',
  'Kuwait': 'KWD',
  'Oman': 'OMR',
  'Bahrain': 'BHD',
  'Malaysia': 'MYR',
  'Singapore': 'SGD',
  'Hong Kong': 'HKD',
  'Japan': 'JPY',
  'South Korea': 'KRW',
  'India': 'INR',
  'UK': 'GBP',
  'Portugal': 'EUR',
  'USA': 'USD',
  'Canada': 'CAD',
  'Australia': 'AUD',
};

export function countryCurrency(country: string): string | null {
  return COUNTRY_CURRENCY[country] ?? null;
}

/** Nepal + diaspora, the full allowed-city universe for content + filters. */
export const ALL_CITIES: City[] = [...NEPAL_CITIES, ...DIASPORA_CITIES];

const DIASPORA_BY_NAME = new Map(DIASPORA_CITIES.map((c) => [c.name.toLowerCase(), c]));
const DIASPORA_BY_SLUG = new Map(DIASPORA_CITIES.map((c) => [c.slug, c]));

export function diasporaCityByName(name: string): DiasporaCity | null {
  return DIASPORA_BY_NAME.get(name.toLowerCase()) ?? null;
}

export function diasporaCityBySlug(slug: string): DiasporaCity | null {
  return DIASPORA_BY_SLUG.get(slug) ?? null;
}
