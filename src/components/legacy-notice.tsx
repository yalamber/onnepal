import Link from 'next/link';

/**
 * One-line banner for retired marketplace surfaces: still reachable for
 * existing posts, no longer featured. Keep it quiet — a note, not a wall.
 */
export function LegacyNotice() {
  return (
    <div className="max-w-[var(--container)] mx-auto px-4 sm:px-8 pt-4">
      <p className="t-meta rounded-[var(--r-md)] border border-dashed border-[var(--ink-200)] px-4 py-2.5">
        This section is no longer featured — it remains available for existing posts. OnNepal
        now focuses on <Link href="/data" className="underline underline-offset-4">Nepal&rsquo;s open data</Link>.
      </p>
    </div>
  );
}
