/**
 * Writes src/lib/rivers/normals.json: for each river point, what the flood
 * model itself has had there over a run of past years (monthly means, the
 * typical year's highest day, the highest day of all). These are the
 * yardsticks for "usual for the month" and "as high as a typical year".
 *
 * The service counts a long history as many requests (about 400 for 15
 * years at one point; the allowance is 600 a minute, 5,000 an hour and
 * 10,000 a day), so this goes one river at a time, slowly, keeps what it
 * has, and can be run again to carry on:
 *   npx --yes tsx scripts/data/build-river-normals.ts            # rivers not done yet
 *   npx --yes tsx scripts/data/build-river-normals.ts koshi arun # just these (again)
 * Data: Copernicus GloFAS v4 through Open-Meteo's flood service (CC BY 4.0).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { RIVER_POINTS } from '../../src/lib/rivers/points';
import type { RiverNormal, RiverNormals } from '../../src/lib/rivers';

// Whole calendar years, all inside the model's consolidated record (which ends in mid 2022).
const FROM = 2008;
const TO = 2021;
const OUT = new URL('../../src/lib/rivers/normals.json', import.meta.url);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const round = (n: number) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);

async function normalFor(lat: number, lon: number): Promise<RiverNormal> {
  const q = new URLSearchParams({ latitude: String(lat), longitude: String(lon), daily: 'river_discharge', start_date: `${FROM}-01-01`, end_date: `${TO}-12-31`, timezone: 'GMT' });
  const res = await fetch(`https://flood-api.open-meteo.com/v1/flood?${q}`, { headers: { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' } });
  if (!res.ok) throw new Error(`the service answered ${res.status}`);
  const json = (await res.json()) as { latitude: number; longitude: number; daily: { time: string[]; river_discharge: Array<number | null> } };
  if (Math.abs(json.latitude - lat) > 0.03 || Math.abs(json.longitude - lon) > 0.03) throw new Error(`answered for ${json.latitude}, ${json.longitude}`);
  const sums = Array.from({ length: 12 }, () => ({ total: 0, n: 0 }));
  const peaks = new Map<number, number>();
  let days = 0;
  json.daily.time.forEach((t, i) => {
    const v = json.daily.river_discharge[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return;
    days++;
    const m = sums[Number(t.slice(5, 7)) - 1];
    m.total += v; m.n++;
    const year = Number(t.slice(0, 4));
    peaks.set(year, Math.max(peaks.get(year) ?? 0, v));
  });
  const expected = (TO - FROM + 1) * 365;
  if (days < expected * 0.98) throw new Error(`only ${days} days of ${expected}: too many gaps to call it normal`);
  const yearly = [...peaks.entries()].sort((a, b) => a[1] - b[1]);
  const mid = yearly.length / 2;
  const yearlyPeak = yearly.length % 2 ? yearly[Math.floor(mid)][1] : (yearly[mid - 1][1] + yearly[mid][1]) / 2;
  const [highestYear, highest] = yearly[yearly.length - 1];
  return { months: sums.map((m) => round(m.total / m.n)), yearlyPeak: round(yearlyPeak), highest: round(highest), highestYear };
}

async function main() {
  const out: RiverNormals & { built: string } = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { built: '', from: FROM, to: TO, points: {} };
  if (out.from !== FROM || out.to !== TO) throw new Error(`normals.json covers ${out.from} to ${out.to}; delete it to rebuild for ${FROM} to ${TO}`);
  const asked = process.argv.slice(2);
  const todo = RIVER_POINTS.filter((p) => (asked.length ? asked.includes(p.id) : !out.points[p.id]));
  for (const [i, p] of todo.entries()) {
    if (i > 0) await sleep(65_000); // one long history a minute stays under the per-minute allowance
    try {
      out.points[p.id] = await normalFor(p.lat, p.lon);
    } catch (e) {
      console.error(`${p.id}: stopped (${e instanceof Error ? e.message : e}). Run again later to carry on.`);
      break;
    }
    out.built = new Date().toISOString().slice(0, 10);
    writeFileSync(OUT, `${JSON.stringify(out, null, 1)}\n`);
    const n = out.points[p.id];
    console.log(`${p.id}: mean ${round(n.months.reduce((a, b) => a + b, 0) / 12)} m³/s, typical yearly peak ${n.yearlyPeak}, highest ${n.highest} in ${n.highestYear}`);
  }
  const left = RIVER_POINTS.filter((p) => !out.points[p.id]).map((p) => p.id);
  console.log(left.length ? `Still to do: ${left.join(', ')}` : 'All rivers done.');
}

main().catch((e) => { console.error(e); process.exit(1); });
