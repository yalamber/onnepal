/**
 * Every source the site rests on, in one list: for /data/sources. Datasets
 * with a page take their source and licence from `DATASET_SOURCES`, so the
 * two cannot drift; this adds how often each is refreshed and the one thing
 * a reader should bear in mind. The rest (the map, reference pages, things
 * worked out here) are listed in full here.
 */
import { DATASET_SOURCES, type DatasetSource } from '@/lib/open-data';

export interface SourceRow {
  /** What it is, as the site calls it. */
  what: string;
  /** Where on the site it is used. */
  href: string;
  source: string;
  sourceUrl: string;
  licence: string;
  licenceUrl?: string;
  /** How often the site looks again. */
  fresh: string;
  /** What kind of thing it is, and its limit. */
  mind: string;
}

const dataset = (slug: string, what: string, fresh: string, mind: string): SourceRow => {
  const s: DatasetSource = DATASET_SOURCES[slug];
  return { what, href: `/data/${slug}`, source: s.name, sourceUrl: s.url, licence: s.license, licenceUrl: s.licenseUrl, fresh, mind };
};

export const DATA_SOURCES: SourceRow[] = [
  dataset('forex', 'Exchange rates', 'Every 20 minutes; the bank sets one rate a day', 'Reference rates the central bank publishes; a bank or money changer will give a different one.'),
  dataset('gold', 'Gold and silver', 'Every 20 minutes; one rate a day', 'The price the dealers\' federation sets for the day, not a shop\'s price.'),
  dataset('vegetables', 'Vegetable prices', 'Every 20 minutes; the market publishes daily', 'Wholesale prices at Kalimati market in Kathmandu, not shop prices.'),
  dataset('fuel', 'Fuel prices', 'Every six hours', 'Nepal Oil Corporation\'s retail prices by depot.'),
  dataset('air', 'Air quality', 'Hourly', 'A model\'s estimate for each town, not a reading from a monitor there.'),
  dataset('weather', 'Weather', 'Hourly', 'A model forecast, not an official forecast or warning.'),
  dataset('earthquakes', 'Earthquakes', 'Every 20 minutes; the list since 1900 weekly', 'Magnitudes are revised as events are reviewed. The early record is incomplete.'),
  dataset('fires', 'Fire hotspots', 'Every three hours', 'Heat seen by satellite; not every hotspot is a wildfire.'),
  dataset('rivers', 'River flow', 'Every six hours', 'A flood model\'s simulated flow, not gauge readings or flood warnings.'),
  dataset('economy', 'Economy', 'Weekly', 'Annual figures; the latest year is often an estimate and is revised.'),
  dataset('neighbours', 'Nepal and its neighbours', 'Weekly', 'The latest year the World Bank has for each country, so a column can mix years; the latest are often estimates. The choice of countries is OnNepal\'s.'),
  dataset('society', 'Health, schools, land', 'Weekly', 'Annual figures, several of them estimates modelled by UN agencies.'),
  dataset('tourism', 'Tourist arrivals', 'When a new edition or monthly release is published', 'Arrivals, not people; Indian visitors who come by land are mostly not counted. The latest months are preliminary.'),
  dataset('schools', 'Schools and students', 'When a new Flash report is published', 'What schools report at the start of the school year; one year is missing and districts are from 2021/22.'),
  dataset('population', 'Population by district', 'When a new year is published', 'A projection, not census counts: for the country as a whole it runs about 6% above the 2021 census.'),
  dataset('hospitals', 'Hospitals', 'When the map data is rebuilt', 'Hospitals as mapped and named by volunteers: not a register.'),
];

