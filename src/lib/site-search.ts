/**
 * Search over the pages the site is made of, not only what members have
 * written: datasets, districts, provinces, towns, treks, festivals and
 * hospitals. Everything is already in the worker as tables, so this is a
 * match in memory, no database. `matchEntries` is the pure rule; `SITE_ENTRIES`
 * is the list, built once from those tables (server only).
 */
import { CURRENCY_PAGES } from './forex-pages';
import { pairPath, parsePairSlug, roadKm, townName } from './distances';
import { CURRENCY_NE } from './nepali-summary';
import { DISTRICTS, PROVINCE_LIST, ALSO_WRITTEN } from '@/lib/districts';
import { TREKS } from '@/lib/treks';
import { FESTIVALS } from '@/lib/festivals';
import { NEPAL_CITIES, DIASPORA_CITIES } from '@/lib/nepal-cities';
import { HOSPITALS, hospitalLabel, hospitalMapHref } from '@/lib/hospitals';

export type SiteEntryType = 'dataset' | 'page' | 'province' | 'district' | 'city' | 'trek' | 'festival' | 'hospital';

export interface SiteEntry {
  title: string;
  /** One line under the title. */
  description: string;
  type: SiteEntryType;
  href: string;
  /** Other names and words it should be found by (other spellings, a Nepali name, a topic). */
  also?: string[];
  /** Comes after another entry that matches just as well: a currency after a place whose name starts the same way. */
  low?: boolean;
}

