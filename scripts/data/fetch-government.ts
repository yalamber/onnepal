/**
 * The Council of Ministers and the list of Nepal's prime ministers, as the Office of the Prime Minister and Council of
 * Ministers (OPMCM) publishes them, for /government and /government/prime-ministers (src/lib/government/).
 * Run once a day by the owner's scheduled task beside fetch-parliament.ts:
 *
 *   npx --yes tsx scripts/data/fetch-government.ts
 *
 * - The cabinet: https://opmcm.gov.np/pages/ministers-pages-23/ draws its cards in the browser from a spreadsheet
 *   the office publishes (a Google Sheets CSV). The page is read first to find that address, so if the office moves
 *   the sheet the script follows it; only a docs.google.com address is accepted. Kept: role, name, portfolio, the
 *   ministry's own site, and the dates the office lists for the cabinet's forming and reshuffles. Not the photos.
 * - Prime ministers: https://opmcm.gov.np/pages/former-prime-ministers/, a hand-made table. Each row's number, name,
 *   title and terms are kept as printed; src/lib/government/index.ts reads the terms.
 *
 * Writes each file only when what it holds changed (so the task opens a pull request only then). Stops without
 * writing when an answer does not look like the source: no prime minister, too few ministers, a portfolio with no
 * English name in PORTFOLIO_EN, or a short list of prime ministers.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseTable } from '../../src/lib/data-join';
import { PORTFOLIO_EN, cleanName, type CabinetFile, type CabinetMember, type PmFile, type PmRow } from '../../src/lib/government/rules';

const CABINET_PAGE = 'https://opmcm.gov.np/pages/ministers-pages-23/';
const PM_PAGE = 'https://opmcm.gov.np/pages/former-prime-ministers/';
const CABINET_OUT = 'src/lib/government/cabinet.json';
const PM_OUT = 'src/lib/government/prime-ministers.json';
const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com)' };

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

const text = (html: string) => html
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&')
  .replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim();

const toLatin = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());

async function cabinet(problems: string[]): Promise<Omit<CabinetFile, 'asOf'> | null> {
  const page = await get(CABINET_PAGE);
  const sheet = page.match(/sheetUrl\s*=\s*"([^"]+)"/)?.[1];
  if (!sheet || !/^https:\/\/docs\.google\.com\/spreadsheets\//.test(sheet)) { problems.push('cabinet: no published sheet named on the page'); return null; }
  const rows = parseTable(await get(sheet));
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => head.indexOf(name);
  const [ci, ni, mi, di, li] = ['category', 'name', 'ministry', 'description', 'link'].map(col);
  if ([ci, ni, mi].some((i) => i < 0)) { problems.push(`cabinet: unexpected columns ${head.join(', ')}`); return null; }
  const members: CabinetMember[] = [];
  let formed: string[] = [];
  for (const r of rows.slice(1)) {
    const cat = (r[ci] ?? '').trim().toLowerCase();
    const role = cat === 'prime minister' ? 'prime-minister' : cat === 'minister' ? 'minister' : cat === 'rajyaminister' ? 'minister-of-state' : null;
    if (!role) continue;
    const portfolios = (r[mi] ?? '').split(/\s*(?:;|\n)\s*/).map((p) => p.trim()).filter(Boolean);
    for (const p of portfolios) if (!PORTFOLIO_EN[p]) problems.push(`cabinet: no English for the portfolio "${p}" (add it to PORTFOLIO_EN)`);
    const site = (r[li] ?? '').trim();
    members.push({ role, ne: cleanName(r[ni] ?? ''), portfolios, site: /^https:\/\/[a-z0-9.-]+\.gov\.np\/?$/i.test(site) ? site : null });
    const dates = toLatin(r[di] ?? '').match(/\d{4}।\d{1,2}।\d{1,2}/g);
    if (dates) formed = dates.map((d) => d.split('।').map((x, i) => (i ? x.padStart(2, '0') : x)).join('-'));
  }
  const pms = members.filter((m) => m.role === 'prime-minister');
  if (pms.length !== 1) problems.push(`cabinet: ${pms.length} prime ministers`);
  if (members.filter((m) => m.role === 'minister').length < 10) problems.push('cabinet: fewer than 10 ministers');
  if (members.some((m) => !m.ne)) problems.push('cabinet: a member without a name');
  return { source: 'Office of the Prime Minister and Council of Ministers, Council of Ministers', url: CABINET_PAGE, formed, members };
}

async function primeMinisters(problems: string[]): Promise<Omit<PmFile, 'asOf'> | null> {
  const page = await get(PM_PAGE);
  const table = page.match(/<div class="[^"]*old__pmList[^"]*">([\s\S]*?)<\/table>/)?.[1];
  if (!table) { problems.push('prime ministers: no table on the page'); return null; }
  const list: PmRow[] = [];
  for (const tr of table.match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
    const cells = (tr.match(/<td[\s\S]*?<\/td>/g) ?? []).map((td) => (td.match(/<p[\s\S]*?<\/p>/g) ?? [td]).map(text).filter(Boolean));
    if (cells.length < 3) continue;
    const n = Number(toLatin(cells[0].join('')));
    const [name, title] = cells[1];
    if (!n || !name) continue;
    list.push({ n, ne: cleanName(name), titleNe: title ?? '', terms: cells[2] });
  }
  if (list.length < 35) problems.push(`prime ministers: ${list.length} rows, not about 39`);
  if (new Set(list.map((r) => r.n)).size !== list.length) problems.push('prime ministers: a number used twice');
  return { source: 'Office of the Prime Minister and Council of Ministers, former prime ministers of Nepal', url: PM_PAGE, list };
}

function writeIfChanged<T extends { asOf: string }>(out: string, next: Omit<T, 'asOf'>, what: string) {
  let before: T | null = null;
  try { before = JSON.parse(readFileSync(out, 'utf8')); } catch { /* first run */ }
  if (before) {
    const { asOf: _a, ...rest } = before;
    if (JSON.stringify(rest) === JSON.stringify(next)) { console.log(`No change: ${what}, as of ${before.asOf}.`); return; }
  }
  writeFileSync(out, `${JSON.stringify({ ...next, asOf: today() }, null, 1)}\n`);
  console.log(`Written: ${what}.`);
}

async function main() {
  const problems: string[] = [];
  const [c, p] = await Promise.all([cabinet(problems), primeMinisters(problems)]);
  if (problems.length || !c || !p) { console.error(problems.join('\n')); process.exit(1); }
  writeIfChanged<CabinetFile>(CABINET_OUT, c, `the Council of Ministers (${c.members.length} members)`);
  writeIfChanged<PmFile>(PM_OUT, p, `${p.list.length} prime ministers`);
}

main().catch((e) => { console.error(e); process.exit(1); });