export const OTHER_SOURCES: SourceRow[] = [
  { what: 'Election results: House of Representatives 2026 and local elections 2022', href: '/elections', source: 'Election Commission of Nepal (result.election.gov.np; party-list seats from its notice of 28 Falgun 2082)', sourceUrl: 'https://result.election.gov.np', licence: 'Government-published results, attributed (no licence is stated)', fresh: 'Fixed: each election once its results are final', mind: 'Names as the Commission writes them; it gives 2026 names in Nepali only, so their Latin spelling is OnNepal’s. Dates of birth, addresses and family names it publishes are left out.' },
  { what: 'Constituency outlines (the map\u2019s House layer)', href: '/map', source: 'OnNepal, from the Election Commission\u2019s constituency delimitation notice (2074), Local Boundaries outlines and OpenStreetMap ward boundaries', sourceUrl: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0 (OpenStreetMap wards); MIT (Local Boundaries); the notice is attributed', fresh: 'Fixed: rebuilt if the constituencies are redrawn', mind: 'Built by OnNepal: where a local level is split between constituencies, its wards are OpenStreetMap\u2019s, moved about 250 m onto the official outline. Protected areas outside every local level go to the constituency they border longest.' },
  { what: 'Members of the House of Representatives (party-list members; the daily check of who holds office)', href: '/offices', source: 'Federal Parliament Secretariat, list of members (hr.parliament.gov.np)', sourceUrl: 'https://hr.parliament.gov.np/np/members', licence: 'Government-published list, attributed (the site says all rights reserved; names, party and seat only, used by the owner’s decision)', fresh: 'Checked daily; saved when the list changes', mind: 'Only name, party, seat and role are kept: the list also carries dates of birth and photos, which are not. A difference from the recorded holders is a flag for an admin, never a change by itself.' },
  { what: 'News links on candidates’ pages', href: '/elections', source: 'Sent by members, checked by OnNepal; each links to its publisher', sourceUrl: 'https://onnepal.com/elections', licence: 'Headlines and links only; the reports belong to their publishers', fresh: 'When members send them', mind: 'The headline and summary are the publisher’s or the member’s, not OnNepal’s.' },
  { what: 'Base map', href: '/map', source: 'OpenStreetMap contributors, drawn with Protomaps styles', sourceUrl: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0', licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/', fresh: 'When the map is rebuilt', mind: 'Mapped by volunteers; detail varies from place to place.' },
  { what: 'Provinces, districts, local levels and protected areas', href: '/districts', source: 'Open Knowledge Nepal, after the Survey Department', sourceUrl: 'https://github.com/openknowledgenp/localboundaries', licence: 'MIT', licenceUrl: 'https://github.com/openknowledgenp/localboundaries/blob/master/LICENSE', fresh: 'Fixed', mind: 'Nepal\'s official 2020 map. Areas worked out from these shapes differ from official tables in a few districts.' },
  { what: 'Treks, peaks, health facilities, petrol pumps, banks, pharmacies, police, bus parks and airports', href: '/treks', source: 'OpenStreetMap contributors', sourceUrl: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0', licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/', fresh: 'When the map is rebuilt', mind: 'Not a complete list of any of them. A few treks OpenStreetMap has no route for were traced by OnNepal along its paths, and say so.' },
  { what: 'Road distances between towns', href: '/distance', source: 'OpenStreetMap contributors; routes worked out with the OSRM routing engine', sourceUrl: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0', licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/', fresh: 'When the table is rebuilt', mind: 'A routing engine\'s route over roads mapped by volunteers, not an official figure. No driving times: the engine\'s are wrong for hill roads.' },
  { what: 'Terrain, heights and elevation profiles', href: '/map', source: 'Mapzen terrain tiles on AWS Open Data', sourceUrl: 'https://registry.opendata.aws/terrain-tiles/', licence: 'Open, attributed (several sources)', licenceUrl: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', fresh: 'Fixed', mind: 'A terrain model, not surveyed heights: least exact on steep ground.' },
  { what: 'Daily satellite picture', href: '/map', source: 'NASA EOSDIS Global Imagery Browse Services (GIBS)', sourceUrl: 'https://earthdata.nasa.gov/gibs', licence: 'NASA open data, acknowledged', fresh: 'Daily', mind: 'Yesterday\'s pass; cloud often covers the hills.' },
  { what: 'Recent rain on the map (satellite estimate)', href: '/map', source: 'NASA GPM IMERG (early run), through NASA GIBS', sourceUrl: 'https://gpm.nasa.gov/data/imerg', licence: 'NASA open data, acknowledged', fresh: 'Every half hour, a few hours behind', mind: 'An estimate for cells about 10 km across, weakest over the high mountains; not a forecast or a warning.' },
  { what: 'Photos on trek and town pages', href: '/photos', source: 'Wikimedia Commons, each photographer named', sourceUrl: 'https://commons.wikimedia.org', licence: 'CC BY, CC BY-SA, CC0 or public domain, stated under each photo', fresh: 'Checked now and then', mind: 'Resized and cropped.' },
  { what: 'Treks and photos shared by members', href: '/photos', source: 'Members of OnNepal, each credited by display name', sourceUrl: '/photos', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/', fresh: 'As each is published, after review', mind: 'A member\'s own recording or photo, not verified by OnNepal.' },
  { what: 'Cover photos on voices', href: '/voices', source: 'Unsplash, each photographer credited on the article', sourceUrl: 'https://unsplash.com', licence: 'Unsplash licence: free to use, but not an open licence', licenceUrl: 'https://unsplash.com/license', fresh: 'Fixed', mind: 'Not open data. The articles themselves belong to their authors.' },
  { what: 'Cover photos on voices (from Commons)', href: '/voices', source: 'Wikimedia Commons, each photographer and licence credited on the article', sourceUrl: 'https://commons.wikimedia.org', licence: 'CC BY, CC BY-SA, CC0 or public domain, per photo', licenceUrl: 'https://commons.wikimedia.org/wiki/Commons:Licensing', fresh: 'Fixed', mind: 'Chosen by hand for the article; resized and cropped. The articles themselves belong to their authors.' },
  { what: 'Headlines', href: '/news', source: 'News publishers\' own feeds', sourceUrl: '/news', licence: 'Not open data: a headline, a short excerpt and a link to the publisher', fresh: 'Every 20 minutes', mind: 'The articles are the publishers\'; only the headline and a short excerpt are shown.' },
  { what: 'Embassies and consulates', href: '/embassies', source: 'Each mission\'s own website', sourceUrl: '/embassies', licence: 'Published contact details, with the date they were read', fresh: 'Every few months, by hand', mind: 'Confirm with the mission before travelling.' },
  { what: 'Help for Nepali workers abroad', href: '/embassies', source: 'Foreign Employment Board, Department of Foreign Employment and Department of Consular Services', sourceUrl: '/embassies', licence: 'Published contact details', fresh: 'By hand', mind: 'Confirm on the offices\' own websites.' },
  { what: 'Festival dates', href: '/festivals', source: 'The year\'s published calendar (Hamro Patro\'s month pages), read into a table kept by hand', sourceUrl: '/festivals', licence: 'Dates only; the table is OnNepal\'s own', fresh: 'Each April', mind: 'Dates are for one Bikram Sambat year. Only days the calendar confirms are given.' },
  { what: 'Public holidays', href: '/holidays', source: 'Nepal Gazette: notice of the Ministry of Home Affairs', sourceUrl: 'https://moha.gov.np/page/government-and-public-holidays-in-2083', licence: 'Government notice; the dates and names are facts', fresh: 'Once a year, when the new notice is published', mind: 'The holidays for government offices and public bodies; a private employer\'s can differ, and a later notice can add or move one. Some are named without a date.' },
  { what: 'Places to see', href: '/sights', source: 'Wikidata', sourceUrl: 'https://www.wikidata.org', licence: 'CC0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', fresh: 'When the list is rebuilt, by hand', mind: 'Only places Wikidata classes as one of the listed kinds, with a position there and an article in English Wikipedia: not a complete list. Each position is compared with the article\'s; a few are approximate. The World Heritage sites are as UNESCO lists them.' },
  { what: 'Festival places on the map', href: '/festivals', source: 'Wikidata, for the coordinates', sourceUrl: 'https://www.wikidata.org', licence: 'CC0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', fresh: 'Checked by hand', mind: 'A main place to see each festival, never the only one.' },
  { what: 'Sunrise, sunset and the moon', href: '/sun', source: 'Worked out on OnNepal from published formulas (NOAA for the sun, Meeus for the moon)', sourceUrl: '/', licence: 'Nothing fetched', fresh: 'Each day', mind: 'For a level horizon; hills make the sun show later and set earlier.' },
  { what: 'Land-unit converter', href: '/land-converter', source: 'Worked out on OnNepal from the units\' customary sizes in feet (a ropani is 74 feet square; a bigha 72,900 square feet)', sourceUrl: '/land-converter', licence: 'Nothing fetched', fresh: 'Fixed', mind: 'Metric figures in common use are rounded and differ in the last digit. For a sale, the land ownership certificate is what counts.' },
  { what: 'Nepali calendar and date converter', href: '/calendar', source: 'The table of Bikram Sambat month lengths in nepali-date-converter, checked against the published calendar', sourceUrl: 'https://github.com/subeshb1/Nepali-Date', licence: 'MIT', fresh: 'Each April', mind: 'Month lengths are published a year at a time: dates in years not yet published can move by a day, and say so.' },
];
