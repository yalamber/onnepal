'use client';

import { useState } from 'react';
import { fromNpr, parseAmount, toNpr, type Quote } from '@/lib/convert';
import './converter.css';

/** Two linked boxes: local money on one side, rupees on the other, at NRB reference rates. */
export function Converter({ currency, quote, rateDate }: { currency: string; quote: Quote; rateDate: string }) {
  const [foreign, setForeign] = useState('100');
  const [rupees, setRupees] = useState(() => String(toNpr(100, quote) ?? ''));

  const onForeign = (v: string) => {
    setForeign(v);
    const amount = parseAmount(v);
    const n = amount == null ? null : toNpr(amount, quote);
    setRupees(n == null ? '' : String(n));
  };
  const onRupees = (v: string) => {
    setRupees(v);
    const amount = parseAmount(v);
    const n = amount == null ? null : fromNpr(amount, quote);
    setForeign(n == null ? '' : String(n));
  };

  return (
    <div className="city-converter">
      <div className="city-converter-row">
        <label>
          <span>{currency}</span>
          <input inputMode="decimal" value={foreign} onChange={(e) => onForeign(e.target.value)} aria-label={`Amount in ${currency}`} />
        </label>
        <span className="city-converter-eq" aria-hidden="true">=</span>
        <label>
          <span>Nepali rupees</span>
          <input inputMode="decimal" value={rupees} onChange={(e) => onRupees(e.target.value)} aria-label="Amount in Nepali rupees" />
        </label>
      </div>
      <p>
        Nepal Rastra Bank reference rates for {rateDate}: a bank buys {quote.unit} {currency} at रू {quote.buy.toFixed(2)} and sells at रू {quote.sell.toFixed(2)}.
        {' '}{currency} to rupees uses the buying rate; rupees to {currency} the selling rate. These are reference rates, not an offer: banks and remittance companies use their own rate and charge fees, so what arrives will be less.
      </p>
    </div>
  );
}
