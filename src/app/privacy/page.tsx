import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/privacy' },
  title: 'Privacy',
  description: 'What OnNepal keeps about you, the cookies it and Google’s advertising set, what is sent to other services, and how to have your account deleted.',
};

const UPDATED = '15 December 2026';

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="t-display mt-10 mb-3" style={{ fontSize: 24 }}>{children}</h2>;
}

export default function PrivacyPage() {
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Privacy</div>
        <h1 className="page-hero-title">Privacy</h1>
        <p className="page-hero-sub">What OnNepal keeps about you, and what other services see when you use it. Last changed {UPDATED}.</p>
      </div>

      <div className="page-shell pb-24 max-w-3xl text-[var(--ink-900)] leading-relaxed space-y-4">
        <p>
          You can read everything on OnNepal without an account. The site does not sell information about its visitors, and it keeps as little as it can.
          Questions, or a request to see or delete what is kept about you: <a href="mailto:hello@onnepal.com" className="underline underline-offset-4">hello@onnepal.com</a>.
        </p>

        <H id="ads">Advertising</H>
        <p>
          OnNepal shows ads from Google AdSense, which pay for the site. Google and its partners use cookies and similar technology to show ads, to
          measure them and, where allowed, to choose ads from your visits to this and other sites. Google is responsible for what it collects this way:
          see <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">how Google uses information from sites that use its services</a>.
          You can turn off ads chosen from your browsing at <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Google&rsquo;s ad settings</a>,
          or at <a href="https://www.aboutads.info/choices" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">aboutads.info</a>.
          Visitors in the European Economic Area, the United Kingdom and Switzerland are asked for their consent first, in a message from Google.
        </p>
        <p>
          The ad code does not load on pages where you sign in, manage your account, send something to the site or work with your own data
          (<Link href="/map-your-data" className="underline underline-offset-4">putting your data on the map</Link> and <Link href="/coordinates-to-places" className="underline underline-offset-4">coordinates to places</Link>, whose tables never leave your browser),
          nor in the widgets other sites embed.
        </p>

        <H id="cookies">Cookies and what the browser keeps</H>
        <ul className="list-disc pl-6 space-y-1">
          <li>If you sign in, one cookie, <code>auth_token</code>, keeps you signed in for up to seven days. It cannot be read by scripts on the page.</li>
          <li>Your browser remembers a few choices on your own device: the map&rsquo;s view and layers, the city you picked, and whether you closed the &ldquo;Happening now&rdquo; cards. They are not sent to the site.</li>
          <li>Google&rsquo;s advertising cookies, as above.</li>
        </ul>

        <H id="account">If you have an account</H>
        <p>
          OnNepal keeps your email address, the display name you chose and your password, stored only as a one-way hash. What you send to the site
          (articles, treks, photos, posts on city pages, news links, changes to who holds an office) is kept with it, and nothing is public until an
          admin has checked it. Published items are credited to your display name, never your email. Photos are stripped of their camera data and
          position before they are kept. You can withdraw what you sent from its page; to delete your account, write to the address above.
          Emails from the site (a password reset, for example) are sent through Cloudflare.
        </p>

        <H id="services">Other services your browser talks to</H>
        <ul className="list-disc pl-6 space-y-1">
          <li><strong>Google Fonts</strong>, for the site&rsquo;s typefaces: Google sees your network address when the fonts load.</li>
          <li><strong>Google AdSense</strong>, as above.</li>
          <li><strong>Amazon Web Services</strong>, which serves the open terrain tiles when you turn on 3D terrain or ask for heights; they reveal roughly which area you are looking at (to about 10 km).</li>
          <li>Map tiles, photos and the site itself come from OnNepal&rsquo;s own servers on Cloudflare.</li>
        </ul>
        <p>
          Forecasts, exchange rates and the other figures are fetched by OnNepal&rsquo;s servers, not your browser. When you ask the map for the
          weather at a spot, the site counts requests per visitor under a scrambled form of your network address and the hour, to share a limited
          allowance fairly; the address itself is not stored.
        </p>

        <H id="logs">Logs</H>
        <p>
          Cloudflare, which runs the site, keeps short-lived logs of requests, including network addresses, to run and protect it. OnNepal uses no
          analytics service of its own.
        </p>

        <H id="changes">Changes</H>
        <p>If this page changes, the date at the top changes with it.</p>
      </div>
    </main>
  );
}
