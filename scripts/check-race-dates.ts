/**
 * Which confirmed race dates in Nepal are not yet events on OnNepal?
 *
 *   npx --yes tsx scripts/check-race-dates.ts
 *
 * Reads the AIMS race association's page for Nepal (each race's next edition, as its organisers
 * confirmed it to AIMS) and the site's own Sports events, and prints what is missing or differs.
 * It posts nothing: an admin posts events, after reading the organiser's own page.
 */
import { parseAimsCountry, compareRaces } from '../src/lib/race-check';

const AIMS_NEPAL = 'https://aims-worldrunning.org/countries/148.html';
const EVENTS = 'https://onnepal.com/api/events?category=Sports&limit=100';
const UA = 'Mozilla/5.0 (compatible; OnNepalBot/1.0; +https://onnepal.com)';

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

async function main() {
  const races = parseAimsCountry(await (await get(AIMS_NEPAL)).text());
  if (races.length === 0) throw new Error('No races read from the AIMS page: has its layout changed?');
  const { items } = (await (await get(EVENTS)).json()) as { items: Array<{ title: string; startDate: string }> };
  const today = new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10); // Nepal's date
  const report = compareRaces(races, items, today);

  for (const s of report) {
    const r = s.race;
    if (s.kind === 'listed') console.log(`ok       ${r.date}  ${r.name}`);
    else if (s.kind === 'missing') console.log(`MISSING  ${r.date}  ${r.name}  (${r.url})`);
    else if (s.kind === 'other-date') console.log(`DIFFERS  ${r.date}  ${r.name}: OnNepal has ${s.ours.join(', ')}  (${r.url})`);
    else console.log(`         date not confirmed  ${r.name}`);
  }
  const todo = report.filter((s) => s.kind === 'missing' || s.kind === 'other-date').length;
  console.log(todo ? `\n${todo} to look at. Read the organiser's own page before posting.` : '\nNothing to add.');
}

main().catch((e) => { console.error(e); process.exit(1); });
