import { voiceCoverKey } from '@/lib/photos';
import { sql } from 'drizzle-orm';
import { events, places, voices } from '../schema';
import type { Database } from '../index';
import { notOver } from './events';
import { searchSite, type SiteEntryType } from '@/lib/site-search';

export interface SearchResult {
  id: string;
  title: string;
  description: string | null;
  type: 'voice' | 'event' | 'place' | SiteEntryType;
  imageUrl: string | null;
  href: string;
}

export interface SearchResults {
  /** The site's own pages: datasets, districts, treks, hospitals… (`src/lib/site-search.ts`). */
  pages: SearchResult[];
  voices: SearchResult[];
  events: SearchResult[];
  places: SearchResult[];
}

function parseFirstImage(imageUrlsJson: string | null): string | null {
  if (!imageUrlsJson) return null;
  try {
    const arr = JSON.parse(imageUrlsJson);
    if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === 'string') return arr[0];
    return null;
  } catch {
    return null;
  }
}

/** The site's pages that match, shaped like the other results. Not narrowed by city: a district or a dataset is not "in" one. */
export function sitePages(query: string): SearchResult[] {
  return searchSite(query, 12).map((e) => ({ id: `${e.type}:${e.href}:${e.title}`, title: e.title, description: e.description, type: e.type, imageUrl: null, href: e.href }));
}

/** Search the site's pages, and published guides, upcoming events and places; `location` narrows the last three by city. */
export async function searchAll(db: Database, query: string, location?: string): Promise<SearchResults> {
  const pattern = `%${query}%`;
  const loc = location && location.trim().length > 0 ? `%${location.trim()}%` : null;

  const [voiceRows, eventRows, placeRows] = await Promise.all([
    db
      .select({ id: voices.id, slug: voices.slug, title: voices.title, excerpt: voices.excerpt, coverImageUrl: voices.coverImageUrl })
      .from(voices)
      .where(
        loc
          ? sql`${voices.status} = 'published' AND (${voices.title} LIKE ${pattern} COLLATE NOCASE OR ${voices.excerpt} LIKE ${pattern} COLLATE NOCASE) AND (${voices.city} IS NULL OR ${voices.city} LIKE ${loc} COLLATE NOCASE)`
          : sql`${voices.status} = 'published' AND (${voices.title} LIKE ${pattern} COLLATE NOCASE OR ${voices.excerpt} LIKE ${pattern} COLLATE NOCASE)`,
      )
      .limit(5),
    db
      .select({ id: events.id, title: events.title, description: events.description, imageUrls: events.imageUrls })
      .from(events)
      .where(
        loc
          ? sql`${events.status} IN ('upcoming', 'ongoing') AND ${notOver(new Date())} AND (${events.title} LIKE ${pattern} COLLATE NOCASE OR ${events.description} LIKE ${pattern} COLLATE NOCASE) AND (${events.city} LIKE ${loc} COLLATE NOCASE OR ${events.location} LIKE ${loc} COLLATE NOCASE OR ${events.venue} LIKE ${loc} COLLATE NOCASE)`
          : sql`${events.status} IN ('upcoming', 'ongoing') AND ${notOver(new Date())} AND (${events.title} LIKE ${pattern} COLLATE NOCASE OR ${events.description} LIKE ${pattern} COLLATE NOCASE)`,
      )
      .limit(5),
    db
      .select({ id: places.id, title: places.title, description: places.description, imageUrls: places.imageUrls })
      .from(places)
      .where(
        loc
          ? sql`${places.status} = 'active' AND (${places.title} LIKE ${pattern} COLLATE NOCASE OR ${places.description} LIKE ${pattern} COLLATE NOCASE) AND (${places.city} LIKE ${loc} COLLATE NOCASE OR ${places.location} LIKE ${loc} COLLATE NOCASE)`
          : sql`${places.status} = 'active' AND (${places.title} LIKE ${pattern} COLLATE NOCASE OR ${places.description} LIKE ${pattern} COLLATE NOCASE)`,
      )
      .limit(5),
  ]);

  return {
    pages: sitePages(query),
    voices: voiceRows.map((r) => ({
      id: r.id, title: r.title, description: r.excerpt, type: 'voice' as const, imageUrl: voiceCoverKey(r.slug, r.coverImageUrl, 800), href: `/voices/${r.slug}`,
    })),
    events: eventRows.map((r) => ({
      id: r.id, title: r.title, description: r.description, type: 'event' as const, imageUrl: parseFirstImage(r.imageUrls), href: `/events/${r.id}`,
    })),
    places: placeRows.map((r) => ({
      id: r.id, title: r.title, description: r.description, type: 'place' as const, imageUrl: parseFirstImage(r.imageUrls), href: `/places/${r.id}`,
    })),
  };
}
