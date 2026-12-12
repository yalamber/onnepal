'use client';

import { useState } from 'react';
import { parseAmount } from '@/lib/convert';
import { GOLD_WEIGHT_NOTE, WEIGHT_UNITS, metalValue, type WeightUnit } from '@/lib/gold-weight';
import '@/components/city/converter.css';

const rupees = (n: number) => `रू ${n.toLocaleString('en-IN')}`;

/** The price of a weight of gold or silver at the federation's rate for the day. */
export function GoldCalculator({ goldPerTola, silverPerTola }: { goldPerTola: number; silverPerTola: number | null }) {
  const [metal, setMetal] = useState<'gold' | 'silver'>('gold');
  const [weight, setWeight] = useState('10');
  const [unit, setUnit] = useState<WeightUnit>('gram');

  const perTola = metal === 'silver' && silverPerTola ? silverPerTola : goldPerTola;
  const amount = parseAmount(weight);
  const value = amount == null ? null : metalValue(perTola, amount, unit);
  const unitLabel = WEIGHT_UNITS.find((u) => u.key === unit)!.label;

  return (
    <div className="city-converter">
      <div className="city-converter-row">
        {silverPerTola ? (
          <label>
            <span>Metal</span>
            <select className="dd-select" value={metal} onChange={(e) => setMetal(e.target.value === 'silver' ? 'silver' : 'gold')}>
              <option value="gold">Fine gold</option>
              <option value="silver">Silver</option>
            </select>
          </label>
        ) : null}
        <label>
          <span>Weight</span>
          <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} aria-label="Weight" />
        </label>
        <label>
          <span>In</span>
          <select className="dd-select" value={unit} onChange={(e) => setUnit(e.target.value as WeightUnit)} aria-label="Unit of weight">
            {WEIGHT_UNITS.map((u) => <option key={u.key} value={u.key}>{u.label}</option>)}
          </select>
        </label>
      </div>
      <div className="city-converter-out" role="status" aria-live="polite">
        {value == null ? (
          <small>Type a weight, such as 10 or 2.5.</small>
        ) : (
          <>
            {rupees(value)}
            <small>{weight.trim()} {unitLabel} of {metal === 'silver' && silverPerTola ? 'silver' : 'fine gold'} at {rupees(perTola)} a tola</small>
          </>
        )}
      </div>
      <p>{GOLD_WEIGHT_NOTE}</p>
    </div>
  );
}
