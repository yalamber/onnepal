import { eq, and, sql, inArray } from 'drizzle-orm';
import { events, users } from '../schema';
import type { Database } from '../index';
import { generateId } from '@/lib/utils';
import { kathmanduDayIso } from '@/lib/festivals';
import { citiesBehindNepal } from '@/lib/nepal-cities';
import { addDays } from '@/lib/whats-on';

/**
 * An event whose last day has not passed. Nobody marks an event "completed", so lists go by this
 * and not by status alone. It goes by Nepal's date, except in a city abroad where the date is
 * still the day before: an event there stays until its own midnight. The SQL twin of `eventIsOver`.
 * Town names are compared as stored (they are picked from a list, so they match it exactly).
 */
export function notOver(now: Date) {
  const today = kathmanduDayIso(now);
  const behind = citiesBehindNepal(now);
  const current = sql`(${events.startDate} >= ${today} OR ${events.endDate} >= ${today})`;
  if (behind.length === 0) return current;
  const yesterday = addDays(today, -1);
  return sql`(${current} OR ((${events.startDate} >= ${yesterday} OR ${events.endDate} >= ${yesterday}) AND ${inArray(events.city, behind)}))`;
}

interface EventFilters {
  category?: string;
  search?: string;
  location?: string;
  city?: string;
  page: number;
  limit: number;
}

export async function getEvents(
  db: Database,
  { category, search, location, city, page, limit }: EventFilters,
  now: Date = new Date(),
) {
  const conditions = [
    sql`${events.status} IN ('upcoming', 'ongoing')`,
    notOver(now),
  ];

  if (category) conditions.push(eq(events.category, category));
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      sql`(${events.title} LIKE ${pattern} COLLATE NOCASE OR ${events.description} LIKE ${pattern} COLLATE NOCASE)`
    );
  }
  if (location) {
    conditions.push(sql`${events.location} LIKE ${`%${location}%`} COLLATE NOCASE`);
  }
  if (city) {
    conditions.push(eq(events.city, city));
  }

  const offset = (page - 1) * limit;

  return db
    .select({
      id: events.id,
      title: events.title,
      description: events.description,
      category: events.category,
      startDate: events.startDate,
      endDate: events.endDate,
      startTime: events.startTime,
      endTime: events.endTime,
      venue: events.venue,
      location: events.location,
      city: events.city,
      ticketPrice: events.ticketPrice,
      imageUrls: events.imageUrls,
      status: events.status,
      createdAt: events.createdAt,
      userName: users.displayName,
    })
    .from(events)
    .leftJoin(users, eq(events.userId, users.id))
    .where(and(...conditions))
    .orderBy(events.startDate)
    .limit(limit)
    .offset(offset);
}

/**
 * Events that overlap a span of days (YYYY-MM-DD), for "what's on". Chosen by
 * their dates: an event whose day has passed is left out whatever its status says.
 */
/**
 * Events whose last day has passed (the complement of `notOver`), latest first, for the "Past events"
 * list. Cancelled ones are left out. `category` is the stored category name.
 */
export async function getPastEvents(db: Database, now: Date, opts: { category?: string; limit?: number } = {}) {
  const conditions = [sql`${events.status} != 'cancelled'`, // An event with no end date makes `notOver` NULL rather than false; NULL counts as "not current".
    sql`NOT COALESCE(${notOver(now)}, 0)`];
  if (opts.category) conditions.push(eq(events.category, opts.category));
  return db
    .select({
      id: events.id,
      title: events.title,
      startDate: events.startDate,
      endDate: events.endDate,
      city: events.city,
      venue: events.venue,
    })
    .from(events)
    .where(and(...conditions))
    .orderBy(sql`${events.startDate} DESC`)
    .limit(opts.limit ?? 30);
}

export type PastEvent = Awaited<ReturnType<typeof getPastEvents>>[number];

export async function getEventsBetween(db: Database, from: string, to: string) {
  return db
    .select({
      id: events.id,
      title: events.title,
      startDate: events.startDate,
      endDate: events.endDate,
      city: events.city,
      venue: events.venue,
      status: events.status,
    })
    .from(events)
    .where(and(
      sql`${events.status} IN ('upcoming', 'ongoing')`,
      // Either date on or after `from`: an end typed before its start (or left as '') must not hide
      // an event the builder would still show on its start day.
      sql`(${events.startDate} >= ${from} OR ${events.endDate} >= ${from})`,
      sql`${events.startDate} <= ${to}`,
    ))
    .orderBy(events.startDate)
    .limit(200);
}

