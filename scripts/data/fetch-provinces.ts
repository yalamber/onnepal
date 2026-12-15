/**
 * The seven provincial governments as each Office of the Chief Minister and Council of Ministers (OCMCM) lists them,
 * for /government/provinces. Run daily by the owner's scheduled task beside fetch-government.ts:
 *
 *   NODE_EXTRA_CA_CERTS=scripts/data/provinces/rapidssl-tls-rsa-ca-g1.pem npx --yes tsx scripts/data/fetch-provinces.ts
 *
 * Madhesh's server sends its certificate without the DigiCert intermediate that signed it (RapidSSL TLS RSA CA G1,
 * DigiCert's public certificate from cacerts.digicert.com; it only completes the chain to a root Node trusts).
 *
 * Each office's site is built differently, so each has its own reader below. Kept: names, posts, portfolios and the
 * forming dates the office gives; never the phone numbers some pages print beside the names, or photos. What may be
 * shown when pages are empty or disagree is decided in src/lib/government/provinces-rules.ts, not here: this writes
 * what the pages say. Writes src/lib/government/provinces.json only when that changed. A province whose pages cannot
 * be fetched keeps what was read before (and its date), so one slow site does not blank a province.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { provinceName, type FormerRow, type ProvinceMember, type ProvinceRead } from '../../src/lib/government/provinces-rules';

const OUT = 'src/lib/government/provinces.json';
const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com)' };

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Most offices' sites are on one government platform that answers 503 when asked quickly: slow, and try again. */
async function get(url: string): Promise<string> {
  let last = '';
  for (const wait of [2_000, 20_000, 60_000]) {
    await pause(wait);
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(45_000) });
      if (res.ok) return await res.text();
      last = `${url} answered ${res.status}`;
    } catch (e) { last = `${url}: ${(e as Error).cause ?? (e as Error).message}`; }
  }
  throw new Error(last);
}

const decode = (s: string) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
const text = (h: string) => decode(h.replace(/<[^>]+>/g, ' ')).replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim();
const latin = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
/** "२०८३।०५।०८" → "2083-05-08". */
const bsDates = (s: string) => (latin(s).match(/\d{4}\s*[।/.|]\s*\d{1,2}\s*[।/.|]\s*\d{1,2}/g) ?? [])
  .map((d) => d.split(/\s*[।/.|]\s*/).map((x, i) => (i ? x.padStart(2, '0') : x)).join('-'));

/** Rows of cell texts of the first table after `after` (the page's content, not its menus). */
function tableRows(html: string, after = 'custom-bs-table'): string[][] {
  const i = html.indexOf(after);
  const table = (i < 0 ? html : html.slice(i)).match(/<table[\s\S]*?<\/table>/)?.[0] ?? '';
  return (table.match(/<tr[\s\S]*?<\/tr>/g) ?? []).map((tr) => (tr.match(/<t[dh][\s\S]*?<\/t[dh]>/g) ?? []).map(text));
}

const role = (post: string): ProvinceMember['role'] | null =>
  /मुख्यमन्त्री/.test(post) ? 'chief-minister' : /राज्य\s*मन्त्री/.test(post) ? 'minister-of-state' : /मन्त्री/.test(post) ? 'minister' : null;
/** Portfolios from a cell: ministries separated by commas joined with "र", or written as one. */
const portfolios = (cell: string) => cell.split(/(?<=मन्त्रालय|कार्यालय)\s*(?:,|\sर\s)\s*/).map((x) => x.trim()).filter(Boolean);

/** A table with columns number, name, post, portfolio (and perhaps a phone, which is dropped). */
function cabinetTable(html: string): ProvinceMember[] {
  const out: ProvinceMember[] = [];
  for (const r of tableRows(html)) {
    if (r.length < 4 || !/^\d+$/.test(latin(r[0]))) continue;
    const ro = role(r[2]);
    if (!ro) continue;
    out.push({ role: ro, ne: provinceName(r[1]), portfolios: portfolios(r[3]) });
  }
  return out;
}

/** A table of chief ministers with start and end columns (the last two). */
function formerTable(html: string, nameCol: number): FormerRow[] {
  return tableRows(html).filter((r) => r.length > nameCol && /^\d+$/.test(latin(r[0])) && r[nameCol])
    .map((r) => ({ ne: provinceName(r[nameCol]), from: bsDates(r[r.length - 2])[0] ?? null, to: bsDates(r[r.length - 1])[0] ?? null }));
}

/** "X माननीय मुख्यमन्त्री <Province> प्रदेश": the name on a chief minister page's contact block. */
function cmFromPage(html: string): string | null {
  const t = text(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' '));
  const m = t.match(/([ऀ-ॿ.]+(?:\s[ऀ-ॿ.()]+){1,3})\s+माननीय मुख्यमन्त्री\s+\S+\s+प्रदेश/);
  // The block's heading ("सुझाव", "सुझावहरु", "गुनासो") can run into the name.
  return m ? provinceName(m[1].replace(/^(?:सुझाव\S*|गुनासो\S*|सम्पर्क\S*)\s+/, '')) : null;
}

const base = (p: string) => `https://ocmcm.${p}.gov.np`;

