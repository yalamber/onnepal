import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbersFresh } from '@/lib/db/queries/daily';
import { getKalimatiFresh, getQuakesFresh, getHistory } from '@/lib/db/queries/open-data';
import { fetchForexHistory } from '@/lib/nepal-data';
import { DATASET_SOURCES } from '@/lib/open-data';
import type { Database } from '@/lib/db';

// Public read-only dataset API: /api/data/<slug>. Envelope:
// { dataset, updatedAt, source: {name,url,license}, data }.
// Unknown slugs return a 404 JSON response (never throw — vinext turns
// thrown notFound() into a 500).

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=300, s-maxage=300',
  'Access-Control-Allow-Origin': '*',
};

type DatasetResult = { updatedAt: number | null; data: unknown } | null;

async function loadDataset(slug: string, db: Database, now: Date): Promise<DatasetResult> {
  switch (slug) {
    case 'forex': {
      const [snap, history] = await Promise.all([
        getNumbersFresh(db, now),
        fetchForexHistory('USD', now, 30),
      ]);
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: { rates: snap?.numbers.forex ?? null, usdHistory: history },
      };
    }
    case 'gold': {
      const [snap, history] = await Promise.all([
        getNumbersFresh(db, now),
        getHistory(db, 'gold', 90),
      ]);
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: { today: snap?.numbers.gold ?? null, history },
      };
    }
    case 'vegetables': {
      const snap = await getKalimatiFresh(db, now);
      return { updatedAt: snap?.fetchedAt ?? null, data: { prices: snap?.rows ?? [] } };
    }
    case 'earthquakes': {
      const snap = await getQuakesFresh(db, now);
      return { updatedAt: snap?.fetchedAt ?? null, data: { quakes: snap?.quakes ?? [] } };
    }
    case 'air': {
      const [snap, history] = await Promise.all([
        getNumbersFresh(db, now),
        getHistory(db, 'air', 90),
      ]);
      return {
        updatedAt: snap?.fetchedAt ?? null,
        data: { kathmandu: snap?.numbers.kathmandu ?? null, history },
      };
    }
    default:
      return null;
  }
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const source = DATASET_SOURCES[slug];
  try {
    const db = getDb(getD1Database());
    const result = await loadDataset(slug, db, new Date());
    if (!result || !source) {
      return NextResponse.json(
        { error: `Unknown dataset '${slug}'. Datasets: ${Object.keys(DATASET_SOURCES).join(', ')}` },
        { status: 404, headers: CACHE_HEADERS },
      );
    }
    return NextResponse.json(
      { dataset: slug, updatedAt: result.updatedAt, source, data: result.data },
      { headers: CACHE_HEADERS },
    );
  } catch (err) {
    console.error(`[api/data/${slug}] failed`, err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
