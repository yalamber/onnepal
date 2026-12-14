/**
 * The names of places in Nepal as the site holds them (/names, /api/names): provinces, districts, local
 * levels, towns and places to see, each with its English name, its Nepali names, the other spellings people
 * use and where it is. For researchers matching names between tables, and anyone looking for the right
 * spelling. Server only (it reads the district and sight tables); the matching rule is pure and tested.
 *
 * Every name here is one the site already uses, with where it comes from: the boundary files' spellings (Open
 * Knowledge Nepal, MIT), Wikidata's labels (CC0), and OnNepal's own tables of towns and common spellings. The
 * local levels' Nepali names are the Election Commission's, as it wrote them for the 2022 local elections
 * (`districts/locallevel-names.json`, written by scripts/data/build-elections.ts); a local level renamed since
 * the boundary files were drawn has its new name among its other spellings.
 */
import districtNames from './districts/news-names.json';
import districtFacts from './districts/index.json';
import localLevelNames from './districts/locallevel-names.json';
import localResults from './elections/local2022.json';
import { ALSO_WRITTEN } from './districts/rules';
import { nepalTowns } from './nepal-cities';
import { ALIASES as TOWN_ALIASES, NEPALI as TOWN_NEPALI } from './map/spotlight';
import { SIGHTS } from './sights';
import { nameKey } from './data-join';
import { MIT_NOTICE } from './map-downloads';

/** Local levels' Nepali names, as the Election Commission writes them. */
const LOCAL_NE = (localLevelNames as { names: Record<string, { ne: string; qid?: string }> }).names;
/** Local levels renamed since the boundary files were drawn: the boundary files' name → the name in use. */
const RENAMED_NOW = new Map((localResults as { levels: Array<{ name: string; boundaryName?: string; district: string }> }).levels
  .filter((l) => l.boundaryName).map((l) => [`${l.district}|${l.boundaryName}`, l.name]));

/** The boundary files' notice, which must go with every copy of the local level names. */
export const NAMES_LICENCE = { boundaries: 'MIT License, Copyright (c) 2015 Camille Diez (Open Knowledge Nepal, Local Boundaries)', notice: MIT_NOTICE, wikidata: 'CC0 1.0' };

export type PlaceKind = 'province' | 'district' | 'local level' | 'town' | 'place to see';

export interface NameEntry {
  kind: PlaceKind;
  /** The name the site uses for it (the boundary files' spelling for districts and local levels). */
  name: string;
  ne: string[];
  /** Other English spellings in use. */
  also: string[];
  /** A local level's type; a place to see's kind. */
  detail?: string;
  district?: string;
  province?: string;
  /** Wikidata item, where the site holds one. */
  wikidata?: string;
  lat?: number;
  lon?: number;
  /** Its page on the site. */
  page?: string;
}

/** The seven provinces' names in Nepali, as the provinces adopted them. */
const PROVINCE_NE: Record<string, string> = {
  Koshi: 'कोशी', Madhesh: 'मधेश', Bagmati: 'बागमती', Gandaki: 'गण्डकी', Lumbini: 'लुम्बिनी', Karnali: 'कर्णाली', Sudurpashchim: 'सुदूरपश्चिम',
};
const PROVINCE_ALSO: Record<string, string[]> = {
  // Not "Kosi": that was also a zone, a different area.
  Koshi: ['Province No. 1', 'Province 1'], Madhesh: ['Province No. 2', 'Province 2', 'Madhesh Pradesh'],
  Bagmati: ['Province No. 3', 'Province 3'], Gandaki: ['Province No. 4', 'Province 4'], Lumbini: ['Province No. 5', 'Province 5'],
  Karnali: ['Province No. 6', 'Province 6'], Sudurpashchim: ['Province No. 7', 'Province 7', 'Sudurpaschim', 'Far-Western'],
};

/**
 * Nepali names the headline matcher leaves out because in a headline they are usually another word (पर्वत is
 * "mountain"; गोरखा is also the Gurkhas), but which are these places' names all the same.
 */
const MORE_NE: Record<string, string[]> = {
  'district:parbat': ['पर्वत'], 'town:gorkha': ['गोरखा'], 'town:lumbini': ['लुम्बिनी'], 'town:gaur': ['गौर'], 'town:daman': ['दामन'],
  'town:tatopani': ['तातोपानी'], 'town:bidur': ['बिदुर'], 'town:lekhnath': ['लेखनाथ'], 'town:damak': ['दमक'],
  'town:malangwa': ['मलंगवा'], 'town:mechinagar': ['मेचीनगर'], 'town:siddharthanagar': ['सिद्धार्थनगर'],
};

let cache: NameEntry[] | null = null;