const READERS: Record<string, () => Promise<ProvinceRead>> = {
  async koshi() {
    const former = `${base('koshi')}/pages/former-chief-ministers`;
    const cabinet = `${base('koshi')}/pages/province-cabinet/`;
    return { slug: 'koshi', urls: { cabinet, former }, members: cabinetTable(await get(cabinet)), cmPage: null, former: formerTable(await get(former), 1), formed: [] };
  },
  async madhesh() {
    const cabinet = `${base('madhesh')}/pages/council-of-ministers/`;
    const cm = `${base('madhesh')}/minister-detail/`;
    return { slug: 'madhesh', urls: { cabinet, cm }, members: cabinetTable(await get(cabinet)), cmPage: cmFromPage(await get(cm)), former: [], formed: [] };
  },
  async bagmati() {
    const cabinet = `${base('bagamati')}/pages/ministeriality-establishment/`;
    const formerUrl = `${base('bagamati')}/former-minister`;
    const page = await get(formerUrl);
    // "६. माननीय X" lines, each followed by "<from> देखि <to>" where the office gives dates.
    const t = text(page.replace(/<script[\s\S]*?<\/script>/g, ' ')).replace(/\s+/g, ' ');
    const rows = [...t.matchAll(/(\d+|[०-९]+)\.\s*माननीय\s+([^०-९\d]+?)\s+(?=(?:[०-९\d]{4}\/|[०-९\d]+\.\s*माननीय|बागमती प्रदेश सरकार))((?:[०-९\d/]+ देखि [०-९\d/]+)?)/g)]
      .map((m) => { const d = bsDates(m[3].replace(/\//g, '।')); return { n: +latin(m[1]), ne: provinceName(m[2]), from: d[0] ?? null, to: d[1] ?? null }; })
      .sort((a, b) => a.n - b.n).map(({ ne, from, to }) => ({ ne, from, to }));
    return { slug: 'bagmati', urls: { cabinet, former: formerUrl }, members: cabinetTable(await get(cabinet)), cmPage: null, former: rows, formed: [] };
  },
  async gandaki() {
    const cabinet = `${base('gandaki')}/ministries`;
    const html = await get(cabinet);
    const members: ProvinceMember[] = [];
    for (const r of tableRows(html, 'मन्त्रालयहरु')) {
      if (r.length < 4) continue;
      const m = r[3].match(/^(.+?)\s+माननीय\s+(.+)$/);
      const ro = m && role(m[2]);
      if (!m || !ro) continue;
      members.push({ role: ro, ne: provinceName(m[1]), portfolios: portfolios(r[1].replace(/\s*पोखरा नेपाल\s*$/, '')) });
    }
    return { slug: 'gandaki', urls: { cabinet }, members, cmPage: null, former: [], formed: [] };
  },
  async lumbini() {
    const cabinet = `${base('lumbini')}/pages/minister-council`;
    const html = await get(cabinet);
    // The table is filled in the browser from an array written into the page.
    const arr = decode(html.match(/const data = \[([\s\S]*?)\];/)?.[1] ?? '');
    const members: ProvinceMember[] = [];
    for (const o of arr.matchAll(/\{([^}]*)\}/g)) {
      const f = (k: string) => o[1].match(new RegExp(`${k}:\\s*"([^"]*)"`))?.[1] ?? '';
      const ro = role(f('position'));
      if (ro) members.push({ role: ro, ne: provinceName(f('name')), portfolios: portfolios(f('ministry')) });
    }
    const formed = bsDates(text(html).match(/गठन\/पुनर्गठन मितिः?\s*([^A-Za-z]{0,80})/)?.[1] ?? '');
    return { slug: 'lumbini', urls: { cabinet }, members, cmPage: null, former: [], formed };
  },
  async karnali() {
    const cabinet = `${base('karnali')}/pages/cabinet-composition-8/`;
    const cm = `${base('karnali')}/minister-detail/`;
    const former = `${base('karnali')}/pages/former-chief-ministers-9/`;
    return { slug: 'karnali', urls: { cabinet, cm, former }, members: cabinetTable(await get(cabinet)), cmPage: cmFromPage(await get(cm)), former: formerTable(await get(former), 2), formed: [] };
  },
  async sudurpashchim() {
    const cabinet = `${base('sudurpashchim')}/pages/focal-formation-25`;
    const html = await get(cabinet);
    const formed = bsDates(text(html).match(/गठन मितिः?([\s\S]{0,300})/)?.[1] ?? '');
    return { slug: 'sudurpashchim', urls: { cabinet }, members: cabinetTable(html), cmPage: null, former: [], formed };
  },
};

async function main() {
  let before: { asOf: string; provinces: Array<ProvinceRead & { read: string }> } | null = null;
  try { before = JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* first run */ }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());
  const problems: string[] = [];
  const provinces = [];
  for (const [slug, read] of Object.entries(READERS)) {
    const old = before?.provinces.find((p) => p.slug === slug);
    try {
      const p = await read();
      if (p.members.some((m) => !m.ne)) throw new Error('a member without a name');
      const same = old && JSON.stringify({ ...old, read: undefined }) === JSON.stringify({ ...p, read: undefined });
      provinces.push({ ...p, read: same ? old.read : today });
      console.log(`${slug}: ${p.members.length} in the cabinet list, chief minister page ${p.cmPage ?? '-'}, ${p.former.length} in the list of chief ministers`);
    } catch (e) {
      problems.push(`${slug}: ${(e as Error).message}`);
      if (old) provinces.push(old);
    }
  }
  if (problems.length) console.error(`Not read (kept as before):\n${problems.join('\n')}`);
  if (provinces.length < 7) { console.error('Not written: some provinces have never been read.'); process.exit(1); }
  if (before && JSON.stringify(before.provinces) === JSON.stringify(provinces)) { console.log(`No change, as of ${before.asOf}.`); return; }
  writeFileSync(OUT, `${JSON.stringify({ source: 'The Offices of the Chief Minister and Council of Ministers of the seven provinces', asOf: today, provinces }, null, 1)}\n`);
  console.log('Written.');
}

main().catch((e) => { console.error(e); process.exit(1); });
