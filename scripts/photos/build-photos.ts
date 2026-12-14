/**
 * Makes our copies of the chosen photos and writes the list the site reads.
 *
 *   npx --yes tsx scripts/photos/build-photos.ts            # everything in picks.json
 *   npx --yes tsx scripts/photos/build-photos.ts --check    # only reread the credits from Commons and report
 *
 * For each choice in scripts/photos/picks.json ("trek:<slug>", "city:<slug>"
 * or "voice:<slug>" (a voices article's cover) → a Commons file, optionally
 * with a caption) it rereads the
 * file's details from Wikimedia Commons (the credit always comes from
 * there, never from a saved copy), refuses anything `usablePhoto` would
 * not take, makes 1600 px and 800 px wide JPEGs and a 240 px square one (the
 * pin on the map), puts them in the R2 bucket
 * under photos/, and writes src/lib/photos/index.json. A photo already in
 * the bucket is not uploaded again; nothing is ever deleted or overwritten.
 * Needs ImageMagick (`magick`) and a wrangler login.
 *
 * A pick may set "author" where the photographer's terms ask for a credit
 * that is not in the file's machine-readable fields (see the file page).
 * If any pick fails, nothing is written: fix or remove the pick.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TREKS } from '../../src/lib/treks';
import { ALL_CITIES } from '../../src/lib/nepal-cities';
import { cleanCaption, commonsPage, copyrightWarning, creditName, photoUrl, usablePhoto, type CommonsMeta, type Photo } from '../../src/lib/photos/credit';

const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const PICKS = 'scripts/photos/picks.json';
const OUT = 'src/lib/photos/index.json';
const BUCKET = 'onnepal-images';

// "named": the place name the file's own title or description gives, for photos found by find-by-name.ts (no camera position).
type Pick = string | { file: string; caption?: string; author?: string; named?: string };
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
    action: 'query', format: 'json', formatversion: '2', titles: title, prop: 'imageinfo|templates',
    iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1920', iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Attribution|ObjectName|Restrictions',
    tlnamespace: '10', tllimit: 'max',
  });
  const data = (await (await get(`${COMMONS}?${params}`)).json()) as {
    query?: { pages?: Array<{ title: string; missing?: boolean; templates?: Array<{ title: string }>; imageinfo?: Array<{ mime?: string; width?: number; height?: number; thumburl?: string; extmetadata?: Record<string, { value?: unknown }> }> }> };
  };
  const page = data.query?.pages?.[0];
  const ii = page?.imageinfo?.[0];
  if (!page || page.missing || !ii) return null;
  const v = (k: string): string => (typeof ii.extmetadata?.[k]?.value === 'string' ? (ii.extmetadata[k].value as string) : '');
  return {
    title: page.title, mime: ii.mime ?? '', width: ii.width ?? 0, height: ii.height ?? 0,
    licence: v('LicenseShortName'), licenceUrl: v('LicenseUrl'), artistHtml: v('Artist'), attributionHtml: v('Attribution'), objectName: v('ObjectName'), restrictions: v('Restrictions'),
    templates: (page.templates ?? []).map((t) => t.title), thumb: ii.thumburl ?? '',
  };
}

const magick = (args: string[]) => execFileSync('magick', args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

/** Whether our copy is already there. Anything but a clear yes or no stops the build, so nothing is uploaded over a copy we could not see. */
async function inBucket(url: string): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(30_000) }).catch(() => null);
    if (res?.status === 200) return true;
    if (res?.status === 404) return false;
    await sleep(3000);
  }
  throw new Error(`could not tell whether ${url} exists`);
}

