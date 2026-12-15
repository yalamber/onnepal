/**
 * Reads a race's full file (public/data/elections/...) on the server: through the worker's assets binding in
 * production, over HTTP from the dev server locally. Null when it cannot be read; callers say so rather than
 * claiming the race has no candidates.
 */
import { headers } from 'next/headers';
import { getAssets } from '@/lib/cloudflare';
import type { HorCandidate, LocalCandidate } from './index';

export interface ConstituencyFile { slug: string; nameEn: string; nameNe: string; district: string; province: string; validVotes: number; candidates: HorCandidate[] }
export interface LocalLevelFile {
  slug: string; name: string; boundaryName?: string; nameNe: string; type: string; district: string; province: string;
  posts: Array<{ post: string; candidates: LocalCandidate[] }>;
  wardChairs: Array<{ ward: number; candidates: LocalCandidate[] }>;
}

async function readAsset<T>(path: string): Promise<T | null> {
  try {
    const h = await headers();
    const host = h.get('host') ?? 'onnepal.com';
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
    // The assets binding reads by path, whatever the host; only the local dev server is asked over HTTP.
    const url = new URL(path, local ? `http://${host}` : 'https://onnepal.com');
    const assets = getAssets();
    let res = assets ? await assets.fetch(new Request(url)) : null;
    if ((!res || !res.ok) && local) res = await fetch(url);
    if (!res || !res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const SAFE = /^[a-z0-9-]{1,120}$/;
export const readConstituency = (slug: string) => (SAFE.test(slug) ? readAsset<ConstituencyFile>(`/data/elections/hor2026/${slug}.json`) : Promise.resolve(null));
/** The 6,743 ward chairs elected in 2022, one row each (built by scripts/data/build-elections.ts). */
export interface WardChair {
  id: number; level: string; ward: number; en: string; ne: string; enByOnNepal: boolean; partyEn: string; partyNe: string;
  votes: number; unopposed: boolean; gender: string | null; age: number | null; candidates: number;
}
interface WardChairFile { built: string; columns: string[]; rows: Array<[number, string, number, string, string, 0 | 1, string, string, number, 0 | 1, string | null, number | null, number]> }

// Kept for the life of the worker once read (the file only changes with a deploy). Only the result is shared: each
// request reads for itself until then, so one cancelled request cannot leave the others waiting on its read.
let wardChairsCache: WardChair[] | null = null;
export async function readWardChairs(): Promise<WardChair[] | null> {
  if (wardChairsCache) return wardChairsCache;
  const f = await readAsset<WardChairFile>('/data/elections/local2022-ward-chairs.json');
  if (!f) return null;
  wardChairsCache = f.rows.map(([id, level, ward, en, ne, byUs, partyEn, partyNe, votes, unopposed, gender, age, candidates]) => ({
    id, level, ward, en, ne, enByOnNepal: byUs === 1, partyEn, partyNe, votes, unopposed: unopposed === 1, gender, age, candidates,
  }));
  return wardChairsCache;
}

export const readPaConstituency = (slug: string) => (SAFE.test(slug) ? readAsset<ConstituencyFile>(`/data/elections/pa2022/${slug}.json`) : Promise.resolve(null));
export const readLocalLevel = (slug: string) => (SAFE.test(slug) ? readAsset<LocalLevelFile>(`/data/elections/local2022/${slug}.json`) : Promise.resolve(null));
