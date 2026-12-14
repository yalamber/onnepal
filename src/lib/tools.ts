/** The site's converters and calculators, in one list: for the tools menu, the data page and the homepage panel. */
export type ToolGroup = 'money' | 'dates' | 'maps' | 'numbers' | 'site';

export interface Tool { href: string; title: string; blurb: string; group: ToolGroup }

/** The menu's sections, in order. */
export const TOOL_GROUPS: { key: ToolGroup; title: string }[] = [
  { key: 'maps', title: 'Maps and places' },
  { key: 'money', title: 'Money' },
  { key: 'dates', title: 'Dates and time' },
  { key: 'numbers', title: 'Land and numbers' },
  { key: 'site', title: 'For your site' },
];

export const TOOLS: Tool[] = [
  { href: '/data/forex#convert', group: 'money', title: 'Currency converter', blurb: 'Any currency Nepal Rastra Bank quotes to rupees and back, at today’s reference rates.' },
  { href: '/data/gold#by-weight', group: 'money', title: 'Gold and silver by weight', blurb: 'The price of any weight in grams, tola or lal, at the day’s rate.' },
  { href: '/date-converter', group: 'dates', title: 'Date converter', blurb: 'Nepali dates (BS) to English dates (AD) and back.' },
  { href: '/date-converter#age-form', group: 'dates', title: 'Age calculator', blurb: 'Age from a date of birth, by the Nepali calendar and the English one.' },
  { href: '/distance', group: 'maps', title: 'Road distances', blurb: 'Kilometres by road between towns, with the road drawn on a map.' },
  { href: '/embed', group: 'site', title: 'Widgets for your site', blurb: 'Today’s exchange rates and gold, or the Nepali date, in a small box to paste into any page.' },
  { href: '/sun', group: 'dates', title: 'Sunrise, sunset and full moons', blurb: 'A year of sunrise and sunset for any town, and every new and full moon in Nepal time.' },
  { href: '/number-in-words', group: 'numbers', title: 'Number in words', blurb: 'An amount in Nepali and English words, in lakh and crore, as on a cheque.' },
  { href: '/names', group: 'maps', title: 'Place names', blurb: 'Any spelling of a district, municipality or town, in English or Nepali, to the name the official maps use.' },
  { href: '/data/map-layers', group: 'maps', title: 'Download map layers', blurb: 'Boundaries, treks, peaks, hospitals and more as GeoJSON and CSV, each with its licence and a citation.' },
  { href: '/coordinates-to-places', group: 'maps', title: 'Coordinates to places', blurb: 'GPS points to province, district and local level, with the nearest town and, if asked, the height.' },
  { href: '/map-your-data', group: 'maps', title: 'Put your data on the map', blurb: 'A table of figures by district becomes a map of Nepal to download, whatever the spelling of the names.' },
  { href: '/land-converter', group: 'numbers', title: 'Land converter', blurb: 'Ropani, aana, bigha and kattha to square feet and metres.' },
];

/** The tools by section, each in the order of `TOOLS`. Empty sections are left out. */
export function toolsByGroup(tools: Tool[] = TOOLS): { key: ToolGroup; title: string; tools: Tool[] }[] {
  return TOOL_GROUPS.map((g) => ({ ...g, tools: tools.filter((t) => t.group === g.key) })).filter((g) => g.tools.length > 0);
}

/**
 * The one menu entry for the page at `path`: the first whose address, without its #part, is that path.
 * The date converter has two entries (dates and ages); only the first is marked.
 */
export function currentTool(path: string, tools: Tool[] = TOOLS): string | null {
  const t = tools.find((x) => x.href.split('#')[0] === path);
  return t ? t.href : null;
}
