import Link from 'next/link';

/** A results table's frame: scrolls sideways on a phone, named for screen readers. */
export function TableFrame({ label, children, wide = 560 }: { label: string; children: React.ReactNode; wide?: number }) {
  return (
    <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full text-sm" style={{ minWidth: wide, fontVariantNumeric: 'tabular-nums' }}>{children}</table>
    </div>
  );
}

export const th = 'px-3 py-2 font-medium text-left';
export const thR = 'px-3 py-2 font-medium text-right';
export const td = 'px-3 py-1.5 align-top';
export const tdR = 'px-3 py-1.5 text-right align-top';
export const headRow = 'border-b border-[var(--ink-200)] bg-[var(--paper-2)]';
export const bodyRow = 'border-b border-[var(--ink-100)] last:border-0';
export const fmt = (n: number | null | undefined) => (n == null ? '–' : n.toLocaleString('en-US'));

/** A party as shown: its English name, with the Nepali beside it; "romanised" ones say so in the tooltip. */
export function PartyName({ en, ne, romanised }: { en: string; ne: string; romanised?: boolean }) {
  return (
    <span title={romanised ? `${ne} (name romanised by OnNepal)` : ne}>
      {en}
      {en !== ne && <span lang="ne" className="block text-xs text-[var(--ink-500)]">{ne}</span>}
    </span>
  );
}

export function NameLink({ href, children }: { href: string | null; children: React.ReactNode }) {
  return href ? <Link href={href} className="underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{children}</Link> : <>{children}</>;
}
