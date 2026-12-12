'use client';

import { useMemo, useState } from 'react';
import { formatIndicator } from '@/lib/open-data-extra';
import { NEIGHBOUR_INDICATORS, columnYear, sortNeighbours, type NeighbourRow } from '@/lib/neighbours';

/** Nepal and its neighbours, a column an indicator; press a heading to order by it. A figure older than the rest of its column has its year beside it. */
export function NeighboursTable({ rows }: { rows: NeighbourRow[] }) {
  const [by, setBy] = useState<string | null>(null);
  const [descending, setDescending] = useState(true);
  const sorted = useMemo(() => sortNeighbours(rows, by, descending), [rows, by, descending]);
  const years = useMemo(() => Object.fromEntries(NEIGHBOUR_INDICATORS.map((d) => [d.id, columnYear(rows, d.id)])), [rows]);

  const sortBy = (id: string | null) => {
    if (id === by && id != null) return setDescending((d) => !d);
    setBy(id);
    setDescending(true);
  };

  return (
    <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label="Nepal and its neighbours" tabIndex={0}>
      <table className="w-full text-sm" style={{ minWidth: 980 }}>
        <caption className="sr-only">Nepal beside its neighbours and the rest of South Asia; press a column heading to order by it</caption>
        <thead>
          <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)] align-bottom">
            <th scope="col" aria-sort="none" className="font-normal px-3 py-2">
              <button type="button" className="t-meta py-1 hover:text-[var(--ink-900)]" onClick={() => sortBy(null)} aria-label="Country: back to the page's own order" title="Back to the page's own order">Country</button>
            </th>
            {NEIGHBOUR_INDICATORS.map((d) => (
              <th key={d.id} scope="col" aria-sort={by === d.id ? (descending ? 'descending' : 'ascending') : 'none'} className="font-normal px-3 py-2 text-right">
                <button type="button" className="t-meta inline-flex items-end gap-1 py-1 text-right hover:text-[var(--ink-900)]" onClick={() => sortBy(d.id)}>
                  <span>{d.label}{years[d.id] ? <span className="block normal-case tracking-normal text-[var(--ink-500)]">{years[d.id]}</span> : null}</span>
                  <span aria-hidden="true" className="w-2 text-[var(--ink-900)]">{by === d.id ? (descending ? '↓' : '↑') : ''}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
          {sorted.map((r) => {
            const nepal = r.iso3 === 'NPL';
            return (
              <tr key={r.iso3} className="border-b border-[var(--ink-200)] last:border-0" style={nepal ? { background: 'var(--paper-2)' } : undefined}>
                <th scope="row" className={`px-3 py-2.5 text-left whitespace-nowrap ${nepal ? 'font-semibold' : 'font-medium'} text-[var(--ink-900)]`}>{r.name}</th>
                {NEIGHBOUR_INDICATORS.map((d) => {
                  const cell = r.cells[d.id];
                  return (
                    <td key={d.id} className={`px-3 py-2.5 text-right whitespace-nowrap ${nepal ? 'font-semibold text-[var(--ink-900)]' : 'text-[var(--ink-700)]'}`}>
                      {cell ? formatIndicator(d.unit, cell.value) : '–'}
                      {cell && years[d.id] != null && cell.year !== years[d.id] ? <span className="block text-xs font-normal text-[var(--ink-500)]">{cell.year}</span> : null}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