/** Lowercased, accents folded, punctuation to spaces: "Kabhrepalanchok" and "kabhre-palanchok" meet. */
export function searchKey(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Which kinds come first when two match equally well: what someone typing a short word most likely wants. */
const ORDER: SiteEntryType[] = ['dataset', 'page', 'province', 'district', 'city', 'trek', 'festival', 'hospital'];

function score(q: string, text: string): number {
  if (!text) return 0;
  if (text === q) return 100;
  if (text.startsWith(q)) return 80;
  if (text.split(' ').some((w) => w.startsWith(q))) return 60;
  // Short queries inside a word ("ski" in Kaski) are noise.
  return q.length >= 4 && text.includes(q) ? 40 : 0;
}

/**
 * The entries that match, best first. A title beats another name for the
 * same thing by a little; a query of several words must find every word.
 */
export function matchEntries(entries: SiteEntry[], query: string, limit = 12): SiteEntry[] {
  const q = searchKey(query);
  if (q.length < 2) return [];
  const words = q.split(' ');
  const hits: Array<{ entry: SiteEntry; score: number }> = [];
  for (const entry of entries) {
    const title = searchKey(entry.title);
    const others = (entry.also ?? []).map(searchKey);
    let best = score(q, title);
    for (const o of others) best = Math.max(best, score(q, o) - 5);
    if (best === 0 && words.length > 1) {
      const all = [title, ...others].join(' ');
      if (words.every((w) => all.split(' ').some((x) => x.startsWith(w)))) best = 50;
    }
    if (best > 0) hits.push({ entry, score: best - (entry.low ? 1 : 0) });
  }
  return hits
    .sort((a, b) => b.score - a.score || ORDER.indexOf(a.entry.type) - ORDER.indexOf(b.entry.type) || a.entry.title.length - b.entry.title.length || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit)
    .map((h) => h.entry);
}

const DATASETS: Array<[string, string, string, string[]]> = [
  ['forex', 'Exchange rates', 'Nepal Rastra Bank reference rates for 17 currencies', ['rupee', 'forex', 'currency', 'dollar rate', 'remittance rate', 'converter', 'currency converter', 'exchange rate', 'binimaya dar']],
  ['gold', 'Gold and silver prices', 'Fine gold and silver per tola, day by day', ['gold price', 'silver', 'tola', 'sun', 'chandi', 'gold per gram', 'lal', 'gold calculator']],
  ['vegetables', 'Vegetable prices', 'Kalimati wholesale market, daily', ['kalimati', 'tarkari', 'tomato', 'onion', 'potato']],
  ['fuel', 'Fuel prices', 'Petrol, diesel, kerosene and cooking gas from Nepal Oil Corporation', ['petrol price', 'diesel', 'lpg', 'gas', 'noc']],
  ['air', 'Air quality', 'AQI and PM2.5 in 17 towns', ['aqi', 'pollution', 'pm2.5', 'smog']],
  ['weather', 'Weather', 'Now and a seven-day forecast for 17 towns', ['forecast', 'rain', 'temperature', 'mausam']],
  ['earthquakes', 'Earthquakes', 'Recent ones, and the large ones since 1900', ['quake', 'bhukampa', 'seismic', 'gorkha earthquake']],
  ['fires', 'Fire hotspots', 'Fires seen by satellite in the last seven days', ['forest fire', 'wildfire', 'dadelo']],
  ['rivers', 'River flow', 'Modelled flow on 20 rivers, and the week ahead', ['flood', 'koshi', 'narayani', 'karnali', 'bagmati', 'river level', 'badhi']],
  ['economy', 'Economy', 'GDP, inflation and remittances since 2000', ['gdp', 'inflation', 'remittance', 'world bank']],
  ['neighbours', 'Nepal and its neighbours', 'Nepal beside India, China and the other SAARC countries on eight figures', ['compare', 'india', 'china', 'south asia', 'saarc', 'bangladesh', 'bhutan', 'gdp per capita']],
  ['society', 'Health, schools, land', 'Child deaths, literacy, water, forest and more since 2000', ['literacy', 'mortality', 'education', 'forest', 'sanitation', 'migration']],
  ['tourism', 'Tourist arrivals', 'Visitors to Nepal by year, month and nationality since 1964', ['tourism', 'tourist', 'visitors', 'arrivals', 'paryatak', 'tourists by country']],
  ['schools', 'Schools and students', 'Schools and students by province since 2018, and schools in every district', ['school', 'schools', 'education', 'vidyalaya', 'students', 'enrolment', 'flash report']],
  ['population', 'Population by district', 'People, density and age in all 77 districts', ['census', 'people', 'density', 'jansankhya']],
  ['hospitals', 'Hospitals', '811 hospitals by district, with map links', ['hospital', 'aspatal', 'ambulance', 'emergency']],
];

/** What people type for a currency besides its name and code. */
const CURRENCY_ALSO: Record<string, string[]> = {
  USD: ['dollar', 'american dollar', 'usa', 'america', 'united states'], GBP: ['pound', 'pound sterling', 'uk', 'britain', 'england'], EUR: ['europe', 'portugal'],
  AUD: ['australia'], CAD: ['canada'], AED: ['dirham', 'dubai', 'uae', 'emirates'], SAR: ['riyal', 'saudi arabia'], QAR: ['riyal', 'qatar riyal', 'qatar'],
  KWD: ['dinar', 'kuwait dinar', 'kuwait'], OMR: ['rial', 'oman rial', 'oman'], BHD: ['dinar', 'bahrain dinar', 'bahrain'], MYR: ['ringgit', 'malaysia ringgit', 'malaysia'],
  JPY: ['yen', 'japan'], KRW: ['won', 'korean won', 'korea'], INR: ['bharu', 'भारु', 'indian currency', 'india'], SGD: ['singapore'], HKD: ['hong kong'],
};

const PAGES: Array<[string, string, string, string[]]> = [
  ['/map', 'Map of Nepal', 'Terrain, satellite, treks, hospitals, live data and tools', ['naksa', 'satellite', 'gpx']],
  ['/treks', 'Treks of Nepal', 'Every trekking route, with maps and GPX downloads', ['trekking', 'hiking', 'trail']],
  ['/districts', 'Districts', 'All 77 districts by province', ['jilla', 'district list']],
  ['/districts/compare', 'Compare two districts', 'Any two districts side by side: people, area, what is mapped', ['compare districts', 'district comparison', 'versus', 'vs']],
  ['/festivals', 'Festival calendar', 'Dates and countdowns for Nepal\'s festivals', ['chad parva', 'holiday']],
  ['/number-in-words', 'Number in words', 'An amount in Nepali and English words, in lakh and crore, for a cheque', ['number to words', 'amount in words', 'cheque', 'lakh', 'crore', 'ankalai akshar', 'akshar']],
  ['/sun', 'Sunrise, sunset and full moons', 'A year of sunrise and sunset for any town, and every new and full moon', ['sunrise', 'sunset', 'full moon', 'purnima', 'aunsi', 'daylight', 'surya']],
  ['/calendar', 'Nepali calendar', 'The Bikram Sambat calendar, month by month', ['bikram sambat', 'patro', 'bs calendar', 'nepali patro']],
  ['/date-converter', 'Date converter', 'Nepali dates to English and back, and age from a date of birth', ['bs to ad', 'ad to bs', 'miti', 'age calculator', 'age', 'umer', 'date of birth']],
  ['/distance', 'Road distances', 'Kilometres by road between towns, with the road on a map', ['distance', 'how far', 'road distance', 'km by road', 'duri', 'kathmandu to pokhara distance']],
  ['/elections', 'Election results', 'House of Representatives 2026 and local elections 2022, with every candidate', ['election', 'chunab', 'nirvachan', 'result', 'mp', 'mayor', 'candidate', 'constituency', 'vote']],
  ['/elections/house-2026', 'House of Representatives election 2026', 'Seats by party and the winner of all 165 constituencies', ['2082 election', 'pratinidhi sabha', 'parliament', 'mp', 'constituency results']],
  ['/government', 'Council of Ministers', 'The Prime Minister and ministers, with their ministries, party and House seat', ['cabinet', 'ministers', 'minister list', 'mantri', 'mantriparishad', 'mantriparisad', 'prime minister', 'pradhanmantri', 'pm of nepal', 'government of nepal', 'finance minister', 'home minister', 'foreign minister']],
  ['/government/provinces', 'Provincial governments', 'The chief minister and ministers of each of the seven provinces', ['chief minister', 'chief ministers', 'mukhyamantri', 'pradesh sarkar', 'provincial government', 'provincial ministers', 'pradesh mantri', 'koshi chief minister', 'madhesh chief minister', 'bagmati chief minister', 'gandaki chief minister', 'lumbini chief minister', 'karnali chief minister', 'sudurpashchim chief minister']],
  ['/government/prime-ministers', 'Prime ministers of Nepal', 'Every prime minister since 1806, with their terms', ['list of prime ministers', 'former prime ministers', 'past prime ministers', 'pradhanmantri list', 'purba pradhanmantri']],
  ['/elections/house-2026/members', 'Members of the House elected in 2026', 'All 275 MPs, by party, province and district, with a CSV', ['mp list', 'list of mps', 'sansad', 'sansad list', 'members of parliament', 'pratinidhi sabha sadasya', 'party list members', 'samanupatik']],
  ['/elections/local-2022/mayors-and-chairs', 'Mayors and chairs elected in 2022', 'All 1,506 mayors, deputy mayors, chairs and vice chairs, by party and district, with a CSV', ['mayor list', 'list of mayors', 'meyar', 'upameyar', 'deputy mayor', 'adhyaksha', 'upadhyaksha', 'vice chair', 'gaunpalika adhyaksha', 'nagarpalika pramukh']],
  ['/offices', 'Who holds office', 'MPs, mayors, chairs, deputies and ward chairs, each office with a page', ['mp', 'sansad', 'mayor', 'meyar', 'ward chair', 'wada adhyaksha', 'ward adhyaksha', 'representative', 'elected', 'officials', 'office holder']],
  ['/elections/provincial-2022', 'Provincial assembly elections 2022', 'The member elected directly in each of the 330 provincial constituencies, with every candidate', ['pradesh sabha', 'provincial assembly', 'provincial election', 'pradesh sabha sadasya', 'state assembly', 'mla', '2079 election', 'province results']],
  ['/elections/local-2022', 'Local elections 2022', 'Mayors and chairs of all 753 local levels', ['mayor', 'meyar', 'adhyaksha', 'chairman', 'ward chair', '2079 election', 'local election']],
  ['/names', 'Place names', 'English and Nepali names and spellings of places in Nepal', ['spelling', 'place names', 'gazetteer', 'nepali name', 'municipality names', 'palika names', 'district names', 'naam']],
  ['/data/map-layers', 'Download map layers', 'Boundaries, treks, peaks, hospitals as GeoJSON and CSV', ['geojson', 'shapefile', 'gis', 'download map', 'boundaries download', 'district boundaries', 'municipality boundaries', 'palika boundary', 'map data']],
  ['/coordinates-to-places', 'Coordinates to places', 'GPS points to province, district and local level', ['coordinates', 'gps', 'latitude', 'longitude', 'which municipality', 'which district', 'geocode', 'reverse geocode', 'palika']],
  ['/map-your-data', 'Put your data on the map', 'A table of figures by district as a map of Nepal to download', ['choropleth', 'district map', 'map maker', 'thematic map', 'research', 'csv', 'map my data']],
  ['/land-converter', 'Land converter', 'Ropani, aana, bigha and kattha to square feet and metres', ['ropani', 'aana', 'anna', 'paisa', 'daam', 'bigha', 'kattha', 'dhur', 'jagga', 'land area', 'square feet']],
  ['/embassies', 'Embassies and consulates', 'Every Nepali mission abroad, and help for workers', ['embassy', 'consulate', 'passport', 'dutabas']],
  ['/photos', 'Photos', 'Nepal in photos, with their photographers', ['gallery', 'pictures']],
  ['/news', 'News', 'Headlines from Nepali newsrooms', ['samachar', 'headlines']],
  ['/data/earthquakes/2015', 'The 2015 Gorkha earthquake', 'The 7.8 of 25 April 2015 and the year of shocks after it', ['2015 earthquake', 'gorkha earthquake', 'aftershocks', '2072 bhukampa', 'barpak']],
  ['/data/week', 'This week in numbers', 'How the dollar, gold, vegetables, air and earthquakes moved in seven days', ['this week', 'weekly', 'week', 'changes', 'trend']],
  ['/tools', 'Tools', 'Converters and calculators: currency, gold, dates, land, distances and more', ['tools', 'calculator', 'converter', 'upakaran']],
  ['/data', 'All datasets', 'Open data about Nepal, each with its source', ['open data', 'api', 'json']],
  ['/embed', 'Rates widget for your site', 'Today’s exchange rates and gold in a small box to paste into any page', ['embed', 'widget', 'iframe', 'for my website', 'blog', 'nepali date widget']],
  ['/data/sources', 'Sources and licences', 'Where the figures come from, and on what terms', ['source', 'licence', 'license', 'credits', 'attribution']],
  ['/diaspora', 'Diaspora', 'For Nepalis abroad: cities, missions and guides', ['abroad', 'bidesh', 'nrn']],
];

function build(): SiteEntry[] {
  const out: SiteEntry[] = [];
  for (const [slug, title, description, also] of DATASETS) out.push({ title, description, type: 'dataset', href: `/data/${slug}`, also });
  for (const [href, title, description, also] of PAGES) out.push({ title, description, type: 'page', href, also });
  out.push(...currencyEntries());
  for (const p of PROVINCE_LIST) out.push({ title: `${p.name} Province`, description: `${p.districts.length} districts; capital ${p.capital}`, type: 'province', href: `/province/${p.slug}`, also: [p.name, p.capital] });
  for (const d of DISTRICTS) {
    out.push({ title: `${d.name} district`, description: `${d.province} Province, ${d.localLevels.length} local levels`, type: 'district', href: `/district/${d.slug}`, also: [d.name, ...(ALSO_WRITTEN[d.slug] ?? []), ...d.localLevels.map((l) => l.name)] });
  }
  for (const c of NEPAL_CITIES) out.push({ title: c.name, description: 'Weather, map and nearby treks', type: 'city', href: `/city/${c.slug}` });
  for (const c of DIASPORA_CITIES) out.push({ title: c.name, description: `For Nepalis in ${c.name}, ${c.country}`, type: 'city', href: `/city/${c.slug}`, also: [c.country] });
  for (const t of TREKS) out.push({ title: t.name, description: `Trek, ${t.lengthKm} km${t.districts.length ? `, in ${t.districts.slice(0, 3).join(', ')}` : ''}`, type: 'trek', href: `/treks/${t.slug}` });
  for (const f of FESTIVALS) out.push({ title: f.name, description: f.blurb, type: 'festival', href: `/festival/${f.slug}`, also: [f.nepaliName, ...f.keywords] });
  for (const h of HOSPITALS) out.push({ title: hospitalLabel(h), description: `Hospital in ${h.district} district, on the map`, type: 'hospital', href: hospitalMapHref(h), also: h.nameNe ? [h.nameNe] : undefined });
  return out;
}

/**
 * A page per currency. The title is the currency alone: with "to Nepali rupee" in every one, a
 * search for "nepali" or "rupee" would be seventeen currencies and nothing else.
 */
function currencyEntries(): SiteEntry[] {
  return CURRENCY_PAGES.map((c) => ({
    title: `${c.name[0].toUpperCase()}${c.name.slice(1)} (${c.iso3})`,
    description: 'To Nepali rupees: today\'s rate, round amounts and the rate day by day',
    type: 'dataset' as const,
    href: `/data/forex/${c.slug}`,
    also: [c.iso3, c.plural, CURRENCY_NE[c.iso3] ?? c.name, ...(CURRENCY_ALSO[c.iso3] ?? [])],
    low: true,
  }));
}

const MONEY_NOISE = new Set(['to', 'in', 'into', 'npr', 'nrs', 'rs', 'nepali', 'nepalese', 'rupee', 'rupees', 'rate', 'rates', 'today', 'convert', 'price', 'exchange', 'ko', 'bhau', 'dar']);

/**
 * "100 usd to npr", "qatar riyal rate today" → "usd", "qatar riyal": what is left of a question
 * about a rate once the amount and the words every such question has are taken away. Null when
 * the query has none of those words (it is not such a question) or nothing is left.
 */
export function moneyQuery(query: string): string | null {
  const words = searchKey(query).split(' ').filter(Boolean);
  const kept = words.filter((w) => !MONEY_NOISE.has(w) && !/^\d+$/.test(w));
  return kept.length > 0 && kept.length < words.length ? kept.join(' ') : null;
}

/** A question about the road between two towns we hold a distance for ("kathmandu to pokhara", "butwal to pokhara distance km"). */
export function roadQuery(query: string): SiteEntry | null {
  const all = searchKey(query).split(' ').filter(Boolean);
  const asked = all.some((w) => ['distance', 'far', 'km', 'kilometer', 'kilometre', 'kilometers', 'kilometres', 'duri'].includes(w));
  // "distance between X and Y", "how far is X from Y": the two towns either side of the joining word.
  const words = all
    .filter((w) => !['distance', 'km', 'by', 'road', 'how', 'far', 'is', 'it', 'between', 'the', 'kilometer', 'kilometre', 'kilometers', 'kilometres', 'duri'].includes(w))
    .map((w) => (w === 'and' || w === 'from' ? 'to' : w));
  const pair = parsePairSlug(words.join('-'));
  const path = pair ? pairPath(pair[0], pair[1]) : null;
  const km = pair ? roadKm(pair[0], pair[1]) : null;
  if (!pair || !path) {
    // Two towns we know and a word that asks how far, but no page for the pair: the page that explains which pairs there are.
    return pair && asked ? { title: 'Road distances', description: `No figure is held for ${townName(pair[0])} and ${townName(pair[1])}: see which pairs there are`, type: 'page', href: '/distance' } : null;
  }
  return { title: `${townName(pair[0])} to ${townName(pair[1])} by road`, description: km != null ? `About ${km.toLocaleString('en-US')} km, with the road on a map` : 'No road distance: why, and how far in a straight line', type: 'page', href: path };
}

let cached: SiteEntry[] | null = null;
export function siteEntries(): SiteEntry[] {
  return (cached ??= build());
}

/** The pages of the site that match a query, best first. */
export function searchSite(query: string, limit = 12): SiteEntry[] {
  const hits = matchEntries(siteEntries(), query, limit);
  // "pokhara to kathmandu distance": the page for that road, first.
  const road = roadQuery(query);
  if (road) return [road, ...hits.filter((h) => h.href !== road.href)].slice(0, limit);
  // A question about a rate also finds the currency it names, first.
  const money = moneyQuery(query);
  const currencies = money ? matchEntries(currencyEntries(), money, 3) : [];
  if (currencies.length === 0) return hits;
  const seen = new Set(currencies.map((c) => c.href));
  return [...currencies, ...hits.filter((h) => !seen.has(h.href))].slice(0, limit);
}
