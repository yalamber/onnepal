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
  dataset('forex', 'Exchange rates', 'Hourly; the bank sets one rate a day', 'Reference rates the central bank publishes; a bank or money changer will give a different one.'),
  dataset('gold', 'Gold and silver', 'Hourly; one rate a day', 'The trade body\'s price per tola; shops add making charges.'),
  dataset('vegetables', 'Vegetable prices', 'Every six hours; the market publishes daily', 'Wholesale prices at Kalimati market in Kathmandu, not shop prices.'),
  dataset('fuel', 'Fuel prices', 'Every six hours', 'Nepal Oil Corporation\'s retail prices by depot.'),
  dataset('air', 'Air quality', 'Hourly', 'A model\'s estimate for each town, not a reading from a monitor there.'),
  dataset('weather', 'Weather', 'Hourly', 'A model forecast, not an official forecast or warning.'),
  dataset('earthquakes', 'Earthquakes', 'Hourly; the list since 1900 weekly', 'Magnitudes are revised as events are reviewed. The early record is incomplete.'),
  dataset('fires', 'Fire hotspots', 'Every three hours', 'Heat seen by satellite; not every hotspot is a wildfire.'),
  dataset('rivers', 'River flow', 'Every six hours', 'A flood model\'s simulated flow, not gauge readings or flood warnings.'),
  dataset('economy', 'Economy', 'Weekly', 'Annual figures; the latest year is often an estimate and is revised.'),
  dataset('society', 'Health, schools, land', 'Weekly', 'Annual figures, several of them estimates modelled by UN agencies.'),
  dataset('population', 'Population by district', 'When a new year is published', 'A projection that runs about 6% above the 2021 census, not census counts.'),
  dataset('hospitals', 'Hospitals', 'When the map data is rebuilt', 'Hospitals as mapped and named by volunteers: not a register.'),
];

export const OTHER_SOURCES: SourceRow[] = [
  { what: 'Base map', href: '/map', source: 'OpenStreetMap contributors, drawn with Protomaps styles', sourceUrl: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0', licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/', fresh: 'When the map is rebuilt', mind: 'Mapped by volunteers; detail varies from place to place.' },
  { what: 'Provinces, districts and local levels', href: '/districts', source: 'Open Knowledge Nepal, after the Survey Department', sourceUrl: 'https://github.com/openknowledgenp/localboundaries', licence: 'MIT', licenceUrl: 'https://github.com/openknowledgenp/localboundaries/blob/master/LICENSE', fresh: 'Fixed', mind: 'Nepal\'s official 2020 map. Areas worked out from these shapes differ from official tables in a few districts.' },
  { what: 'Treks, peaks, health facilities, petrol pumps, banks, pharmacies, police, bus parks and airports', href: '/treks', source: 'OpenStreetMap contributors', sourceUrl: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0', licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/', fresh: 'When the map is rebuilt', mind: 'Not a complete list of any of them. A few treks OpenStreetMap has no route for were traced by OnNepal along its paths, and say so.' },
  { what: 'Terrain, heights and elevation profiles', href: '/map', source: 'Mapzen terrain tiles on AWS Open Data', sourceUrl: 'https://registry.opendata.aws/terrain-tiles/', licence: 'Open, attributed (several sources)', licenceUrl: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', fresh: 'Fixed', mind: 'A terrain model, not surveyed heights: least exact on steep ground.' },
  { what: 'Daily satellite picture', href: '/map', source: 'NASA EOSDIS Global Imagery Browse Services (GIBS)', sourceUrl: 'https://earthdata.nasa.gov/gibs', licence: 'NASA open data, acknowledged', fresh: 'Daily', mind: 'Yesterday\'s pass; cloud often covers the hills.' },
  { what: 'Photos on trek and town pages', href: '/photos', source: 'Wikimedia Commons, each photographer named', sourceUrl: 'https://commons.wikimedia.org', licence: 'CC BY, CC BY-SA, CC0 or public domain, stated under each photo', fresh: 'Checked now and then', mind: 'Resized and cropped. Members\' own photos are CC BY 4.0, published after review.' },
  { what: 'Headlines', href: '/news', source: 'Nepali newsrooms\' own feeds', sourceUrl: '/news', licence: 'Headlines only, each linked to its publisher', fresh: 'Every 20 minutes', mind: 'The articles are the publishers\'; nothing but the headline is shown.' },
  { what: 'Embassies and consulates', href: '/embassies', source: 'Each mission\'s own website', sourceUrl: '/embassies', licence: 'Published contact details, with the date they were read', fresh: 'Every few months, by hand', mind: 'Confirm with the mission before travelling.' },
  { what: 'Festival dates', href: '/festivals', source: 'A table kept by hand for the Bikram Sambat year', sourceUrl: '/festivals', licence: 'OnNepal\'s own', fresh: 'Each April', mind: 'Dates are for one Bikram Sambat year, read off that year\'s published calendar.' },
  { what: 'Sunrise, sunset and the moon', href: '/', source: 'Worked out on OnNepal from published formulas (NOAA for the sun, Meeus for the moon)', sourceUrl: '/', licence: 'Nothing fetched', fresh: 'Each day', mind: 'For a level horizon; hills make the sun show later and set earlier.' },
  { what: 'Nepali calendar and date converter', href: '/calendar', source: 'The table of Bikram Sambat month lengths in nepali-date-converter, checked against the published calendar', sourceUrl: 'https://github.com/subeshb1/Nepali-Date', licence: 'MIT', fresh: 'Each April', mind: 'Month lengths are published a year at a time: dates in years not yet published can move by a day, and say so.' },
];