export async function getEventsCount(
  db: Database,
  { category, search, location, city }: { category?: string; search?: string; location?: string; city?: string },
  now: Date = new Date(),
) {
  const conditions = [sql`${events.status} IN ('upcoming', 'ongoing')`, notOver(now)];
  if (category) conditions.push(eq(events.category, category));
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      sql`(${events.title} LIKE ${pattern} COLLATE NOCASE OR ${events.description} LIKE ${pattern} COLLATE NOCASE)`
    );
  }
  if (location) conditions.push(sql`${events.location} LIKE ${`%${location}%`} COLLATE NOCASE`);
  if (city) conditions.push(eq(events.city, city));

  const result = await db.select({ count: sql<number>`count(*)` }).from(events).where(and(...conditions));
  return result[0]?.count ?? 0;
}

export async function getEventById(db: Database, id: string) {
  const result = await db
    .select({
      id: events.id,
      userId: events.userId,
      title: events.title,
      description: events.description,
      category: events.category,
      startDate: events.startDate,
      endDate: events.endDate,
      startTime: events.startTime,
      endTime: events.endTime,
      venue: events.venue,
      location: events.location,
      city: events.city,
      ticketPrice: events.ticketPrice,
      ticketUrl: events.ticketUrl,
      contactPhone: events.contactPhone,
      contactWhatsapp: events.contactWhatsapp,
      imageUrls: events.imageUrls,
      status: events.status,
      createdAt: events.createdAt,
      userName: users.displayName,
    })
    .from(events)
    .leftJoin(users, eq(events.userId, users.id))
    .where(eq(events.id, id))
    .limit(1);
  return result[0] || null;
}

export async function createEvent(
  db: Database,
  userId: string,
  data: {
    title: string;
    description?: string;
    category: string;
    startDate: string;
    endDate?: string;
    startTime?: string;
    endTime?: string;
    venue?: string;
    location?: string;
    city?: string;
    ticketPrice?: string;
    ticketUrl?: string;
    contactPhone?: string;
    contactWhatsapp?: string;
    imageUrls?: string[];
  }
) {
  const id = generateId();
  const now = new Date();

  await db.insert(events).values({
    id,
    userId,
    title: data.title,
    description: data.description || null,
    category: data.category,
    startDate: data.startDate,
    endDate: data.endDate || null,
    startTime: data.startTime || null,
    endTime: data.endTime || null,
    venue: data.venue || null,
    location: data.location || null,
    city: data.city || null,
    ticketPrice: data.ticketPrice || null,
    ticketUrl: data.ticketUrl || null,
    contactPhone: data.contactPhone || null,
    contactWhatsapp: data.contactWhatsapp || null,
    imageUrls: data.imageUrls ? JSON.stringify(data.imageUrls) : null,
    status: 'upcoming',
    createdAt: now,
    updatedAt: now,
  });
  return { id };
}

export async function deleteEvent(db: Database, id: string, userId: string) {
  await db.delete(events).where(and(eq(events.id, id), eq(events.userId, userId)));
}

interface UpdateEventData {
  title?: string;
  description?: string | null;
  category?: string;
  startDate?: string;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  venue?: string | null;
  location?: string | null;
  city?: string;
  ticketPrice?: string | null;
  ticketUrl?: string | null;
  contactPhone?: string | null;
  contactWhatsapp?: string | null;
  imageUrls?: string[] | null;
  status?: string;
}

export async function updateEvent(
  db: Database, id: string, userId: string,
  data: UpdateEventData
) {
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (data.title !== undefined) updates.title = data.title;
  if (data.description !== undefined) updates.description = data.description;
  if (data.category !== undefined) updates.category = data.category;
  if (data.startDate !== undefined) updates.startDate = data.startDate;
  if (data.endDate !== undefined) updates.endDate = data.endDate;
  if (data.startTime !== undefined) updates.startTime = data.startTime;
  if (data.endTime !== undefined) updates.endTime = data.endTime;
  if (data.venue !== undefined) updates.venue = data.venue;
  if (data.location !== undefined) updates.location = data.location;
  if (data.city !== undefined) updates.city = data.city;
  if (data.ticketPrice !== undefined) updates.ticketPrice = data.ticketPrice;
  if (data.ticketUrl !== undefined) updates.ticketUrl = data.ticketUrl;
  if (data.contactPhone !== undefined) updates.contactPhone = data.contactPhone;
  if (data.contactWhatsapp !== undefined) updates.contactWhatsapp = data.contactWhatsapp;
  if (data.imageUrls !== undefined) updates.imageUrls = data.imageUrls ? JSON.stringify(data.imageUrls) : null;
  if (data.status !== undefined) updates.status = data.status;

  await db.update(events).set(updates).where(and(eq(events.id, id), eq(events.userId, userId)));
}
