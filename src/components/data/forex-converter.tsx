'use client';

import { useState } from 'react';
import { Converter } from '@/components/city/converter';

export interface ConverterRate { iso3: string; name: string; unit: number; buy: number; sell: number }

/** The converter for any of the currencies Nepal Rastra Bank quotes: pick one, then type on either side. */
export function ForexConverter({ rates, rateDate, first = 'USD' }: { rates: ConverterRate[]; rateDate: string; first?: string }) {
  const [sym, setSym] = useState(() => (rates.some((r) => r.iso3 === first) ? first : rates[0]?.iso3 ?? ''));
  const rate = rates.find((r) => r.iso3 === sym);
  if (!rate) return null;
  return (
    <div>
      <div className="city-converter-pick">
        <label htmlFor="forex-converter-currency">Currency</label>
        <select id="forex-converter-currency" className="dd-select" value={sym} onChange={(e) => setSym(e.target.value)}>
          {rates.map((r) => <option key={r.iso3} value={r.iso3}>{r.iso3} · {r.name}</option>)}
        </select>
      </div>
      {/* Keyed by currency: the boxes start again at 100 of the new one. */}
      <Converter key={rate.iso3} currency={rate.iso3} quote={{ buy: rate.buy, sell: rate.sell, unit: rate.unit }} rateDate={rateDate} />
    </div>
  );
}
