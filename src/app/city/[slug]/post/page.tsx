import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CityPostForm } from '@/components/city/city-post-form';
import { CITY_POST_KINDS, type CityPostKind } from '@/lib/city-posts';
import { NEPAL_CITIES, diasporaCityBySlug } from '@/lib/nepal-cities';

export const metadata: Metadata = {
  title: 'Post to a city page',
  description: 'Add a place, an event, a tip or a question to the page for Nepalis in your city. It is read before it appears.',
  robots: { index: false },
};

export default async function CityPostPage({
  params, searchParams,
}: { params: Promise<{ slug: string }>; searchParams: Promise<{ kind?: string; to?: string }> }) {
  const { slug } = await params;
  const { kind, to } = await searchParams;
  const city = diasporaCityBySlug(slug);

  // A city we have no page for is a 404; a Nepal city has a page but takes no posts.
  if (!city && !NEPAL_CITIES.some((c) => c.slug === slug)) notFound();
  if (!city) {
    return (
      <main>
        <div className="page-hero">
          <h1 className="page-hero-title">No posts for this page.</h1>
          <p className="page-hero-sub">
            Only the pages for cities abroad take posts from members. <Link href="/diaspora" className="underline underline-offset-4">See the cities</Link>.
          </p>
        </div>
      </main>
    );
  }

  const wanted = CITY_POST_KINDS.includes(kind as CityPostKind) ? (kind as CityPostKind) : 'place';
  // An answer needs its question; without one, start from the ordinary form.
  const question = wanted === 'answer' && typeof to === 'string' && to ? to.slice(0, 64) : null;
  const initialKind: CityPostKind = wanted === 'answer' && !question ? 'question' : wanted;

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href={`/city/${city.slug}#board`}>Nepalis in {city.name}</Link></div>
        <h1 className="page-hero-title">{initialKind === 'answer' ? 'Answer a question' : <>Post to the {city.name} page</>}</h1>
        <p className="page-hero-sub">
          {initialKind === 'answer'
            ? <>Your answer is read by OnNepal before it appears under the question.</>
            : <>A place worth knowing, an event coming up, a tip, or a question for other Nepalis in {city.name}. It is read by OnNepal before it appears.</>}
        </p>
      </div>
      <div className="page-shell pb-24">
        <CityPostForm slug={city.slug} city={city.name} initialKind={initialKind} to={question} />
      </div>
    </main>
  );
}
