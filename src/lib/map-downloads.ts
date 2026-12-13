/**
 * The map's layers as files to download (/data/map-layers): each with what it holds, where it comes from,
 * its licence, notes that must travel with it, and a citation. The files are written by
 * `npx --yes tsx scripts/map/build-downloads.ts` into public/map-assets/downloads/, with their counts and
 * sizes in `map-downloads.json` beside this file; this module is the catalogue both read. Pure.
 *
 * Every file carries its source, licence and notes inside it (GeoJSON: members of the collection; CSV: the
 * opening rows, as /api/data/<slug>.csv does), because several licences ask that they go with every copy:
 * ODbL for what comes from OpenStreetMap, the MIT notice for the boundaries, CC BY for UNFPA's figures.
 */

export type LayerFormat = 'geojson' | 'csv';

export interface DownloadLayer {
  key: string;
  title: string;
  /** The title a citation gives it: "Districts of Nepal, with people". */
  citeTitle: string;
  what: string;
  source: string;
  sourceUrl: string;
  licence: string;
  licenceUrl: string;
  /** The credit a user must give, as the licence asks. */
  attribution: string;
  /** What to bear in mind, said in the file too. */
  notes: string;
  formats: LayerFormat[];
  /** The map layer it is drawn as, for a link from the map. */
  mapLayer?: string;
}

const ODBL = { licence: 'Open Database License (ODbL) 1.0', licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/' };
const OSM = { source: 'OpenStreetMap contributors, extracted by OnNepal', sourceUrl: 'https://www.openstreetmap.org/copyright' };
const OSM_CREDIT = '© OpenStreetMap contributors (ODbL 1.0). If you publish a database made from this one, it must be offered under the ODbL too.';
const BOUNDARY = {
  source: 'Open Knowledge Nepal, Local Boundaries, after the Survey Department (official 2020 map); simplified by OnNepal',
  sourceUrl: 'https://github.com/openknowledgenp/localboundaries',
  licence: 'MIT License',
  licenceUrl: 'https://github.com/openknowledgenp/localboundaries/blob/master/LICENSE',
  attribution: 'Boundaries: Open Knowledge Nepal, Local Boundaries (MIT License, Copyright (c) 2015 Camille Diez). Keep the copyright and permission notice with every copy.',
};

/** The MIT notice the boundaries come under, to go inside every copy. */
export const MIT_NOTICE = `The MIT License (MIT)

Copyright (c) 2015 Camille Diez

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

export const DOWNLOAD_LAYERS: DownloadLayer[] = [
  {
    key: 'provinces', title: 'Provinces', citeTitle: 'Provinces of Nepal', mapLayer: 'provinces',
    what: 'The seven provinces, as outlines.',
    ...BOUNDARY,
    notes: 'Simplified for drawing (to about 300 m): fine for maps of the country, not for measuring.',
    formats: ['geojson'],
  },
  {
    key: 'districts', title: 'Districts, with people', citeTitle: 'Districts of Nepal, with people', mapLayer: 'districts',
    what: 'The 77 districts as outlines, each with its province, people (UNFPA projection), area and people per km².',
    ...BOUNDARY,
    source: `${BOUNDARY.source}; people: UNFPA, Common Operational Dataset on Population Statistics for Nepal (https://data.humdata.org/dataset/cod-ps-npl)`,
    licence: 'MIT License (boundaries); CC BY 3.0 IGO (people)',
    attribution: `${BOUNDARY.attribution} People: UNFPA, COD-PS for Nepal, via the Humanitarian Data Exchange (CC BY 3.0 IGO, https://creativecommons.org/licenses/by/3.0/igo/); changed by OnNepal (areas measured from these outlines).`,
    notes: 'Outlines simplified to about 100 m. People are UNFPA\'s projection, not census counts: modelled from the 2001 and 2011 censuses, they run about 6% above the 2021 census nationally. Areas are measured by OnNepal from these outlines and differ from official tables by over 10% in a few districts.',
    formats: ['geojson', 'csv'],
  },
  {
    key: 'local-levels', title: 'Local levels', citeTitle: 'Local levels of Nepal', mapLayer: 'locallevels',
    what: 'The 753 municipalities and rural municipalities, with their type, district and province.',
    ...BOUNDARY,
    notes: 'Simplified to about 30 m: points near a boundary should be checked against the official map. Two local levels are in two pieces (Bansagadhi in Bardiya, Binayee Tribeni in Nawalparasi East), each one feature of two parts. The data leaves a hole in Lumbini Sanskritik around the sacred garden.',
    formats: ['geojson', 'csv'],
  },
  {
    key: 'treks', title: 'Trekking routes', citeTitle: 'Trekking routes of Nepal', mapLayer: 'treks',
    what: 'The trekking routes with a page on OnNepal, as lines, each with its length, highest and lowest point, climb and the districts it crosses.',
    ...OSM, ...ODBL,
    attribution: `${OSM_CREDIT} Heights: Mapzen terrain tiles on the AWS Registry of Open Data (https://registry.opendata.aws/terrain-tiles/), whose sources ask for credit: https://github.com/tilezen/joerd/blob/master/docs/attribution.md`,
    notes: 'Routes as mapped in OpenStreetMap; a few with no route there were traced by OnNepal along OpenStreetMap paths, and say so (traced = yes). Heights are from Mapzen terrain tiles, about 30 m across. A route as mapped is not a promise that the path is open or safe.',
    formats: ['geojson', 'csv'],
  },
  {
    key: 'peaks', title: 'Peaks', citeTitle: 'Peaks of Nepal', mapLayer: 'peaks',
    what: 'Peaks as mapped, with their height where one is given. Most have no name in OpenStreetMap.',
    ...OSM, ...ODBL, attribution: OSM_CREDIT,
    notes: 'Heights are those typed into OpenStreetMap, unchecked. Summits on the international border are missing from the extract (Kangchenjunga among them).',
    formats: ['geojson', 'csv'],
  },
  {
    key: 'health', title: 'Hospitals, clinics and health posts', citeTitle: 'Hospitals, clinics and health posts of Nepal', mapLayer: 'health',
    what: 'Health facilities, each as a hospital or a clinic or health post.',
    ...OSM, ...ODBL, attribution: OSM_CREDIT,
    notes: 'A place is a hospital here only if OpenStreetMap tags it as one and, as well, its name says hospital (in English, Nepali or romanised Nepali) or names a known teaching or specialist hospital, and does not say health post, clinic or medical hall; everything else, unnamed places included, is a clinic or health post. Places mapped twice under one name within about 300 m are kept once. Not a register: places are missing.',
    formats: ['geojson', 'csv'],
  },
  {
    key: 'essentials', title: 'Petrol pumps, banks, cash machines, pharmacies, police, bus parks and airports', citeTitle: 'Petrol pumps, banks, cash machines, pharmacies, police, bus parks and airports in Nepal', mapLayer: 'fuel',
    what: 'Everyday places, each with its type.',
    ...OSM, ...ODBL, attribution: OSM_CREDIT,
    notes: 'As mapped in OpenStreetMap: not a complete list. Airports include strips no longer in use, with nothing in the data to say so.',
    formats: ['geojson', 'csv'],
  },
  {
    key: 'sights', title: 'Places to see', citeTitle: 'Places to see in Nepal', mapLayer: 'sights',
    what: 'Temples, stupas, monasteries, palaces, forts, museums, lakes, waterfalls and caves that have an article in English Wikipedia, each with its Wikidata item.',
    source: 'Wikidata, checked by OnNepal against each place\'s Wikipedia article', sourceUrl: 'https://www.wikidata.org',
    licence: 'CC0 1.0 (Wikidata); a few positions from OpenStreetMap, ODbL 1.0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    attribution: 'Wikidata (CC0). Positions marked position_source = OpenStreetMap: © OpenStreetMap contributors (ODbL 1.0).',
    notes: 'Not a complete list of anything: a known place can be missing because Wikidata classes it otherwise. Positions held only to about a kilometre are marked rough = yes. Places whose Wikidata position disagreed with their article by more than 2 km were left out, unless OnNepal corrected the position by hand: those say where the position comes from (position_source).',
    formats: ['geojson', 'csv'],
  },
];

