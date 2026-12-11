import type { Metadata } from 'next';
import Link from 'next/link';
import { placeGroups, parsePlace } from '@/lib/member-photo-places';
import { PhotoForm } from './photo-form';
import '@/components/photos/photos.css';

export const metadata: Metadata = {
  title: 'Share a photo',
  description: 'Share your own photo of a trek, a town in Nepal or a city abroad. It is checked before it appears, and credited to you under CC BY 4.0.',
  robots: { index: false },
};

export default async function SubmitPhotoPage({ searchParams }: { searchParams: Promise<{ place?: string }> }) {
  const { place } = await searchParams;
  const p = parsePlace(place);
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href="/photos">Photos</Link></div>
        <h1 className="page-hero-title">Share a photo</h1>
        <p className="page-hero-sub">
          Your own photo of a trek, a town in Nepal or a city abroad. OnNepal checks each photo before it appears,
          then shows it in the gallery and on the place&rsquo;s page, credited to you.
        </p>
      </div>
      <div className="page-shell pb-24">
        <PhotoForm groups={placeGroups()} initialPlace={p && p !== 'invalid' ? `${p.kind}:${p.slug}` : ''} />
      </div>
    </main>
  );
}
