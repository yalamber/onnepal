import { isWholeAnswer, neighboursUrl, parseNeighbours, type NeighbourRow } from './neighbours';

/**
 * Nepal and its neighbours from the World Bank, in one request. Like the
 * other fetchers: never throws, null when the service fails or answers with
 * too little. The service is slow for a request it has not seen lately (100
 * seconds on the day this was written, against a fifth of a second once it
 * had), so only the hourly cron calls this, with a minute to wait, and tries
 * again on its next run. Pages read the stored copy and never wait on it.
 */
export async function fetchNeighbours(now: Date): Promise<NeighbourRow[] | null> {
  try {
    const res = await fetch(neighboursUrl(now), {
      headers: { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' },
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`worldbank ${res.status}`);
    const payload = await res.json();
    // A refusal comes with status 200 and a message in place of rows.
    const refused = (Array.isArray(payload) ? (payload[0] as { message?: unknown } | undefined)?.message : null) ?? null;
    if (refused) console.error('[open-data] world bank refused the neighbours request', JSON.stringify(refused).slice(0, 300));
    const rows = parseNeighbours(payload);
    if (!isWholeAnswer(rows)) {
      console.error('[open-data] world bank neighbours answer too thin to keep');
      return null;
    }
    return rows;
  } catch (err) {
    console.error('[open-data] world bank neighbours failed', err instanceof Error ? err.message : err);
    return null;
  }
}
