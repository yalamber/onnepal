import type { ReactNode } from 'react';
import Link from 'next/link';
import { DocumentTitle } from './document-title';

/**
 * The body of a "not found" page. Rendered from `not-found.tsx` files, which
 * Next shows when a page calls `notFound()`; the response is then a real 404.
 *
 * vinext ignores `metadata` exported from `not-found.tsx` and keeps the
 * layout's title, so the tab title is set in the browser and the robots
 * tag is written here (search engines drop 404s anyway).
 */
export function NotFoundView({
  label, title, heading, text, links,
}: {
  label: string;
  /** Tab title, without the site name. */
  title: string;
  heading: ReactNode;
  text?: string;
  links: { href: string; label: string }[];
}) {
  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <meta name="robots" content="noindex" />
      <DocumentTitle title={`${title} | OnNepal`} />
      <div className="text-center max-w-lg">
        <p className="t-eyebrow justify-center mb-4"><span className="dot" /> {label}</p>
        <h1 className="t-display" style={{ fontSize: 44, lineHeight: 1.05 }}>{heading}</h1>
        {text && <p className="text-[var(--ink-500)] mt-4">{text}</p>}
        <div className="flex flex-wrap gap-3 justify-center mt-8">
          {links.map((l, i) => (
            <Link key={l.href} href={l.href} className={i === 0 ? 'btn btn-primary' : 'btn btn-ghost'}>{l.label}</Link>
          ))}
        </div>
      </div>
    </main>
  );
}