/** Files and counts written by the build script. */
export interface DownloadManifest {
  built: string;
  files: Record<string, { features: number; bytes: Partial<Record<LayerFormat, number>> }>;
}

export const downloadPath = (key: string, f: LayerFormat) => `/map-assets/downloads/${key}.${f}`;

/** "1.2 MB", "340 KB". */
export function fileSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

/**
 * A citation for a layer, in the author (year). Title [Data set]. Publisher. URL form most style guides
 * accept, with the source and its licence, and the day it was read.
 */
export function citation(layer: DownloadLayer, built: string, accessed: string): string {
  const year = built.slice(0, 4);
  const from = layer.source.replace(/, extracted by OnNepal$/, '');
  return `OnNepal (${year}). ${layer.citeTitle} [Data set]. Data from ${from}. ${layer.licence}. `
    + `https://onnepal.com/data/map-layers#${layer.key} (built ${longDate(built)}; accessed ${longDate(accessed)}).`;
}

/** The about rows a CSV opens with, always six, then a blank line: skip the first seven lines to read the table. */
export const CSV_ABOUT_LINES = 7;
export function aboutRows(layer: DownloadLayer, built: string): string[][] {
  return [
    ['about', `${layer.title} of Nepal, from OnNepal (https://onnepal.com/data/map-layers), built ${built}`],
    ['source', `${layer.source} (${layer.sourceUrl})`],
    ['licence', `${layer.licence} (${layer.licenceUrl})`],
    ['credit', layer.attribution],
    ['bear in mind', layer.notes],
    // Always six rows before the blank line, so every file skips the same number.
    ['licence text', layer.licence.startsWith('MIT') ? MIT_NOTICE.replace(/\n+/g, ' ') : `See ${layer.licenceUrl}`],
    [],
  ];
}
