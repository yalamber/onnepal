import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { TOOLS } from '@/lib/tools';

export const metadata: Metadata = {
  title: 'Tools: Currency, Gold, Dates, Land, Distances and More',
  description: 'Free converters and calculators for Nepal: currency at Nepal Rastra Bank rates, gold and silver by weight, Nepali dates and ages, land units, road distances, an amount in words, sunrise and full moons, and widgets for your own site.',
  alternates: { canonical: 'https://onnepal.com/tools' },
};

export default function ToolsPage() {
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Tools · उपकरण</div>
        <h1 className="page-hero-title">Converters <em>and calculators.</em></h1>
        <p className="page-hero-sub">Free, worked out from the figures and calendars the site already keeps, each with an address you can share.</p>
      </div>
      <div className="page-shell pb-24">
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TOOLS.map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                className="flex items-start justify-between gap-3 p-5 h-full rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors group"
              >
                <span>
                  <span className="t-display block" style={{ fontSize: 20 }}>{t.title}</span>
                  <span className="text-[var(--ink-500)] text-sm mt-1.5 block">{t.blurb}</span>
                </span>
                <ArrowRight className="h-4 w-4 text-[var(--ink-300)] group-hover:text-[var(--accent)] shrink-0 mt-1.5 transition-colors" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
