'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { districtSlug } from '@/lib/districts/rules';
import {
  DENSITY_CLASSES, POPULATION, density, densityClass, formatDensity, roundPeople, share, sortDistricts, womenPer100Men,
  type DistrictSort,
} from '@/lib/population';

const COLUMNS: Array<{ key: DistrictSort; label: string; numeric: boolean; wide?: boolean }> = [
  { key: 'name', label: 'District', numeric: false },
  { key: 'total', label: 'People', numeric: true },
  { key: 'density', label: 'Per km²', numeric: true },
  { key: 'under15', label: 'Under 15', numeric: true },
  { key: 'over65', label: '65 and over', numeric: true },
  { key: 'women', label: 'Women per 100 men', numeric: true, wide: true },
];

/**
 * The 77 districts, sortable by any column. Numbers are a projection, so
 * they are shown to two figures; the JSON has them in full.
 */
export function DistrictTable() {
  // Read here rather than handed down: the table is in this file's bundle once, not also in the page's data.
  const rows = POPULATION.districts;
  const [by, setBy] = useState<DistrictSort>('total');
  const [descending, setDescending] = useState(true);
  const sorted = useMemo(() => sortDistricts(rows, by, descending), [rows, by, descending]);

  const sortBy = (key: DistrictSort) => {
    if (key === by) return setDescending((d) => !d);
    setBy(key);
    setDescending(key !== 'name'); // numbers start with the largest, names at A
  };

  return (
    <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]" role="region" aria-label="People by district" tabIndex={0}>
      <table className="w-full text-sm" style={{ minWidth: 560 }}>
        <caption className="sr-only">People by district; press a column heading to sort by it</caption>
        <thead>
          <tr className="text-left border-b border-[var(--ink-200)] bg-[var(--paper-2)]">
            {COLUMNS.map((c) => (
              <th
                key={c.key}
                scope="col"
                aria-sort={by === c.key ? (descending ? 'descending' : 'ascending') : 'none'}
                className={`font-normal px-3 py-2 ${c.numeric ? 'text-right' : ''} ${c.wide ? 'hidden md:table-cell' : ''}`}
              >
                <button type="button" className="t-meta inline-flex items-center gap-1 py-1 hover:text-[var(--ink-900)]" onClick={() => sortBy(c.key)}>
                  {c.label}
                  <span aria-hidden="true" className="w-2 text-[var(--ink-900)]">{by === c.key ? (descending ? '↓' : '↑') : ''}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
          {sorted.map((d) => {
            const perKm2 = density(d);
            return (
              <tr key={d.name} className="border-b border-[var(--ink-200)] last:border-0">
                <th scope="row" className="px-3 py-2.5 text-left font-medium text-[var(--ink-900)]">
                  <Link href={`/district/${districtSlug(d.name)}`} className="underline underline-offset-4 decoration-[var(--ink-300)] hover:decoration-[var(--ink-900)]">{d.name}</Link>
                  <span className="block font-normal text-xs text-[var(--ink-500)]">{d.province}</span>
                </th>
                <td className="px-3 py-2.5 text-right text-[var(--ink-900)]">{roundPeople(d.total)}</td>
                <td className="px-3 py-2.5 text-right text-[var(--ink-700)]">
                  <span className="inline-flex items-center gap-2">
                    {formatDensity(perKm2)}
                    <i aria-hidden="true" className="inline-block h-3 w-3 rounded-[3px] border border-[var(--ink-200)]" style={{ background: DENSITY_CLASSES[densityClass(perKm2)].color }} />
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right text-[var(--ink-700)]">{share(d.under15, d.total)}</td>
                <td className="px-3 py-2.5 text-right text-[var(--ink-700)]">{share(d.over65, d.total)}</td>
                <td className="hidden md:table-cell px-3 py-2.5 text-right text-[var(--ink-700)]">{womenPer100Men(d)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
