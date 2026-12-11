/**
 * Makes our copies of the chosen photos and writes the list the site reads.
 *
 *   npx --yes tsx scripts/photos/build-photos.ts            # everything in picks.json
 *   npx --yes tsx scripts/photos/build-photos.ts --check    # only reread the credits from Commons and report
 *
 * For each choice in scripts/photos/picks.json ("trek:<slug>" or
 * "city:<slug>" → a Commons file, optionally with a caption) it rereads the
 * file's details from Wikimedia Commons (the credit always comes from
 * there, never from a saved copy), refuses anything `usablePhoto` would
 * not take, makes 1600 px and 800 px wide JPEGs, puts them in the R2 bucket
 * under photos/, and writes src/lib/photos/index.json. A photo already in
 * the bucket is not uploaded again; nothing is ever deleted or overwritten.
 * Needs ImageMagick (`magick`) and a wrangler login.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TREKS } from '../../src/lib/treks';
import { ALL_CITIES } from '../../src/lib/nepal-cities';
import { cleanAuthor, cleanCaption, commonsPage, photoUrl, usablePhoto, type CommonsMeta, type Photo } from '../../src/lib/photos/credit';

const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const PICKS = 'scripts/photos/picks.json';
const OUT = 'src/lib/photos/index.json';
const BUCKET = 'onnepal-images';

type Pick = string | { file: string; caption?: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<Response> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60_000) });
      if (res.status === 429 || res.status >= 500) { await sleep(5000 * (attempt + 1)); continue; }
      return res;
    } catch { await sleep(3000 * (attempt + 1)); }
  }
  throw new Error(`could not fetch ${url}`);
}

interface Details extends CommonsMeta { thumb: string }

async function details(title: string): Promise<Details | null> {
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', titles: title, prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1920', iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|ObjectName|Restrictions',
  });
  const data = (await (await get(`${COMMONS}?${params}`)).json()) as {
    query?: { pages?: Array<{ title: string; missing?: boolean; imageinfo?: Array<{ mime?: string; width?: number; height?: number; thumburl?: string; extmetadata?: Record<string, { value?: unknown }> }> }> };
  };
  const page = data.query?.pages?.[0];
  const ii = page?.imageinfo?.[0];
  if (!page || page.missing || !ii) return null;
  const v = (k: string): string => (typeof ii.extmetadata?.[k]?.value === 'string' ? (ii.extmetadata[k].value as string) : '');
  return {
    title: page.title, mime: ii.mime ?? '', width: ii.width ?? 0, height: ii.height ?? 0,
    licence: v('LicenseShortName'), licenceUrl: v('LicenseUrl'), artistHtml: v('Artist'), objectName: v('ObjectName'), restrictions: v('Restrictions'),
    thumb: ii.thumburl ?? '',
  };
}

const magick = (args: string[]) => execFileSync('magick', args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

async function inBucket(url: string): Promise<boolean> {
  const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(30_000) }).catch(() => null);
  return res?.status === 200;
}

function upload(key: string, file: string) {
  execFileSync('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${key}`, '--file', file, '--remote', '--content-type', 'image/jpeg', '--cache-control', 'public, max-age=31536000, immutable'], { stdio: ['ignore', 'pipe', 'pipe'] });
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const picks = JSON.parse(readFileSync(PICKS, 'utf8')) as Record<string, Pick>;
  const before = JSON.parse(readFileSync(OUT, 'utf8')) as { treks: Record<string, Photo>; cities: Record<string, Photo> };
  const names = new Map<string, string>([
    ...TREKS.map((t): [string, string] => [`trek:${t.slug}`, t.name]),
    ...ALL_CITIES.map((c): [string, string] => [`city:${c.slug}`, c.name]),
  ]);
  const work = join(tmpdir(), 'onnepal-photos');
  mkdirSync(work, { recursive: true });

  const out = { built: new Date().toISOString().slice(0, 10), treks: {} as Record<string, Photo>, cities: {} as Record<string, Photo> };
  const problems: string[] = [];

  for (const [id, pick] of Object.entries(picks)) {
    const [kind, slug] = id.split(':');
    const name = names.get(id);
    if (!name || (kind !== 'trek' && kind !== 'city')) { problems.push(`${id}: no such trek or city`); continue; }
    const file = (typeof pick === 'string' ? pick : pick.file).replace(/_/g, ' ');
    const d = await details(file);
    await sleep(150);
    if (!d) { problems.push(`${id}: ${file} is not on Commons`); continue; }
    if (!usablePhoto(d)) { problems.push(`${id}: ${file} is not usable (licence "${d.licence}", ${d.width}×${d.height}, ${d.mime}, restrictions "${d.restrictions}")`); continue; }

    const table = kind === 'trek' ? out.treks : out.cities;
    const key = `photos/${kind === 'trek' ? 'treks' : 'cities'}/${slug}-${createHash('sha1').update(d.title).digest('hex').slice(0, 6)}`;
    // The file's name, cleaned, usually says most; Commons' "object name" is often just the town's name.
    const fromTitle = cleanCaption(d.title, '');
    const caption = (typeof pick === 'object' && pick.caption) || fromTitle || cleanCaption(d.objectName, name);
    const credit = {
      caption, author: cleanAuthor(d.artistHtml), licence: d.licence.trim(),
      licenceUrl: /^https?:\/\//.test(d.licenceUrl) ? d.licenceUrl.replace(/^http:/, 'https:') : '',
      source: commonsPage(d.title),
    };
    const had = (kind === 'trek' ? before.treks : before.cities)[slug];

    if (checkOnly) {
      if (had && (had.author !== credit.author || had.licence !== credit.licence)) problems.push(`${id}: credit changed on Commons: was "${had.author}, ${had.licence}", now "${credit.author}, ${credit.licence}"`);
      if (had) table[slug] = had;
      continue;
    }

    let size = had?.key === key ? { w: had.w, h: had.h } : null;
    if (!size || !(await inBucket(photoUrl(key, 1600))) || !(await inBucket(photoUrl(key, 800)))) {
      const src = join(work, `${slug}-src.jpg`);
      const res = await get(d.thumb);
      if (!res.ok) { problems.push(`${id}: could not download ${d.thumb} (${res.status})`); continue; }
      writeFileSync(src, Buffer.from(await res.arrayBuffer()));
      await sleep(400);
      for (const w of [1600, 800] as const) {
        const made = join(work, `${slug}-${w}.jpg`);
        // Never enlarged; metadata removed (the credit is on the page); progressive.
        magick([src, '-auto-orient', '-strip', '-resize', `${w}x>`, '-interlace', 'Plane', '-quality', '82', made]);
        if (w === 1600) { const [mw, mh] = magick(['identify', '-format', '%w %h', made]).trim().split(' ').map(Number); size = { w: mw, h: mh }; }
        if (!(await inBucket(photoUrl(key, w)))) upload(`${key}-${w}.jpg`, made);
      }
      console.log(`${id}: uploaded ${key}`);
    }
    table[slug] = { key, w: size!.w, h: size!.h, ...credit };
  }

  if (problems.length) console.error(`\n${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  if (checkOnly) { console.log(`Checked ${Object.keys(picks).length} credits against Commons.`); process.exit(problems.length ? 1 : 0); }
  writeFileSync(OUT, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`\n${Object.keys(out.treks).length} trek photos, ${Object.keys(out.cities).length} city photos written to ${OUT}.`);
  if (problems.length) process.exit(1);
}

main();
