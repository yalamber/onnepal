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
    const rows = parseNeighbours(await res.json());
    return isWholeAnswer(rows) ? rows : null;
  } catch (err) {
    console.error('[open-data] world bank neighbours failed', err instanceof Error ? err.message : err);
    return null;
  }
}
