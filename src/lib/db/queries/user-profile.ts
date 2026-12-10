import { eq, and, desc, sql } from 'drizzle-orm';
import { users, events, places, voices } from '../schema';
import type { Database } from '../index';

export async function getUserPublicProfile(db: Database, userId: string) {
  const result = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      bio: users.bio,
      avatarUrl: users.avatarUrl,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return result[0] || null;
}

export async function getUserPublicProfileByUsername(db: Database, username: string) {
  const result = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      bio: users.bio,
      avatarUrl: users.avatarUrl,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);
  return result[0] || null;
}

/** What a member has published: guides, plus any events and places they posted. */
export async function getUserListings(db: Database, userId: string) {
  const [voiceRows, eventRows, placeRows] = await Promise.all([
    db
      .select({ id: voices.id, slug: voices.slug, title: voices.title, excerpt: voices.excerpt, category: voices.category, publishedAt: voices.publishedAt })
      .from(voices)
      .where(and(eq(voices.userId, userId), eq(voices.status, 'published')))
      .orderBy(desc(voices.publishedAt))
      .limit(20),
    db
      .select({
        id: events.id,
        title: events.title,
        category: events.category,
        startDate: events.startDate,
        location: events.location,
        venue: events.venue,
        imageUrls: events.imageUrls,
        createdAt: events.createdAt,
      })
      .from(events)
      .where(
        and(
          eq(events.userId, userId),
          sql`${events.status} IN ('upcoming', 'ongoing')`
        )
      )
      .orderBy(events.startDate)
      .limit(10),

    db
      .select({
        id: places.id,
        title: places.title,
        category: places.category,
        location: places.location,
        imageUrls: places.imageUrls,
        createdAt: places.createdAt,
      })
      .from(places)
      .where(and(eq(places.userId, userId), eq(places.status, 'active')))
      .orderBy(desc(places.createdAt))
      .limit(10),
  ]);

  return { voices: voiceRows, events: eventRows, places: placeRows };
}
