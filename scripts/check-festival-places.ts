/**
 * Rereads the coordinates of every festival place from Wikidata and lists any
 * that have moved more than 150 m from what src/lib/festival-places.ts holds.
 *
 *   npx --yes tsx scripts/check-festival-places.ts
 *
 * It changes nothing. A moved point is read by eye (Wikidata is edited by
 * anyone) before the table and PLACES_CHECKED are updated.
 */
import { FESTIVAL_PLACES, PLACES_CHECKED, type FestivalPlace } from '../src/lib/festival-places';

const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';
const LIMIT_M = 150;

function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

async function main() {
  const byItem = new Map<string, FestivalPlace>();
  for (const p of Object.values(FESTIVAL_PLACES).flat()) byItem.set(p.wikidata, p);
  const ids = [...byItem.keys()];
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims|labels&languages=en&ids=${ids.join('|')}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Wikidata answered ${res.status}`);
  const json = (await res.json()) as { entities: Record<string, { labels?: { en?: { value: string } }; claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: { latitude: number; longitude: number; id?: string } } } }>> }> };

  let problems = 0;
  for (const [id, ours] of byItem) {
    const item = json.entities[id];
    const at = item?.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
    const country = item?.claims?.P17?.map((c) => c.mainsnak?.datavalue?.value?.id) ?? [];
    const label = item?.labels?.en?.value ?? '(no label)';
    if (!at) { problems++; console.log(`✗ ${id} ${ours.name}: Wikidata has no coordinates now (${label})`); continue; }
    const d = metres(ours, { lat: at.latitude, lon: at.longitude });
    const inNepal = country.includes('Q837');
    if (d > LIMIT_M || !inNepal) {
      problems++;
      console.log(`✗ ${id} ${ours.name}: ${Math.round(d)} m from Wikidata's ${at.latitude.toFixed(5)}, ${at.longitude.toFixed(5)} (${label})${inNepal ? '' : '; not marked as in Nepal'}`);
    } else {
      console.log(`✓ ${id} ${ours.name} (${label}, ${Math.round(d)} m)`);
    }
  }
  console.log(`\n${byItem.size} places, last checked ${PLACES_CHECKED}: ${problems ? `${problems} to look at` : 'all where Wikidata has them'}.`);
  if (problems) process.exitCode = 1;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
