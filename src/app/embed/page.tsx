import type { Metadata } from 'next';
import Link from 'next/link';
import { EMBED_CURRENCIES, EMBED_DATE_HEIGHT, EMBED_DEFAULT_CURRENCIES, embedCurrencies, embedDateSnippet, embedHeight, embedSnippet } from '@/lib/embed';
import '@/components/calendar/calendar.css';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Put Nepal’s Rates and the Nepali Date on Your Site: Free Widgets',
  description: 'Two small free widgets for any website or blog: today’s Nepal Rastra Bank exchange rates with the gold and silver price, and today’s Nepali date. Pick the currencies, copy one line of code.',
  // One address for search engines, whatever currencies are chosen.
  alternates: { canonical: 'https://onnepal.com/embed' },
};

export const dynamic = 'force-dynamic';

type Raw = { currency?: string | string[]; theme?: string | string[] };

export default async function EmbedPage({ searchParams }: { searchParams: Promise<Raw> }) {
  const raw = await searchParams;
  // The form sends one `currency` for each box ticked.
  const picked = Array.isArray(raw.currency) ? raw.currency.join(',') : raw.currency;
  const currencies = embedCurrencies(picked);
  const theme = (Array.isArray(raw.theme) ? raw.theme[0] : raw.theme) === 'dark' ? 'dark' : 'light';
  const code = embedSnippet(currencies, theme);
  const dateCode = embedDateSnippet(theme);
  const src = /src="https:\/\/onnepal\.com([^"]*)"/.exec(code)?.[1] ?? '/embed/today';

  return (
    <main>
      <ToolsFrame path="/embed">
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> For your website</div>
        <h1 className="page-hero-title">Nepal&rsquo;s rates, <em>on your site.</em></h1>
        <p className="page-hero-sub">
          A small widget with today&rsquo;s exchange rates and the gold and silver price. Pick the currencies, copy one line, paste it into your page.
        </p>
      </div>

      {/* minmax(0, …): the long line of code must scroll inside its box, not widen the page. */}
      <div className="page-shell pb-24 grid gap-10 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-8 min-w-0">
          <section className="conv-card">
            <h2>1. Choose</h2>
            <form method="get" action="/embed">
              <fieldset>
                <legend className="t-meta mb-2">Currencies (up to four: of more, the first four in this list are used)</legend>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-x-4 gap-y-2 text-sm">
                  {EMBED_CURRENCIES.map((c) => (
                    <label key={c} className="inline-flex items-center gap-1.5">
                      <input type="checkbox" name="currency" value={c} defaultChecked={currencies.includes(c)} /> {c}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="mt-4">
                <legend className="t-meta mb-2">Background</legend>
                <div className="flex gap-5 text-sm">
                  <label className="inline-flex items-center gap-1.5"><input type="radio" name="theme" value="light" defaultChecked={theme === 'light'} /> Light</label>
                  <label className="inline-flex items-center gap-1.5"><input type="radio" name="theme" value="dark" defaultChecked={theme === 'dark'} /> Dark</label>
                </div>
              </fieldset>
              <button type="submit" className="btn btn-primary mt-5">Make the code</button>
            </form>
          </section>

          <section className="conv-card">
            <h2>2. Copy this into your page</h2>
            <pre className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--ink-200)] bg-[var(--paper-2)] p-3 text-[13px] leading-relaxed" tabIndex={0}><code>{code}</code></pre>
            <p className="conv-meta">
              It shows {currencies.join(', ')} and gold and silver. It is sized for a place 280 pixels wide or more and never grows wider than its place; if yours is narrower, raise <code>height</code> until the scroll bar goes.
            </p>
          </section>

          <section className="conv-card" id="date">
            <h2>Or today&rsquo;s Nepali date</h2>
            <pre className="overflow-x-auto rounded-[var(--r-sm)] border border-[var(--ink-200)] bg-[var(--paper-2)] p-3 text-[13px] leading-relaxed" tabIndex={0}><code>{dateCode}</code></pre>
            <p className="conv-meta">
              The date in Nepal&rsquo;s calendar in Nepali and English, the weekday, the English date, and the next festival when one is near. It follows Nepal&rsquo;s day, whatever the reader&rsquo;s clock, and uses the background chosen above.
            </p>
          </section>

          <section className="space-y-3 text-[var(--ink-700)] max-w-2xl">
            <h2 className="t-eyebrow">What it is</h2>
            <p>
              The rates are Nepal Rastra Bank&rsquo;s reference rates for the day (the selling rate); gold and silver are the dealers&rsquo; federation&rsquo;s price per tola. The widget says so, names the day, and links back to <Link href="/data/forex" className="underline underline-offset-4">the figures</Link>. It shows the latest figures each time the page it is on is opened, and nothing at all if the figures are more than two days old.
            </p>
            <p>
              Each is a plain page in a frame: it runs no script, sets no cookies, loads nothing else, and cannot read or change the page around it. It is free to use; please leave the credit line in place.
            </p>
            <p>
              Want the numbers themselves? Every dataset is also JSON and CSV: see <Link href="/data" className="underline underline-offset-4">the data page</Link>.
            </p>
          </section>
        </div>

        <aside aria-label="Preview">
          <p className="t-eyebrow mb-3">Preview</p>
          <iframe src={src} title="Nepal: exchange rates and gold" width={320} height={embedHeight(currencies.length, true)} style={{ border: '1px solid var(--ink-200)', borderRadius: 8, maxWidth: '100%' }} loading="lazy" />
          <iframe src={`/embed/date${theme === 'dark' ? '?theme=dark' : ''}`} title="Nepali date today" width={320} height={EMBED_DATE_HEIGHT} style={{ border: '1px solid var(--ink-200)', borderRadius: 8, maxWidth: '100%', marginTop: 16 }} loading="lazy" />
          {currencies.join(',') !== EMBED_DEFAULT_CURRENCIES.join(',') || theme === 'dark' ? (
            <p className="t-meta mt-3"><Link href="/embed" className="underline underline-offset-4">Back to the usual one</Link></p>
          ) : null}
        </aside>
      </div>
    </ToolsFrame>
    </main>
  );
}
