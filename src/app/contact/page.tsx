import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/contact' },
  title: 'Contact',
  description: 'How to reach OnNepal: corrections to a figure, a source we should use, something a member posted, your own information, or any other question.',
};

const EMAIL = 'hello@onnepal.com';
const mail = (subject: string) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`;
const link = 'underline underline-offset-4';

/** What people write about, and what helps us answer. */
const REASONS: Array<{ title: string; subject: string; body: React.ReactNode }> = [
  {
    title: 'A figure looks wrong',
    subject: 'Correction',
    body: <>Tell us the page, the figure, and what the source says. Every figure names its source; if the source itself has it wrong, we show it as published and say so (see <Link href="/data/sources" className={link}>sources and licences</Link>).</>,
  },
  {
    title: 'A source we should use',
    subject: 'Suggested source',
    body: <>A table, feed or report about Nepal that may be reused. Say where it is published and on what terms: we only publish figures we are free to share, with their source.</>,
  },
  {
    title: 'Something a member posted',
    subject: 'About a member’s post',
    body: <>An article, photo, trek, city post or news link that is wrong, unfair or yours. Send its address and what is wrong with it. Members’ posts are checked before they go up, and can be taken down at once.</>,
  },
  {
    title: 'Who holds an office',
    subject: 'Office holder',
    body: <>A resignation, by-election or appointment we have not recorded. Signed-in members can suggest it from the office’s own page, with a source; or write to us with the source.</>,
  },
  {
    title: 'Your own information',
    subject: 'My information',
    body: <>Your account, what we keep, or having it removed. <Link href="/privacy" className={link}>Privacy</Link> says what the site keeps and what the services it uses see.</>,
  },
];

export default function ContactPage() {
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Contact</div>
        <h1 className="page-hero-title">Contact OnNepal</h1>
        <p className="page-hero-sub">
          Write to <a href={`mailto:${EMAIL}`} className={link}>{EMAIL}</a>. It is read by the people who run the site.
        </p>
      </div>

      <div className="page-shell pb-24 max-w-3xl text-[var(--ink-900)] leading-relaxed">
        <h2 className="t-display mb-4" style={{ fontSize: 24 }}>What to write about</h2>
        <div className="space-y-6">
          {REASONS.map((r) => (
            <section key={r.title}>
              <h3 className="font-semibold">{r.title}</h3>
              <p className="mt-1">{r.body}</p>
              <p className="t-meta mt-1"><a href={mail(r.subject)} className={link}>Write about this</a></p>
            </section>
          ))}
        </div>
        <p className="t-meta mt-10">
          OnNepal is not a government office and cannot act on official matters: for those, the page in question names the office that publishes the figures. More about the site: <Link href="/about" className={link}>about OnNepal</Link>.
        </p>
      </div>
    </main>
  );
}
