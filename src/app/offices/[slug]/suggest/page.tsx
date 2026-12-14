import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { listApprovedChanges } from '@/lib/db/queries/office-changes';
import { currentTerm, earliestDay, officeBySlug, officeTimeline } from '@/lib/offices';
import { kathmanduToday } from '@/lib/calendar/bs';
import { ChangeForm } from '@/components/offices/suggest-change';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const o = officeBySlug((await params).slug);
  return { title: o ? `Suggest a change: ${o.title}` : 'Office not found', robots: { index: false } };
}

/** The form for suggesting a change to who holds an office: a page of its own, so no ads load beside it. */
export default async function SuggestPage({ params }: Props) {
  const o = officeBySlug((await params).slug);
  if (!o) notFound();
  const t = await currentTerm(o);
  if (t === 'gone') throw new Error('The ward chairs file could not be read');
  const line = officeTimeline(t, await listApprovedChanges(getDb(getD1Database()), o.slug));
  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> <Link href={o.href}>{o.title}</Link></div>
        <h1 className="page-hero-title">Suggest a change</h1>
        <p className="page-hero-sub">
          Someone left this office, or took it? Tell us with the date and a link to a source that says so. Holds it now, as recorded: {line.current?.name ?? 'no one'}.
        </p>
      </div>
      <div className="page-shell pb-24">
        <ChangeForm office={o.slug} title={o.title} holder={line.current?.name ?? null} earliest={earliestDay(o)} today={kathmanduToday(new Date())} />
      </div>
    </main>
  );
}
