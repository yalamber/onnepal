import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { events, places } from '@/lib/db/schema';
import { getPublishedVoices } from '@/lib/db/queries/voices';
import { eq, desc } from 'drizzle-orm';
import { staticSitemapPaths } from '@/lib/sitemap-paths';
import { listApprovedTreks } from '@/lib/db/queries/shared-treks';

export default async function sitemap() {
  const now = new Date();
  const staticPages = staticSitemapPaths().map((p) => ({
    url: `https://onnepal.com${p.path === '/' ? '' : p.path}`,
    lastModified: now,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));

  const dynamicPages: Array<{ url: string; lastModified: Date; changeFrequency: 'daily' | 'weekly'; priority: number }> = [];

  try {
    const d1 = getD1Database();
    const db = getDb(d1);

    const [upcomingEvents, activePlaces, voices] = await Promise.all([
      db.select({ id: events.id, updatedAt: events.updatedAt })
        .from(events).where(eq(events.status, 'upcoming')).orderBy(desc(events.createdAt)).limit(500),
      db.select({ id: places.id, updatedAt: places.updatedAt })
        .from(places).where(eq(places.status, 'active')).orderBy(desc(places.createdAt)).limit(500),
      getPublishedVoices(db, { limit: 1000 }),
    ]);

    for (const e of upcomingEvents) {
      dynamicPages.push({ url: `https://onnepal.com/events/${e.id}`, lastModified: e.updatedAt, changeFrequency: 'daily', priority: 0.6 });
    }
    for (const p of activePlaces) {
      dynamicPages.push({ url: `https://onnepal.com/places/${p.id}`, lastModified: p.updatedAt, changeFrequency: 'daily', priority: 0.6 });
    }
    for (const t of await listApprovedTreks(db)) {
      dynamicPages.push({ url: `https://onnepal.com/treks/shared/${t.slug}`, lastModified: new Date((t.reviewedAt ?? t.createdAt) * 1000), changeFrequency: 'weekly', priority: 0.6 });
    }
    for (const v of voices) {
      dynamicPages.push({ url: `https://onnepal.com/voices/${v.slug}`, lastModified: new Date(v.publishedAt ?? Date.now()), changeFrequency: 'weekly', priority: 0.7 });
    }
  } catch {}

  return [...staticPages, ...dynamicPages];
}
