'use client';

import { useState } from 'react';
import { filterVeg } from '@/lib/veg-names';

export interface VegRow { name: string; en: string | null; unit: string; unitEn: string | null; min: number; max: number; avg: number; staple: boolean }

const price = (n: number) => `रू ${n.toLocaleString('en-IN')}`;

function Table({ rows }: { rows: VegRow[] }) {
  return (
    <div className="overflow-x-auto rounded-[var(--r-md)] border border-[var(--ink-200)]">
      <table className="w-full text-sm" style={{ minWidth: 520 }}>
        <thead>
          <tr className="text-left border-b border-[var(--ink-200)]">
            <th scope="col" className="t-meta font-normal px-4 py-3">Commodity · कृषि उपज</th>
            <th scope="col" className="t-meta font-normal px-4 py-3">Unit</th>
            <th scope="col" className="t-meta font-normal px-4 py-3 text-right">Min</th>
            <th scope="col" className="t-meta font-normal px-4 py-3 text-right">Avg</th>
            <th scope="col" className="t-meta font-normal px-4 py-3 text-right">Max</th>
          </tr>
        </thead>
        <tbody style={{ fontVariantNumeric: 'tabular-nums' }}>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-[var(--ink-100)] last:border-b-0">
              <th scope="row" className="px-4 py-2.5 text-left font-normal">
                {r.en && <span className="font-medium text-[var(--ink-900)]">{r.en}</span>}
                <span className={`t-deva ${r.en ? 't-meta ml-2' : 'text-[var(--ink-900)]'}`} lang="ne">{r.name}</span>
              </th>
              <td className="px-4 py-2.5 text-[var(--ink-700)]">{r.unitEn ?? <span className="t-deva" lang="ne">{r.unit}</span>}</td>
              <td className="px-4 py-2.5 text-right text-[var(--ink-700)]">{price(r.min)}</td>
              <td className="px-4 py-2.5 text-right text-[var(--ink-900)] font-medium">{price(r.avg)}</td>
              <td className="px-4 py-2.5 text-right text-[var(--ink-700)]">{price(r.max)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Every commodity in the day's table: type to find one, in English or Nepali, or open the whole list. */
export function VegFinder({ rows }: { rows: VegRow[] }) {
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const searching = typed.trim() !== '';
  const found = searching ? filterVeg(rows, typed) : rows.filter((r) => !r.staple);
  const others = rows.filter((r) => !r.staple).length;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <label className="block">
          <span className="t-meta block mb-1">Find a commodity</span>
          <input
            type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="okra, apple, भिण्डी"
            className="w-64 max-w-full rounded-[var(--r-sm)] border border-[var(--ink-300)] bg-white px-3 py-2 text-[15px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          />
        </label>
        {!searching && (
          <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? 'Hide' : 'Show'} the {others} other commodities
          </button>
        )}
      </div>
      <p className="t-meta mb-3" role="status" aria-live="polite">
        {searching ? (found.length === 0 ? `Nothing in today's table matches "${typed.trim()}".` : `${found.length} of ${rows.length} commodities`) : ''}
      </p>
      {(searching ? found.length > 0 : open) && <Table rows={found} />}
    </div>
  );
}
