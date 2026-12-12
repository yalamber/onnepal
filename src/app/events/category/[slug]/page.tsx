import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getEvents, getEventsCount, getPastEvents } from '@/lib/db/queries/events';
import type { PastEventItem } from '../../events-client';
import { EVENT_CATEGORIES } from '@/lib/event-categories';
import { buildBreadcrumbJsonLd } from '@/lib/breadcrumbs';
import EventsClient from '../../events-client';
import type { Metadata } from 'next';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const cat = EVENT_CATEGORIES.find(c => c.slug === slug);
  if (!cat) return { title: 'Events in Nepal' };
  return {
    title: `${cat.name} Events in Nepal`,
    description: `Discover ${cat.name} events happening in Nepal.`,
    alternates: { canonical: `https://onnepal.com/events/category/${cat.slug}` },
    openGraph: { title: `${cat.name} Events in Nepal`, description: `Discover ${cat.name} events in Nepal.` },
  };
}

export default async function EventCategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const cat = EVENT_CATEGORIES.find(c => c.slug === slug);
  if (!cat) notFound();
  const categoryName = cat.name;

  let initialData = { items: [] as any[], total: 0 };
  let past: PastEventItem[] = [];

  try {
    const d1 = getD1Database();
    const db = getDb(d1);
    const [items, total, ended] = await Promise.all([
      getEvents(db, { category: categoryName, page: 1, limit: 12 }),
      getEventsCount(db, { category: categoryName }),
      getPastEvents(db, new Date(), { category: categoryName }).catch((e) => { console.error('Past events failed:', e); return []; }),
    ]);
    past = ended;
    initialData = {
      items: items.map(i => ({ ...i, createdAt: i.createdAt instanceof Date ? i.createdAt.toISOString() : String(i.createdAt) })),
      total,
    };
  } catch (e) {
    console.error('Events category SSR error:', e);
  }

  const breadcrumbs = buildBreadcrumbJsonLd([
    { name: 'Home', url: 'https://onnepal.com' },
    { name: 'Events', url: 'https://onnepal.com/events' },
    { name: cat?.name || slug, url: `https://onnepal.com/events/category/${slug}` },
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
      <EventsClient initialData={initialData} initialCategory={slug} past={past} />
    </>
  );
}
