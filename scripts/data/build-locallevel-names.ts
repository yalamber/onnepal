/**
 * Nepali names for Nepal's 753 local levels, from Wikidata (CC0), matched to the boundary files' local levels
 * (src/lib/districts/index.json) by name, type and district.
 *
 *   npx --yes tsx scripts/data/build-locallevel-names.ts
 *
 * Writes src/lib/districts/locallevel-names.json: "<district>|<name>" → { ne, qid }, where `ne` is Wikidata's
 * Nepali label as it stands (usually with its type, "माछापुच्छ्रे गाउँपालिका"). A local level Wikidata does not
 * hold, or holds twice, or whose Nepali label is missing, is left out and printed: nothing is guessed. Labels
 * are edited by anyone: read the printout of what changed since the last build before committing.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import index from '../../src/lib/districts/index.json';

const OUT = 'src/lib/districts/locallevel-names.json';
const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';

// Wikidata's classes for Nepal's local levels (rural municipality, municipality, sub-metropolitan, metropolitan)
// and the plain "municipality" some items carry instead.
const QUERY = `
SELECT ?item ?en ?alt ?ne ?clsLabel ?distEn WHERE {
  ?item wdt:P17 wd:Q837; wdt:P31 ?cls.
  ?cls rdfs:label ?clsLabel. FILTER(LANG(?clsLabel) = "en")
  FILTER(?cls IN (wd:Q29467088, wd:Q3492039, wd:Q28544871, wd:Q15284) || CONTAINS(LCASE(?clsLabel), "metropolitan"))
  OPTIONAL { ?item rdfs:label ?en. FILTER(LANG(?en) = "en") }
  OPTIONAL { ?item skos:altLabel ?alt. FILTER(LANG(?alt) = "en") }
  OPTIONAL { ?item rdfs:label ?ne. FILTER(LANG(?ne) = "ne") }
  OPTIONAL { ?item wdt:P131+ ?dist. ?dist wdt:P31 wd:Q12764. ?dist rdfs:label ?distEn. FILTER(LANG(?distEn) = "en") }
}`;

type Kind = 'Rural Municipality' | 'Municipality' | 'Sub-Metropolitan City' | 'Metropolitan City';
interface Row { qid: string; en: string; names: Set<string>; ne: string; kind: Kind | null; district: string }

/** A name for comparing: lower case, letters only, the type words and common spelling pairs evened out. */
export function key(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(rural municipality|gaunpalika|gaupalika|municipality|nagarpalika|sub-?metropolitan city|metropolitan city|upamahanagarpalika|mahanagarpalika|city)\b/g, '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '')
    .replace(/w/g, 'v').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/sh/g, 's').replace(/chh/g, 'ch').replace(/h/g, '');
}

const districtKey = (d: string) => d.toLowerCase().replace(/ district$/, '').replace(/[^a-z]/g, '').replace(/w/g, 'v').replace(/h/g, '');

function kindOf(cls: string, ne: string): Kind | null {
  const c = cls.toLowerCase();
  if (c.includes('sub-metropolitan') || ne.includes('उपमहानगरपालिका')) return 'Sub-Metropolitan City';
  if (c.includes('metropolitan') || ne.includes('महानगरपालिका')) return 'Metropolitan City';
  if (c.includes('rural') || ne.includes('गाउँपालिका') || ne.includes('गाउपालिका')) return 'Rural Municipality';
  if (c.includes('municipality') || ne.includes('नगरपालिका')) return 'Municipality';
  return null;
}

