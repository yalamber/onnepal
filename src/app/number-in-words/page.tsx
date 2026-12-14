import type { Metadata } from 'next';
import Link from 'next/link';
import { firstParam } from '@/lib/calendar/bs';
import { NUMBER_WORDS_NOTE, amountWords } from '@/lib/number-words';
import '@/components/calendar/calendar.css';
import { ToolsFrame } from '@/components/tools/tools-frame';

export const metadata: Metadata = {
  title: 'Number to Words in Nepali and English: Lakh, Crore, for Cheques (अंकलाई अक्षरमा)',
  description: 'Write an amount in Nepali and English words the way Nepal counts, in lakh, crore and arab, with rupees and paisa as on a cheque, and the number in Nepali digits.',
  alternates: { canonical: 'https://onnepal.com/number-in-words' },
};

export const dynamic = 'force-dynamic';

export default async function NumberInWordsPage({ searchParams }: { searchParams: Promise<{ n?: string | string[] }> }) {
  const typed = (firstParam((await searchParams).n) ?? '').slice(0, 40);
  const asked = typed.trim() !== '';
  const result = amountWords(asked ? typed : '125000');

  return (
    <main>
      <ToolsFrame path="/number-in-words">
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Number in words · अंकलाई अक्षरमा</div>
        <h1 className="page-hero-title">An amount, <em>in words.</em></h1>
        <p className="page-hero-sub">In Nepali and in English, the way Nepal counts, in lakh and crore: for a cheque, a receipt or a form.</p>
      </div>

      <div className="page-shell pb-24 space-y-8 max-w-3xl">
        <form className="cal-form" method="get" action="/number-in-words">
          <label className="cal-field">
            Amount in rupees
            <input name="n" inputMode="decimal" defaultValue={typed || ''} placeholder="125000.50" style={{ width: '12em' }} required />
          </label>
          <button type="submit" className="btn btn-primary">Write in words</button>
        </form>

        <section aria-live="polite">
          {result ? (
            <div className="conv-result">
              <p className="t-eyebrow mb-3">{asked ? 'Result' : 'For example'}</p>
              <p className="conv-big t-deva" lang="ne" style={{ fontSize: 'clamp(22px, 4vw, 32px)', lineHeight: 1.35 }}>{result.ne}</p>
              <p className="conv-sub mt-3">{result.en}</p>
              <dl className="mt-5 grid gap-x-6 gap-y-2 text-sm" style={{ gridTemplateColumns: 'max-content 1fr', fontVariantNumeric: 'tabular-nums' }}>
                <dt className="text-[var(--ink-500)]">Nepal&rsquo;s grouping</dt><dd>रु. {result.digits.southAsian}</dd>
                <dt className="text-[var(--ink-500)]">In Nepali digits</dt><dd className="t-deva" lang="ne">रु. {result.digits.nepali}</dd>
                <dt className="text-[var(--ink-500)]">International grouping</dt><dd>NPR {result.digits.international}</dd>
              </dl>
            </div>
          ) : (
            <p className="conv-error" role="alert">Type the amount in figures, such as 125000 or 1,25,000.50, up to 99 kharab.</p>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="t-eyebrow">The scale</h2>
          <table className="w-full text-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
            <caption className="sr-only">Nepal&rsquo;s number scale</caption>
            <tbody>
              {[['सय', 'hundred', '100'], ['हजार', 'thousand', '1,000'], ['लाख', 'lakh', '1,00,000'], ['करोड', 'crore', '1,00,00,000'], ['अर्ब', 'arab', '1,00,00,00,000'], ['खर्ब', 'kharab', '1,00,00,00,00,000']].map(([ne, en, n]) => (
                <tr key={en} className="border-b border-[var(--ink-100)]">
                  <th scope="row" className="py-1.5 text-left font-normal"><span className="t-deva" lang="ne">{ne}</span> <span className="text-[var(--ink-500)]">{en}</span></th>
                  <td className="py-1.5 text-right">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="cal-note">
            {NUMBER_WORDS_NOTE} Worked out on this page; nothing is sent anywhere else. You can link to a result, like{' '}
            <Link href="/number-in-words?n=125000.50">/number-in-words?n=125000.50</Link>.
          </p>
        </section>
      </div>
    </ToolsFrame>
    </main>
  );
}
