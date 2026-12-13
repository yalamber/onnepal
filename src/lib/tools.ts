/** The site's converters and calculators, in one list: for the data page and the homepage panel. */
export interface Tool { href: string; title: string; blurb: string }

export const TOOLS: Tool[] = [
  { href: '/data/forex#convert', title: 'Currency converter', blurb: 'Any currency Nepal Rastra Bank quotes to rupees and back, at today’s reference rates.' },
  { href: '/data/gold#by-weight', title: 'Gold and silver by weight', blurb: 'The price of any weight in grams, tola or lal, at the day’s rate.' },
  { href: '/date-converter', title: 'Date converter', blurb: 'Nepali dates (BS) to English dates (AD) and back.' },
  { href: '/date-converter#age-form', title: 'Age calculator', blurb: 'Age from a date of birth, by the Nepali calendar and the English one.' },
  { href: '/distance', title: 'Road distances', blurb: 'Kilometres by road between towns, with the road drawn on a map.' },
  { href: '/embed', title: 'Widgets for your site', blurb: 'Today’s exchange rates and gold, or the Nepali date, in a small box to paste into any page.' },
  { href: '/sun', title: 'Sunrise, sunset and full moons', blurb: 'A year of sunrise and sunset for any town, and every new and full moon in Nepal time.' },
  { href: '/number-in-words', title: 'Number in words', blurb: 'An amount in Nepali and English words, in lakh and crore, as on a cheque.' },
  { href: '/names', title: 'Place names', blurb: 'Any spelling of a district, municipality or town, in English or Nepali, to the name the official maps use.' },
  { href: '/data/map-layers', title: 'Download map layers', blurb: 'Boundaries, treks, peaks, hospitals and more as GeoJSON and CSV, each with its licence and a citation.' },
  { href: '/coordinates-to-places', title: 'Coordinates to places', blurb: 'GPS points to province, district and local level, with the nearest town and, if asked, the height.' },
  { href: '/map-your-data', title: 'Put your data on the map', blurb: 'A table of figures by district becomes a map of Nepal to download, whatever the spelling of the names.' },
  { href: '/land-converter', title: 'Land converter', blurb: 'Ropani, aana, bigha and kattha to square feet and metres.' },
];