async function main() {
  const res = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(QUERY)}`, { headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Wikidata: ${res.status}`);
  const json = (await res.json()) as { results: { bindings: Array<Record<string, { value: string }>> } };
  // One row per item: an item can come back once per class and per district.
  const items = new Map<string, Row>();
  for (const b of json.results.bindings) {
    const qid = b.item.value.replace(/^.*\//, '');
    const had = items.get(qid);
    const ne = b.ne?.value ?? '';
    // "Chainpur, Kosi": the part after a comma says where, not what.
    const names = new Set([b.en?.value, b.alt?.value].filter((x): x is string => !!x).map((x) => x.replace(/,.*$/, '')));
    const row: Row = { qid, en: b.en?.value ?? '', names, ne, kind: kindOf(b.clsLabel?.value ?? '', ne), district: b.distEn?.value ?? '' };
    if (!had) items.set(qid, row);
    else {
      if (!had.district && row.district) had.district = row.district;
      if (!had.kind && row.kind) had.kind = row.kind;
      for (const n of names) had.names.add(n);
    }
  }

  const ours = (index as unknown as { districts: Array<{ name: string; localLevels: Array<{ name: string; type: Kind }> }> }).districts
    .flatMap((d) => d.localLevels.map((l) => ({ ...l, district: d.name })));

  // Nepali district names, to tell apart items whose label says where ("मायादेवी गाउँपालिका, कपिलवस्तु").
  const neNames = JSON.parse(readFileSync('src/lib/districts/news-names.json', 'utf8')) as { districts: Array<{ name: string; ne: string[] }> };
  const neOf = (district: string): string[] => neNames.districts.find((d) => d.name === district)?.ne ?? [];

  const byKey = new Map<string, Row[]>();
  for (const r of items.values()) {
    for (const n of r.names) {
      const k = key(n);
      if (!k) continue;
      const list = byKey.get(k) ?? [];
      if (!list.includes(r)) byKey.set(k, [...list, r]);
    }
  }
  const keys = [...byKey.keys()];
  // One letter apart, as with "Tillotama" and "Tilottama": only when nothing else is that close.
  const near = (k: string): Row[] => {
    const hits = keys.filter((x) => x !== k && Math.abs(x.length - k.length) <= 1 && within1(x, k));
    return hits.length === 1 ? byKey.get(hits[0])! : [];
  };
  const shared = new Map<string, number>();
  for (const l of ours) shared.set(key(l.name), (shared.get(key(l.name)) ?? 0) + 1);

  const out: Record<string, { ne: string; qid: string }> = {};
  const missing: string[] = [];
  const used = new Map<string, string>();
  for (const l of ours) {
    const id = `${l.district}|${l.name}`;
    const k = key(l.name);
    const inDistrict = (r: Row) => (r.district ? districtKey(r.district) === districtKey(l.district) : neOf(l.district).some((n) => r.ne.includes(n)));
    let cands = (byKey.get(k) ?? near(k)).filter((r) => !r.kind || r.kind === l.type);
    // A name more than one local level has, or more than one item has: the district decides, from the item's
    // district or the district named in its Nepali label. An item that says neither cannot be told apart.
    if (cands.length > 1 || (shared.get(k) ?? 0) > 1) cands = cands.filter(inDistrict);
    else if (cands.length === 1 && cands[0].district && !inDistrict(cands[0])) cands = [];
    if (cands.length !== 1) { missing.push(`${id} (${l.type}): ${cands.length ? `${cands.length} candidates` : 'none'}`); continue; }
    const r = cands[0];
    if (!r.ne || !/[ऀ-ॿ]/.test(r.ne)) { missing.push(`${id}: ${r.qid} has no Nepali label`); continue; }
    if (used.has(r.qid)) { missing.push(`${id}: ${r.qid} already matched ${used.get(r.qid)}`); continue; }
    used.set(r.qid, id);
    out[id] = { ne: r.ne.trim(), qid: r.qid };
  }

  let before: Record<string, { ne: string; qid: string }> = {};
  try { before = JSON.parse(readFileSync(OUT, 'utf8')).names ?? {}; } catch { /* first build */ }
  for (const [id, v] of Object.entries(out)) if (before[id] && before[id].ne !== v.ne) console.log(`changed: ${id}: ${before[id].ne} → ${v.ne}`);
  for (const id of Object.keys(before)) if (!out[id]) console.log(`dropped: ${id}`);

  writeFileSync(OUT, `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), source: 'Wikidata (CC0 1.0)', names: out }, null, 1)}\n`);
  console.log(`\n${Object.keys(out).length} of ${ours.length} local levels have a Nepali name; ${missing.length} left out:`);
  for (const m of missing) console.log(`  ${m}`);
}

function within1(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length === b.length) {
    const diff = [...a].map((c, i) => (c === b[i] ? -1 : i)).filter((i) => i >= 0);
    // One letter changed, or two neighbours swapped.
    return diff.length === 1 || (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]]);
  }
  const [s, t] = a.length < b.length ? [a, b] : [b, a];
  for (let i = 0; i < t.length; i++) if (s === t.slice(0, i) + t.slice(i + 1)) return true;
  return false;
}

main();
