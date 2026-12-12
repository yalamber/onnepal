/**
 * Where a festival is best known for being held: the places the map's
 * "What's on" layer pins and the festival pages name.
 *
 * Rules:
 *  - Only a place the festival is widely known for (the chariot square, the
 *    temple, the parade ground). A festival kept in every home and town
 *    (Dashain, Tihar, the new year) has no entry, and so no pin.
 *  - These are "a main place to see it", never the only one, and the pages say so.
 *  - Coordinates are Wikidata's (CC0) for the item named in `wikidata`, read on
 *    PLACES_CHECKED. `npx --yes tsx scripts/check-festival-places.ts` rereads them
 *    and lists any that moved; a place used by two festivals has one set of coordinates.
 */

export interface FestivalPlace {
  /** Shown on the map and the festival page, in English. */
  name: string;
  lat: number;
  lon: number;
  /** The Wikidata item the coordinates were read from. */
  wikidata: string;
}

export const PLACES_CHECKED = '2026-12-12';

const TUNDIKHEL: FestivalPlace = { name: 'Tundikhel, Kathmandu', lat: 27.702, lon: 85.3152, wikidata: 'Q7852888' };
const BASANTAPUR: FestivalPlace = { name: 'Kathmandu Durbar Square (Basantapur)', lat: 27.70407, lon: 85.30708, wikidata: 'Q6122177' };
const BHAKTAPUR_DURBAR: FestivalPlace = { name: 'Bhaktapur Durbar Square', lat: 27.67218, lon: 85.42845, wikidata: 'Q4900869' };
const PASHUPATINATH: FestivalPlace = { name: 'Pashupatinath Temple, Kathmandu', lat: 27.7105, lon: 85.34865, wikidata: 'Q380384' };
const PATAN_DURBAR: FestivalPlace = { name: 'Patan Durbar Square', lat: 27.67307, lon: 85.32571, wikidata: 'Q7144236' };

export const FESTIVAL_PLACES: Record<string, FestivalPlace[]> = {
  'buddha-jayanti': [{ name: 'Lumbini', lat: 27.4814, lon: 83.27583, wikidata: 'Q9213' }],
  'janai-purnima': [
    { name: 'Gosaikunda lake', lat: 28.08275, lon: 85.41361, wikidata: 'Q2565308' },
    { name: 'Kumbheshwar Temple, Patan', lat: 27.6767, lon: 85.3258, wikidata: 'Q18344056' },
  ],
  'gai-jatra': [BASANTAPUR, BHAKTAPUR_DURBAR],
  // Krishna Mandir stands in the square.
  'krishna-janmashtami': [PATAN_DURBAR],
  teej: [PASHUPATINATH],
  'indra-jatra': [BASANTAPUR],
  // The ponds beside the temple are where the offerings are made.
  chhath: [{ name: 'Janakpur, by Janaki Mandir', lat: 26.7304, lon: 85.9257, wikidata: 'Q3161830' }],
  'tamu-lhosar': [TUNDIKHEL],
  'maghe-sankranti': [{ name: 'Devghat', lat: 27.73917, lon: 84.42528, wikidata: 'Q3426547' }],
  'sonam-lhosar': [TUNDIKHEL],
  'gyalpo-lhosar': [{ name: 'Boudhanath, Kathmandu', lat: 27.72139, lon: 85.36194, wikidata: 'Q889902' }],
  'maha-shivaratri': [PASHUPATINATH],
  holi: [BASANTAPUR],
  'ghode-jatra': [TUNDIKHEL],
  // The chariot is pulled from Taumadhi Square, under the temple.
  'bisket-jatra': [{ name: 'Nyatapola Temple, Bhaktapur', lat: 27.6714, lon: 85.4293, wikidata: 'Q1513892' }],
};

export function festivalPlaces(slug: string): FestivalPlace[] {
  return Object.hasOwn(FESTIVAL_PLACES, slug) ? FESTIVAL_PLACES[slug] : [];
}

/**
 * The map opened on a place. `withLayer` turns "What's on" on, for a festival the layer is
 * showing (on now or coming up): its pin is then there. For any other the map just opens on the place.
 */
export function mapLinkFor(p: { lat: number; lon: number }, withLayer: boolean): string {
  return `/map#map=15/${p.lat.toFixed(5)}/${p.lon.toFixed(5)}/0/0&b=streets${withLayer ? '&o=whatson' : ''}`;
}
