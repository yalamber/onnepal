import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProfileChart } from '@/components/treks/profile-chart';
import { SharedTrekMap } from '@/components/treks/shared-trek-map';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getApprovedTrek } from '@/lib/db/queries/shared-treks';
import { decodePolyline } from '@/lib/map/hash';
import { sharedTrekTitle } from '@/lib/treks/shared';
import '../../treks.css';

interface Props { params: Promise<{ slug: string }> }

// Never cached: a trek that is taken down or withdrawn must stop being served at once.
export const dynamic = 'force-dynamic';

const m = (n: number) => `${n.toLocaleString('en-US')} m`;
const km = (lengthM: number) => Math.round(lengthM / 100) / 10;

// A failed query throws (error page, 500) rather than claiming the trek is gone.
async function load(slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  return getApprovedTrek(getDb(getD1Database()), slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const trek = await load(slug).catch(() => null);
  if (!trek) return { title: 'Trek not found', robots: { index: false } };
  return {
    title: sharedTrekTitle(trek.name, !!trek.stats && trek.stats.profile.length >= 2),
    description: `${trek.name} in Nepal, ${km(trek.lengthM)} km: a recording shared by a member of OnNepal, with a map and GPX and KML downloads.`,
    alternates: { canonical: `https://onnepal.com/treks/shared/${trek.slug}` },
  };
}

export default async function SharedTrekPage({ params }: Props) {
  const { slug } = await params;
  const trek = await load(slug);
  if (!trek) notFound();

  const points = decodePolyline(trek.geometry);
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of points) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  const shared = new Date((trek.reviewedAt ?? trek.createdAt) * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <main>
      <div className="trek-hero">
        <p className="trek-crumb"><Link href="/treks">Treks of Nepal</Link> / Shared by members</p>
        <h1 className="t-display trek-title">{trek.name}</h1>
        <p className="trek-lead">
          {km(trek.lengthM)} km{trek.stats ? `, highest point ${m(trek.stats.highM)}` : ''}. Shared by {trek.by}.
        </p>
        {trek.note && <p className="trek-quote">{trek.by} says: &ldquo;{trek.note}&rdquo;</p>}

        <div className="trek-actions">
          <a className="btn btn-primary" href={`/treks/shared/${trek.slug}.gpx`} download>Download GPX</a>
          <a className="btn btn-ghost" href={`/treks/shared/${trek.slug}.kml`} download>Download KML</a>
        </div>

        <p className="trek-note">
          This is a member&rsquo;s own recording of the trek. It was looked over before it was published, but nobody at OnNepal
          has walked it to check it. Treat it as one person&rsquo;s track, not an official route.
        </p>
      </div>

      <div className="trek-shell">
        <SharedTrekMap geometry={trek.geometry} bbox={[w, s, e, n]} />

        {trek.stats && trek.stats.profile.length >= 2 && (
          <section className="trek-section" aria-labelledby="profile-h">
            <h2 id="profile-h">Elevation profile</h2>
            <ProfileChart profile={trek.stats.profile} label="Height along the recording" />
          </section>
        )}

        <section className="trek-section" aria-labelledby="facts-h">
          <h2 id="facts-h">Facts</h2>
          <dl className="trek-facts">
            <dt>Length</dt>
            <dd>{km(trek.lengthM)} km<small>Length of the recorded line.</small></dd>
            {trek.stats && (
              <>
                <dt>Highest point</dt><dd>{m(trek.stats.highM)}</dd>
                <dt>Lowest point</dt><dd>{m(trek.stats.lowM)}</dd>
                <dt>Climb and descent</dt>
                <dd>About {m(trek.stats.climbM)} up and {m(trek.stats.descentM)} down<small>In the direction it was recorded. Approximate: worked out from a terrain model, not from the recording&rsquo;s own heights.</small></dd>
              </>
            )}
            <dt>Shared by</dt>
            <dd>{trek.by}<small>Published {shared}.</small></dd>
          </dl>
        </section>

        <p className="trek-source">
          For planning. Do not rely on it for navigation: trails change, and a recording carries its maker&rsquo;s detours and mistakes.
          Recording © {trek.by}, shared under the{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">Creative Commons Attribution 4.0</a> licence (credit &ldquo;{trek.by} via OnNepal&rdquo;).
          {trek.stats ? 'Heights from Mapzen/AWS terrain tiles. ' : ''}
          <Link href="/treks/suggest">Share a trek of your own</Link>.
        </p>
      </div>
    </main>
  );
}
