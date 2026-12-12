import type { Metadata } from 'next';
import { districtSlug } from '@/lib/districts/rules';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProfileChart } from '@/components/treks/profile-chart';
import { SaveTrek } from '@/components/treks/save-trek';
import { TrekMap } from '@/components/treks/trek-map';
import { TREKS_BUILT, trekBySlug } from '@/lib/treks';
import { PhotoFigure } from '@/components/photo-figure';
import { MemberPhotoStrip, PageHeroPhoto } from '@/components/photos/place-photos';
import { trekPhoto } from '@/lib/photos';
import { photoUrl } from '@/lib/photos/credit';
import { completenessNote, endsOfLine, factLine, listNames, tracedNote, trekTitle } from '@/lib/treks/copy';
import '../treks.css';

interface Props { params: Promise<{ slug: string }> }

const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const m = (n: number | null) => (n == null ? '—' : `${n.toLocaleString('en-US')} m`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const trek = trekBySlug(slug);
  if (!trek) return { title: 'Trek not found', robots: { index: false } };
  const title = trekTitle(trek.name);
  const description = `${trek.name} in Nepal: ${factLine(trek)}. Map, elevation profile and free GPX and KML downloads, from OpenStreetMap.`;
  const url = `https://onnepal.com/treks/${trek.slug}`;
  const photo = trekPhoto(trek.slug);
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(photo ? {
      openGraph: { title, description, url, siteName: 'OnNepal', type: 'website' as const, images: [{ url: photoUrl(photo.key, 1600), width: photo.w, height: photo.h, alt: photo.caption }] },
      twitter: { card: 'summary_large_image' as const, title, description, images: [photoUrl(photo.key, 1600)] },
    } : {}),
  };
}

export default async function TrekPage({ params }: Props) {
  const { slug } = await params;
  const trek = trekBySlug(slug);
  if (!trek) notFound();

  const note = tracedNote(trek) ?? completenessNote(trek);
  const oneLine = trek.sections === 1;
  const ends = endsOfLine(trek);
  const built = longDate(TREKS_BUILT);
  const photo = trekPhoto(trek.slug);

  return (
    <main>
      <div className="trek-hero">
        <p className="trek-crumb"><Link href="/treks">Treks of Nepal</Link>{trek.provinces.length > 0 && ` / ${listNames(trek.provinces)}`}</p>
        <h1 className="t-display trek-title">{trek.name}</h1>
        {trek.nameNe && <p className="trek-deva t-deva" lang="ne">{trek.nameNe}</p>}
        <p className="trek-lead">{trek.traced?.summary ? `${trek.traced.summary} ` : ''}{factLine(trek)}.</p>

        <div className="trek-actions">
          <a className="btn btn-primary" href={`/treks/${trek.slug}.gpx`} download>Download GPX</a>
          <a className="btn btn-ghost" href={`/treks/${trek.slug}.kml`} download>Download KML</a>
          <SaveTrek slug={trek.slug} name={trek.name} sections={trek.sections} />
          <Link className="trek-link" href={`/map#trek=${trek.slug}`}>Open on the full map</Link>
        </div>

        {note && <p className="trek-note">{note}</p>}
      </div>

      <div className="trek-shell">
        <PageHeroPhoto place={`trek:${trek.slug}`} className="trek-photo">
          {photo && <div className="trek-photo"><PhotoFigure photo={photo} priority /></div>}
        </PageHeroPhoto>
        <TrekMap slug={trek.slug} bbox={trek.bbox} />

        {trek.profile.length >= 2 && (
          <section className="trek-section" aria-labelledby="profile-h">
            <h2 id="profile-h">Elevation profile</h2>
            <ProfileChart
              profile={trek.profile}
              label={oneLine ? 'Height along the trek' : `Height along the longest mapped section (${trek.longestKm} km)`}
            />
          </section>
        )}

        <section className="trek-section" aria-labelledby="facts-h">
          <h2 id="facts-h">Facts</h2>
          <dl className="trek-facts">
            <dt>Length</dt>
            <dd>{trek.lengthKm} km<small>{trek.traced ? 'Length of the traced line.' : `Length of the line as mapped in OpenStreetMap${oneLine ? '' : `, in ${trek.sections} sections`}.`}</small></dd>
            <dt>Highest point</dt>
            <dd>{m(trek.highM)}</dd>
            <dt>Lowest point</dt>
            <dd>{m(trek.lowM)}</dd>
            {trek.climbM != null && trek.descentM != null && (
              <>
                <dt>Climb and descent</dt>
                <dd>
                  About {m(trek.climbM)} up and {m(trek.descentM)} down
                  <small>
                    {oneLine ? 'In the direction the line is drawn; walked the other way, the two swap. ' : 'Summed over the mapped sections. '}
                    Approximate: worked out from the terrain model.
                  </small>
                </dd>
              </>
            )}
            {trek.districts.length > 0 && (
              <>
                <dt>{trek.districts.length === 1 ? 'District' : 'Districts'}</dt>
                <dd>
                  {trek.districts.map((name, i) => (
                    <span key={name}>
                      {i > 0 ? (i === trek.districts.length - 1 ? ' and ' : ', ') : ''}
                      <Link href={`/district/${districtSlug(name)}`} className="underline underline-offset-4 decoration-[var(--ink-300)]">{name}</Link>
                    </span>
                  ))}
                </dd>
              </>
            )}
            {trek.protectedAreas.length > 0 && (<><dt>Passes through</dt><dd>{listNames(trek.protectedAreas)}</dd></>)}
            {ends && (
              <>
                <dt>Ends of the line</dt>
                <dd>{ends.map((line) => <span key={line} className="trek-end">{line}</span>)}{!oneLine && <small>Of the longest mapped section.</small>}{trek.traced && trek.start && <small>In {trek.start === trek.end || !trek.end ? trek.start : `${trek.start} and ${trek.end}`}.</small>}</dd>
              </>
            )}
          </dl>
        </section>

        <div className="trek-section">
          <MemberPhotoStrip place={`trek:${trek.slug}`} placeName={trek.name} headingClass="mp-trek-h" />
        </div>

        <p className="trek-source">
          For planning. Do not rely on it for navigation: trails change, and {trek.traced ? 'this line was traced from a map, not walked' : 'this line was drawn by volunteers'}.
          Trek line © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a> contributors, Open Database License
          {trek.traced
            ? <> (paths and tracks from OpenStreetMap, routed between the places named above on {longDate(trek.traced.on)}).</>
            : <> (<a href={`https://www.openstreetmap.org/relation/${trek.osmId}`} rel="noopener">relation {trek.osmId}</a>; improve it there and it improves here).</>}
          {' '}
          Heights from Mapzen/AWS terrain tiles. Data as of {built}.
        </p>
      </div>
    </main>
  );
}