function upload(key: string, file: string) {
  execFileSync('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${key}`, '--file', file, '--remote', '--content-type', 'image/jpeg', '--cache-control', 'public, max-age=31536000, immutable'], { stdio: ['ignore', 'pipe', 'pipe'] });
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const picks = JSON.parse(readFileSync(PICKS, 'utf8')) as Record<string, Pick>;
  const before = JSON.parse(readFileSync(OUT, 'utf8')) as { treks: Record<string, Photo>; cities: Record<string, Photo>; voices?: Record<string, Photo> };
  const names = new Map<string, string>([
    ...TREKS.map((t): [string, string] => [`trek:${t.slug}`, t.name]),
    ...ALL_CITIES.map((c): [string, string] => [`city:${c.slug}`, c.name]),
  ]);
  const work = join(tmpdir(), 'onnepal-photos');
  mkdirSync(work, { recursive: true });

  const out = { built: new Date().toISOString().slice(0, 10), treks: {} as Record<string, Photo>, cities: {} as Record<string, Photo>, voices: {} as Record<string, Photo> };
  const problems: string[] = [];

  for (const [id, pick] of Object.entries(picks)) {
    const [kind, slug] = id.split(':');
    // Voices articles live in the database, not here: a voice pick needs a slug of the right shape and a caption of its own.
    const name = kind === 'voice' ? (/^[a-z0-9-]{1,120}$/.test(slug) && typeof pick === 'object' && pick.caption ? pick.caption : undefined) : names.get(id);
    if (!name || (kind !== 'trek' && kind !== 'city' && kind !== 'voice')) { problems.push(`${id}: no such trek or city (a voice pick needs a caption)`); continue; }
    const file = (typeof pick === 'string' ? pick : pick.file).replace(/_/g, ' ');
    const d = await details(file);
    await sleep(150);
    if (!d) { problems.push(`${id}: ${file} is not on Commons`); continue; }
    const warning = copyrightWarning(d.templates);
    if (warning) { problems.push(`${id}: ${file} carries ${warning}`); continue; }
    if (!usablePhoto(d)) { problems.push(`${id}: ${file} is not usable (licence "${d.licence}", ${d.width}×${d.height}, ${d.mime}, restrictions "${d.restrictions}")`); continue; }

    const table = kind === 'trek' ? out.treks : kind === 'voice' ? out.voices : out.cities;
    const key = `photos/${kind === 'trek' ? 'treks' : kind === 'voice' ? 'voices' : 'cities'}/${slug}-${createHash('sha1').update(d.title).digest('hex').slice(0, 6)}`;
    // The file's name, cleaned, usually says most; Commons' "object name" is often just the town's name.
    const fromTitle = cleanCaption(d.title, '');
    const caption = (typeof pick === 'object' && pick.caption) || fromTitle || cleanCaption(d.objectName, name);
    const credit = {
      caption, author: (typeof pick === 'object' && pick.author) || creditName(d), licence: d.licence.trim(),
      licenceUrl: /^https?:\/\//.test(d.licenceUrl) ? d.licenceUrl.replace(/^http:/, 'https:') : '',
      source: commonsPage(d.title),
    };
    const had = (kind === 'trek' ? before.treks : kind === 'voice' ? (before.voices ?? {}) : before.cities)[slug];

    if (checkOnly) {
      if (had && (had.author !== credit.author || had.licence !== credit.licence || had.licenceUrl !== credit.licenceUrl || had.source !== credit.source)) {
        problems.push(`${id}: credit changed on Commons: was "${had.author}, ${had.licence}, ${had.licenceUrl}", now "${credit.author}, ${credit.licence}, ${credit.licenceUrl}"`);
      }
      if (had) table[slug] = had;
      continue;
    }

    let size = had?.key === key ? { w: had.w, h: had.h } : null;
    const pin = `https://images.onnepal.com/${key}-240.jpg`;
    if (!size || !(await inBucket(photoUrl(key, 1600))) || !(await inBucket(photoUrl(key, 800))) || !(await inBucket(pin))) {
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
      // The pin on the map: a small square cut from the middle.
      const square = join(work, `${slug}-240.jpg`);
      magick([src, '-auto-orient', '-strip', '-resize', '240x240^', '-gravity', 'center', '-extent', '240x240', '-interlace', 'Plane', '-quality', '78', square]);
      if (!(await inBucket(pin))) upload(`${key}-240.jpg`, square);
      console.log(`${id}: uploaded ${key}`);
    }
    table[slug] = { key, w: size!.w, h: size!.h, ...credit };
  }

  if (problems.length) console.error(`\n${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  if (checkOnly) { console.log(`Checked ${Object.keys(picks).length} credits against Commons.`); process.exit(problems.length ? 1 : 0); }
  if (problems.length) { console.error(`\nNothing written: fix or remove those picks, then build again.`); process.exit(1); }
  writeFileSync(OUT, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`\n${Object.keys(out.treks).length} trek photos, ${Object.keys(out.cities).length} city photos, ${Object.keys(out.voices).length} voice covers written to ${OUT}.`);
  if (problems.length) process.exit(1);
}

main();