/** Every place the site names, built once. */
export function gazetteer(): NameEntry[] {
  if (cache) return cache;
  const out: NameEntry[] = [];
  for (const p of Object.keys(PROVINCE_NE)) {
    out.push({ kind: 'province', name: p, ne: [PROVINCE_NE[p]], also: PROVINCE_ALSO[p] ?? [], page: `/province/${p.toLowerCase()}` });
  }
  const facts = new Map(districtFacts.districts.map((d) => [d.slug, d]));
  for (const d of districtNames.districts) {
    const f = facts.get(d.slug);
    out.push({
      kind: 'district', name: d.name, ne: [...new Set([...d.ne, ...(MORE_NE[`district:${d.slug}`] ?? [])])],
      also: [...new Set([...d.en, ...(ALSO_WRITTEN[d.slug] ?? [])])].filter((n) => n !== d.name),
      province: f?.province, wikidata: d.qid, lat: d.lat, lon: d.lon, page: `/district/${d.slug}`,
    });
    for (const l of f?.localLevels ?? []) {
      const ln = LOCAL_NE[`${d.name}|${l.name}`];
      const now = RENAMED_NOW.get(`${d.name}|${l.name}`);
      out.push({
        kind: 'local level', name: l.name, ne: ln ? [ln.ne] : [], also: now ? [now] : [], detail: now ? `${l.type}, now called ${now}` : l.type,
        district: d.name, province: f?.province, wikidata: ln?.qid, page: `/district/${d.slug}`,
      });
    }
  }
  const aliasesBySlug = new Map<string, string[]>();
  for (const [name, slug] of Object.entries(TOWN_ALIASES)) aliasesBySlug.set(slug, [...(aliasesBySlug.get(slug) ?? []), name]);
  // Towns placed at a point: the town table's district-named entries (Chitwan, Mustang) are districts, already listed.
  for (const t of nepalTowns()) {
    out.push({ kind: 'town', name: t.name, ne: [...new Set([...(TOWN_NEPALI[t.slug] ?? []), ...(MORE_NE[`town:${t.slug}`] ?? [])])], also: aliasesBySlug.get(t.slug) ?? [], lat: t.lat, lon: t.lon, page: `/city/${t.slug}` });
  }
  for (const s of SIGHTS) {
    out.push({
      kind: 'place to see', name: s.name, ne: [s.ne, ...(s.altNe ?? [])].filter((n): n is string => !!n),
      also: (s.alt ?? []).filter((n) => n !== s.name), detail: s.kind, wikidata: s.id, lat: s.lat, lon: s.lon,
      // World Heritage properties are listed together at the top of the page, under one heading.
      page: s.heritage === 'site' ? '/sights#heritage' : `/sights#${s.id}`,
    });
  }
  cache = out;
  return out;
}

export interface NameHit { entry: NameEntry; how: 'name' | 'nepali' | 'other spelling' | 'starts' | 'contains' }

const RANK: Record<NameHit['how'], number> = { name: 0, nepali: 1, 'other spelling': 2, starts: 3, contains: 4 };
const KIND_RANK: Record<PlaceKind, number> = { province: 0, district: 1, town: 2, 'local level': 3, 'place to see': 4 };

/**
 * The places a name may mean, best first: an exact name, then a Nepali name, then another spelling (all
 * compared with case, spaces, punctuation and "district" set aside, and Nepali nasals written one way),
 * then names that start with it, then names that contain it (three letters or more).
 */
export function searchNames(query: string, entries: NameEntry[], limit = 50): NameHit[] {
  const q = nameKey(query ?? '');
  if (!q) return [];
  const hits: NameHit[] = [];
  for (const entry of entries) {
    const keys = { name: nameKey(entry.name), ne: entry.ne.map(nameKey), also: entry.also.map(nameKey) };
    let how: NameHit['how'] | null = null;
    if (keys.name === q) how = 'name';
    else if (keys.ne.includes(q)) how = 'nepali';
    else if (keys.also.includes(q)) how = 'other spelling';
    else if ([keys.name, ...keys.ne, ...keys.also].some((k) => k.startsWith(q))) how = 'starts';
    else if (q.length >= 3 && [keys.name, ...keys.ne, ...keys.also].some((k) => k.includes(q))) how = 'contains';
    if (how) hits.push({ entry, how });
  }
  return hits
    .sort((a, b) => RANK[a.how] - RANK[b.how] || KIND_RANK[a.entry.kind] - KIND_RANK[b.entry.kind] || a.entry.name.localeCompare(b.entry.name))
    .slice(0, limit);
}

/** Where a name comes from, for the page and the files. */
export const NAME_SOURCES = 'Province, district and local level names: the official boundary files as published by Open Knowledge Nepal (MIT). Nepali names of districts and places to see, and their Wikidata items: Wikidata (CC0). Nepali names of local levels: the Election Commission of Nepal, as written for the 2022 local elections. Town names, their Nepali forms and other spellings, and province names in Nepali: OnNepal.';
