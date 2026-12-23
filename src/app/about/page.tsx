import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/about' },
  title: 'About',
  description: 'OnNepal is an open data and map site about Nepal: what it is, where its figures come from, how it is paid for and how to get in touch.',
};

export default function AboutPage() {
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> About</div>
        <h1 className="page-hero-title">About OnNepal</h1>
        <p className="page-hero-sub">An open data and map site about Nepal, built in Kathmandu.</p>
      </div>

      <div className="page-shell pb-24 max-w-3xl text-[var(--ink-900)] leading-relaxed space-y-4">
        <p>
          OnNepal puts the figures people look up about Nepal in one place, each with its source: exchange rates, gold, vegetable and fuel prices,
          air and weather, earthquakes, rivers, the economy, tourism, schools and elections, a <Link href="/map" className="underline underline-offset-4">map</Link> of
          the country with its treks, districts and services, and tools such as the <Link href="/calendar" className="underline underline-offset-4">Nepali calendar</Link>,
          the <Link href="/date-converter" className="underline underline-offset-4">date converter</Link> and the <Link href="/land-converter" className="underline underline-offset-4">land converter</Link>.
        </p>

        <h2 className="t-display mt-10 mb-3" style={{ fontSize: 24 }}>Where the figures come from</h2>
        <p>
          Every figure names its source and the terms it is used on, and every dataset can be downloaded with that information attached.
          The full list is on <Link href="/data/sources" className="underline underline-offset-4">sources and licences</Link>. Where a figure is
          modelled or estimated rather than measured, the page says so. OnNepal does not change figures; when a source has an error, it is shown as
          published and named.
        </p>

        <h2 className="t-display mt-10 mb-3" style={{ fontSize: 24 }}>What members add</h2>
        <p>
          Signed-in members can send articles, treks, photos, posts on city pages, news links about elected officials and changes to who holds an
          office. Nothing a member sends is public until it has been checked, and each is credited to the member&rsquo;s display name.
        </p>

        <h2 className="t-display mt-10 mb-3" style={{ fontSize: 24 }}>How it is paid for</h2>
        <p>
          OnNepal shows ads from Google. It does not sell information about its visitors: see <Link href="/privacy" className="underline underline-offset-4">privacy</Link>.
          No advertiser has a say in what the site publishes.
        </p>

        <h2 className="t-display mt-10 mb-3" style={{ fontSize: 24 }}>Get in touch</h2>
        <p>
          Corrections, a source we should use, or a question: <a href="mailto:hello@onnepal.com" className="underline underline-offset-4">hello@onnepal.com</a>, or see <Link href="/contact" className="underline underline-offset-4">contact</Link> for what helps us answer.
          If a figure looks wrong, tell us which page and what the source says.
        </p>
      </div>
    </main>
  );
}
