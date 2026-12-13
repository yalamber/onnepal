/**
 * Which race dates in Nepal are not yet events on OnNepal?
 *
 *   npx --yes tsx scripts/check-race-dates.ts
 *
 * Reads two lists and compares each with the site's own Sports events:
 * - the AIMS race association's page for Nepal (each member race's next edition, as its organisers
 *   confirmed it to AIMS);
 * - nepalmarathon.run's race list (its own feed, `/api/v1/events`), which also has the trail runs and
 *   charity runs that are not AIMS members.
 * It posts nothing: an admin posts events, after reading the organiser's own page.
 */
import { parseAimsCountry, parseNepalMarathon, compareRaces, type AimsRace, type NepalMarathonEvent } from '../src/lib/race-check';

const AIMS_NEPAL = 'https://aims-worldrunning.org/countries/148.html';
const NEPAL_MARATHON = 'https://nepalmarathon.run/api/v1/events';
const EVENTS = 'https://onnepal.com/api/events?category=Sports&limit=100';
const UA = 'Mozilla/5.0 (compatible; OnNepalBot/1.0; +https://onnepal.com)';

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

async function aims(): Promise<AimsRace[]> {
  const races = parseAimsCountry(await (await get(AIMS_NEPAL)).text());
  if (races.length === 0) throw new Error('No races read from the AIMS page: has its layout changed?');
  return races;
}

/** Every page of the feed, newest first; at most 10 pages, one request a second. */
async function nepalMarathon(): Promise<AimsRace[]> {
  const all: NepalMarathonEvent[] = [];
  for (let page = 1; page <= 10; page++) {
    if (page > 1) await new Promise((r) => setTimeout(r, 1000));
    const body = (await (await get(`${NEPAL_MARATHON}?page=${page}`)).json()) as {
      data?: { events?: NepalMarathonEvent[]; pagination?: { totalPages?: number } };
    };
    const events = body.data?.events;
    if (!Array.isArray(events)) throw new Error('nepalmarathon.run answered without a list of events: has its feed changed?');
    all.push(...events);
    if (page >= (body.data?.pagination?.totalPages ?? 1)) break;
  }
  return parseNepalMarathon(all);
}

async function main() {
  const { items } = (await (await get(EVENTS)).json()) as { items: Array<{ title: string; startDate: string }> };
  const today = new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10); // Nepal's date
  let todo = 0;
  let failed = false;

  const sources: Array<[string, () => Promise<AimsRace[]>]> = [
    ['AIMS (dates confirmed by the organisers)', aims],
    ['nepalmarathon.run (a race listing: confirm on the organiser\'s page)', nepalMarathon],
  ];
  for (const [label, read] of sources) {
    console.log(`\n${label}`);
    let races: AimsRace[];
    try {
      races = await read();
    } catch (e) {
      console.log(`  could not be read: ${e instanceof Error ? e.message : String(e)}`);
      failed = true;
      continue;
    }
    const report = compareRaces(races, items, today);
    if (report.length === 0) console.log('  no races ahead');
    for (const s of report) {
      const r = s.race;
      if (s.kind === 'listed') console.log(`  ok       ${r.date}  ${r.name}`);
      else if (s.kind === 'missing') console.log(`  MISSING  ${r.date}  ${r.name}  (${r.url})`);
      else if (s.kind === 'other-date') console.log(`  DIFFERS  ${r.date}  ${r.name}: OnNepal has ${s.ours.join(', ')}  (${r.url})`);
      else console.log(`           date not confirmed  ${r.name}`);
      if (s.kind === 'missing' || s.kind === 'other-date') todo++;
    }
  }
  console.log(todo ? `\n${todo} to look at. Read the organiser's own page before posting.` : '\nNothing to add.');
  if (failed) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
