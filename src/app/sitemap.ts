import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { events, places } from '@/lib/db/schema';
import { getPublishedVoices } from '@/lib/db/queries/voices';
import { eq, desc } from 'drizzle-orm';

export default async function sitemap() {
  const staticPages = [
    { url: 'https://onnepal.com', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 1 },
    // Open data portal
    { url: 'https://onnepal.com/data', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.95 },
    { url: 'https://onnepal.com/map', lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.9 },
    ...['forex', 'gold', 'vegetables', 'fuel', 'air', 'weather', 'earthquakes', 'fires', 'economy'].map((slug) => ({
      url: `https://onnepal.com/data/${slug}`,
      lastModified: new Date(),
      changeFrequency: (slug === 'economy' ? 'monthly' : 'daily') as 'monthly' | 'daily',
      priority: 0.9,
    })),
    ...['news', 'festivals', 'voices', 'diaspora', 'embassies', 'cities'].map((section) => ({
      url: `https://onnepal.com/${section}`,
      lastModified: new Date(),
      changeFrequency: 'daily' as const,
      priority: 0.85,
    })),
    { url: 'https://onnepal.com/events', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.8 },
    { url: 'https://onnepal.com/places', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.8 },
    { url: 'https://onnepal.com/login', changeFrequency: 'monthly' as const, priority: 0.3 },
    { url: 'https://onnepal.com/signup', changeFrequency: 'monthly' as const, priority: 0.3 },
  ];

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
    for (const v of voices) {
      dynamicPages.push({ url: `https://onnepal.com/voices/${v.slug}`, lastModified: new Date(v.publishedAt ?? Date.now()), changeFrequency: 'weekly', priority: 0.7 });
    }
  } catch {}

  return [...staticPages, ...dynamicPages];
}
