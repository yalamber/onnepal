'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/logo';

const COLS = [
  {
    h: 'Data',
    items: [
      { label: 'All datasets', href: '/data' },
      { label: 'Exchange rates', href: '/data/forex' },
      { label: 'Gold & silver', href: '/data/gold' },
      { label: 'Vegetable prices', href: '/data/vegetables' },
      { label: 'Fuel prices', href: '/data/fuel' },
      { label: 'Air quality', href: '/data/air' },
      { label: 'Weather', href: '/data/weather' },
      { label: 'Earthquakes', href: '/data/earthquakes' },
      { label: 'Fire hotspots', href: '/data/fires' },
      { label: 'River flow', href: '/data/rivers' },
      { label: 'Economy', href: '/data/economy' },
      { label: 'Health, schools, land', href: '/data/society' },
      { label: 'Population', href: '/data/population' },
      { label: 'Hospitals', href: '/data/hospitals' },
      { label: 'Nepal and its neighbours', href: '/data/neighbours' },
      { label: 'The week in numbers', href: '/data/week' },
      { label: 'Sources and licences', href: '/data/sources' },
      { label: 'For agents (llms.txt)', href: '/llms.txt' },
    ],
  },
  {
    h: 'Browse',
    items: [
      { label: 'News', href: '/news' },
      { label: 'Treks', href: '/treks' },
      { label: 'Places to see', href: '/sights' },
      { label: 'Photos', href: '/photos' },
      { label: "What's on", href: '/whats-on' },
      { label: 'Festivals', href: '/festivals' },
      { label: 'Nepali calendar', href: '/calendar' },
      { label: 'Public holidays', href: '/holidays' },
      { label: 'Nepal time', href: '/time' },
      { label: 'Date converter', href: '/date-converter' },
      { label: 'Land converter', href: '/land-converter' },
      { label: 'Widgets for your site', href: '/embed' },
      { label: 'Voices', href: '/voices' },
      { label: 'Diaspora', href: '/diaspora' },
      { label: 'Embassies', href: '/embassies' },
      { label: 'Cities', href: '/cities' },
      { label: 'Districts', href: '/districts' },
    ],
  },
  {
    h: 'Elections',
    items: [
      { label: 'Elections', href: '/elections' },
      { label: 'House members (2026)', href: '/elections/house-2026/members' },
      { label: 'Mayors and chairs (2022)', href: '/elections/local-2022/mayors-and-chairs' },
      { label: 'House results (2026)', href: '/elections/house-2026' },
      { label: 'Provincial results (2022)', href: '/elections/provincial-2022' },
      { label: 'Local results (2022)', href: '/elections/local-2022' },
      { label: 'Who holds office', href: '/offices' },
      { label: 'Council of Ministers', href: '/government' },
      { label: 'Prime ministers', href: '/government/prime-ministers' },
      { label: 'Provincial governments', href: '/government/provinces' },
    ],
  },
  {
    h: 'Cities',
    // Links go to /city/<slug>, the city's own landing page.
    items: [
      { label: 'Kathmandu', href: '/city/kathmandu' },
      { label: 'Lalitpur', href: '/city/lalitpur' },
      { label: 'Bhaktapur', href: '/city/bhaktapur' },
      { label: 'Pokhara', href: '/city/pokhara' },
      { label: 'Chitwan', href: '/city/chitwan' },
      { label: 'Biratnagar', href: '/city/biratnagar' },
      { label: 'Butwal', href: '/city/butwal' },
      { label: 'Janakpur', href: '/city/janakpur' },
      { label: 'See all cities →', href: '/cities' },
    ],
  },
];

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <footer className="onnepal-footer" role="contentinfo">
      <div className="footer-top">
        <div>
          <Logo className="h-10" />
          <p className="footer-tag t-display">
            Nepal in numbers
            <br />
            <span className="t-deva" style={{ fontSize: 18 }}>नेपालका अङ्कहरू, एकै ठाउँ।</span>
          </p>
          <p className="footer-blurb">
            OnNepal is built in Kathmandu. Every number is attributed and linked to its source
            of record, and we don&rsquo;t sell information about our visitors.
          </p>
        </div>
        <div className="footer-cols">
          {COLS.map((c) => (
            <div key={c.h} className="footer-col">
              <div className="t-eyebrow">{c.h}</div>
              <ul>
                {c.items.map((i) => (
                  <li key={i.label}>
                    <Link href={i.href}>{i.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="footer-bottom">
        <div className="t-meta">© {new Date().getFullYear()} OnNepal · Kathmandu</div>
        <div className="footer-legal">
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/privacy">Privacy</Link>
          <a href="/map-assets/CREDITS.txt">Map credits</a>
        </div>
      </div>
    </footer>
  );
}
