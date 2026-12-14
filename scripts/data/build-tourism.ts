/**
 * Tourist arrivals and tourism earnings, from the tables transcribed in scripts/data/tourism/ (see its README
 * for the publication, table and page of every figure).
 *
 *   npx --yes tsx scripts/data/build-tourism.ts
 *
 * Writes src/lib/tourism/data.json. It checks what the publication itself should hold (air + land = total each
 * year, the twelve months = the year) and stops if they disagree: a transcription slip, not a figure to publish.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = 'scripts/data/tourism';
const OUT = 'src/lib/tourism/data.json';

function csv(name: string): Array<Record<string, string>> {
  const text = readFileSync(`${DIR}/${name}`, 'utf8').trim();
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { cells.push(cur); cur = ''; } else cur += c;
    }
    cells.push(cur);
    rows.push(cells);
  }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const n = (s: string): number | null => (s.trim() === '' ? null : Number(s));
const COUNTRY: Record<string, string> = { 'U.K.': 'United Kingdom', 'U.S.A.': 'United States', 'Total (all nationalities)': 'Total' };

const yearly = csv('arrivals-yearly.csv').map((r) => ({
  year: Number(r.year), total: n(r.total_arrivals)!, air: n(r.by_air), land: n(r.by_land),
  india: n(r.indian_arrivals), others: n(r.third_country_arrivals), stayDays: n(r.average_length_of_stay_days),
}));
const monthly = csv('arrivals-monthly.csv').map((r) => ({ year: Number(r.year), month: Number(r.month), arrivals: Number(r.arrivals), final: r.status === 'final' }));
const nationality = csv('arrivals-by-nationality.csv').map((r) => ({ year: Number(r.year), country: COUNTRY[r.country] ?? r.country, arrivals: Number(r.arrivals), note: r.note || undefined }));
const earnings = csv('earnings-fiscal.csv').map((r) => ({
  fiscalYear: r.fiscal_year_bs, fiscalYearAd: r.fiscal_year_ad, nprMillion: Number(r.tourism_earnings_npr_million),
  nprPerUsd: Number(r.average_npr_per_usd), usdMillion: Number(r.tourism_earnings_usd_million), partial: r.partial_year || undefined,
}));

const problems: string[] = [];
for (const y of yearly) {
  if (y.air != null && y.land != null && y.air + y.land !== y.total) problems.push(`${y.year}: air + land ≠ total`);
  const months = monthly.filter((m) => m.year === y.year);
  if (months.length === 12 && months.reduce((s, m) => s + m.arrivals, 0) !== y.total) problems.push(`${y.year}: months ≠ year`);
}
for (const r of [...yearly, ...monthly, ...nationality, ...earnings]) for (const [k, v] of Object.entries(r)) if (typeof v === 'number' && !Number.isFinite(v)) problems.push(`not a number: ${k} in ${JSON.stringify(r)}`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

writeFileSync(OUT, `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), edition: 'Nepal Tourism Statistics 2025', yearly, monthly, nationality, earnings }, null, 1)}\n`);
console.log(`${yearly.length} years, ${monthly.length} months, ${nationality.length} nationality rows, ${earnings.length} fiscal years → ${OUT}`);
