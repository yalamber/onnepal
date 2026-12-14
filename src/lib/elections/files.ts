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
export const readLocalLevel = (slug: string) => (SAFE.test(slug) ? readAsset<LocalLevelFile>(`/data/elections/local2022/${slug}.json`) : Promise.resolve(null));
