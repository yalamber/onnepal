import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getUserPublicProfileByUsername, getUserListings } from '@/lib/db/queries/user-profile';
import UserProfile from './user-profile';

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  try {
    const db = getDb(getD1Database());
    const user = await getUserPublicProfileByUsername(db, username);
    if (!user) return { title: 'User Not Found' };
    const name = user.displayName || username;
    return {
      title: `${name} (@${username}) on OnNepal`,
      description: user.bio || `${name} on OnNepal: guides and posts.`,
      alternates: { canonical: `https://onnepal.com/profile/${encodeURIComponent(username)}` },
      openGraph: {
        title: `${name} on OnNepal`,
        description: user.bio || `View ${name}'s profile on OnNepal.`,
      },
    };
  } catch {
    return { title: 'User Profile' };
  }
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  let initialData = null;
  let missing = false;

  try {
    const db = getDb(getD1Database());
    const user = await getUserPublicProfileByUsername(db, username);
    missing = !user;

    if (user) {
      const listings = await getUserListings(db, user.id);
      const serializeDate = (d: Date | string) =>
        d instanceof Date ? d.toISOString() : String(d);

      initialData = {
        user: {
          ...user,
          createdAt: serializeDate(user.createdAt),
        },
        voices: listings.voices.map((v) => ({ id: v.id, slug: v.slug, title: v.title, excerpt: v.excerpt, category: v.category })),
        events: listings.events.map((i) => ({ ...i, createdAt: serializeDate(i.createdAt) })),
        places: listings.places.map((i) => ({ ...i, createdAt: serializeDate(i.createdAt) })),
      };
    }
  } catch (e) {
    console.error('User profile SSR error:', e);
  }
  // Only a lookup that worked and found nobody is a 404.
  if (missing) notFound();

  const jsonLd = initialData
    ? {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        name: initialData.user.displayName || username,
        url: `https://onnepal.com/profile/${username}`,
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      )}
      <UserProfile initialData={initialData} />
    </>
  );
}
