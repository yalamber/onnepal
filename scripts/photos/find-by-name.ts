/**
 * Photos for the pages find-candidates.ts left without one: files on
 * Wikimedia Commons whose own title or description names the place (a
 * village, pass, lake or town on the trek, or the city). Weaker than a
 * camera position, so every candidate is still looked at before it is
 * picked, and the name it was found by is kept with it.
 *
 *   npx --yes tsx scripts/photos/find-by-name.ts
 *
 * Terms are in scripts/photos/name-terms.json ("trek:<slug>" or
 * "city:<slug>" → names). Writes map-build/photos/candidates-name.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { creditName, usablePhoto, type CommonsMeta } from '../../src/lib/photos/credit';

const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The MediaWiki answers are read field by field with optional chaining; typing each shape would add nothing.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function api(params: Record<string, string>): Promise<any> {
  const url = `${COMMONS}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(40_000) });
      if (res.status === 429 || res.status >= 500) { await sleep(4000 * (attempt + 1)); continue; }
      const data = await res.json();
      await sleep(150);
      return data;
    } catch { await sleep(2000 * (attempt + 1)); }
  }
  return null;
}

export interface NameCandidate extends CommonsMeta {
  author: string;
  description: string;
  assessments: string;
  thumb: string;
  /** The place name the file names. */
  term: string;
  score: number;
}

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const names = (text: string, term: string) => new RegExp(`(^|[^\\p{L}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s_-]*')}([^\\p{L}]|$)`, 'iu').test(text);

async function search(term: string): Promise<string[]> {
  const data = await api({ action: 'query', list: 'search', srnamespace: '6', srlimit: '50', srsearch: `"${term}" filemime:image/jpeg` });
  return (data?.query?.search ?? []).map((s: { title: string }) => s.title);
}

async function details(titles: string[]): Promise<NameCandidate[]> {
  const out: NameCandidate[] = [];
  for (let i = 0; i < titles.length; i += 40) {
    const data = await api({
      action: 'query', titles: titles.slice(i, i + 40).join('|'), prop: 'imageinfo|templates', tlnamespace: '10', tllimit: 'max',
      iiprop: 'url|size|mime|extmetadata', iiurlwidth: '330',
      iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Attribution|ObjectName|Restrictions|Assessments|ImageDescription',
    });
    for (const page of data?.query?.pages ?? []) {
      const ii = page.imageinfo?.[0];
      if (!ii) continue;
      const x = ii.extmetadata ?? {};
      const v = (k: string): string => (typeof x[k]?.value === 'string' ? x[k].value : '');
      const m: CommonsMeta = {
        title: page.title, mime: ii.mime ?? '', width: ii.width ?? 0, height: ii.height ?? 0,
        licence: v('LicenseShortName'), licenceUrl: v('LicenseUrl'), artistHtml: v('Artist'), attributionHtml: v('Attribution'),
        objectName: v('ObjectName'), restrictions: v('Restrictions'), templates: (page.templates ?? []).map((t: { title: string }) => t.title),
      };
      out.push({ ...m, author: creditName(m), description: plain(v('ImageDescription')).slice(0, 400), assessments: v('Assessments'), thumb: ii.thumburl ?? '', term: '', score: 0 });
    }
  }
  return out;
}

const UNLIKELY = /portrait|people|selfie|group|\bsign|board|poster|menu|food|\broom\b|hotel|lodge|restaurant|shop|flower|\bbird|butterfl|insect|\bdog\b|close-?up|statue|interior|inside|airport|plane|helicopter|\bmap\b|locator|location|collage|montage|logo|flag|\bISS\d|view of earth/i;

async function main() {
  const terms = JSON.parse(readFileSync('scripts/photos/name-terms.json', 'utf8')) as Record<string, string[]>;
  const taken = new Set<string>();
  const picks = JSON.parse(readFileSync('scripts/photos/picks.json', 'utf8')) as Record<string, string | { file: string }>;
  for (const p of Object.values(picks)) taken.add((typeof p === 'string' ? p : p.file).replace(/_/g, ' '));

  const all: Record<string, NameCandidate[]> = {};
  for (const [id, list] of Object.entries(terms)) {
    const found = new Map<string, string>();
    for (const term of list) for (const t of await search(term)) if (!found.has(t) && !taken.has(t) && !UNLIKELY.test(t)) found.set(t, term);
    const cands = (await details([...found.keys()]))
      .map((c) => ({ ...c, term: found.get(c.title) ?? '' }))
      // The file itself has to name the place: in its title or its description, not just in a category.
      .filter((c) => usablePhoto(c) && (names(c.title, c.term) || names(c.description, c.term) || names(plain(c.objectName), c.term)))
      .map((c) => ({ ...c, score: (/featured/i.test(c.assessments) ? 40 : 0) + (/quality/i.test(c.assessments) ? 25 : 0) + (names(c.title, c.term) ? 8 : 0) + (c.width >= 3000 ? 3 : 0) + list.length - list.indexOf(c.term) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    all[id] = cands;
    console.log(`${id}: ${cands.length}`);
  }
  mkdirSync('map-build/photos', { recursive: true });
  writeFileSync('map-build/photos/candidates-name.json', JSON.stringify(all, null, 1));
}

main();
