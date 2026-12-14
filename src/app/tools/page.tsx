import type { Metadata } from 'next';
import Link from 'next/link';
import { ToolsFrame } from '@/components/tools/tools-frame';
import { toolsByGroup } from '@/lib/tools';

export const metadata: Metadata = {
  title: 'Tools: Currency, Gold, Dates, Land, Distances and More',
  description: 'Free converters and calculators for Nepal: currency at Nepal Rastra Bank rates, gold and silver by weight, Nepali dates and ages, land units, road distances, an amount in words, sunrise and full moons, tools for researchers working with maps, and widgets for your own site.',
  alternates: { canonical: 'https://onnepal.com/tools' },
};

export default function ToolsPage() {
  return (
    <main>
      <ToolsFrame path="/tools">
        <div className="page-hero">
          <div className="t-eyebrow"><span className="dot" /> Tools · उपकरण</div>
          <h1 className="page-hero-title">Converters <em>and calculators.</em></h1>
          <p className="page-hero-sub">Free, worked out from the figures, maps and calendars the site already keeps, each with an address you can share.</p>
        </div>
        <div className="page-shell pb-24 max-w-3xl space-y-10">
          {toolsByGroup().map((g) => (
            <section key={g.key} aria-labelledby={`tools-${g.key}`}>
              <h2 id={`tools-${g.key}`} className="t-display" style={{ fontSize: 22 }}>{g.title}</h2>
              <ul className="mt-3 border-t border-[var(--ink-200)]">
                {g.tools.map((t) => (
                  <li key={t.href} className="border-b border-[var(--ink-200)]">
                    <Link href={t.href} className="block py-3.5 group">
                      <span className="font-semibold text-[var(--ink-900)] group-hover:text-[var(--accent)] transition-colors">{t.title}</span>
                      <span className="block text-sm text-[var(--ink-500)] mt-0.5">{t.blurb}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </ToolsFrame>
    </main>
  );
}
