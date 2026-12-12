import { RIVER_POINTS } from './points';
import { parseRiverFlows, riverFlowsUrl, type RiverFlow } from './index';

/** Fewer rivers than this in an answer and it is not kept: three rivers must not replace twenty. */
const ENOUGH = Math.ceil(RIVER_POINTS.length * 0.75);

/**
 * Today's modelled flows and the week ahead for every river point, in one
 * request. Like the other fetchers: 20 s at most, never throws, null when
 * the service fails or answers with too little to stand for the list.
 */
export async function fetchRiverFlows(today: string): Promise<RiverFlow[] | null> {
  try {
    const res = await fetch(riverFlowsUrl(RIVER_POINTS), {
      headers: { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`open-meteo flood ${res.status}`);
    const flows = parseRiverFlows(RIVER_POINTS, await res.json(), today);
    return flows.length >= ENOUGH ? flows : null;
  } catch (err) {
    console.error('[open-data] river flows failed', err instanceof Error ? err.message : err);
    return null;
  }
}
