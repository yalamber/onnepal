/**
 * Server-rendered single-series trend: headline value + delta, a 2px accent
 * sparkline, direct start/min/max/end labels, and a collapsible value table
 * for accessibility. No client JS. Generalized from the /remit USD trend.
 */

export interface TrendPoint {
  label: string; // short display label for the x position (e.g. "Dec 8")
  value: number;
  /** Where it sits along the line, when the points are not evenly spaced (a year, for a series with gaps). */
  x?: number;
}

export function TrendBlock({
  title,
  unit,
  points,
  decimals = 2,
  higherIsWorse = false,
  neutral = false,
  xLabel = 'Day',
  thousands = false,
  showChange = true,
}: {
  title: string;        // e.g. "USD 1 → NPR · NRB sell"
  unit: string;         // value prefix, e.g. "रू"
  points: TrendPoint[]; // ascending; needs ≥ 2 to render
  decimals?: number;
  higherIsWorse?: boolean; // e.g. AQI: a rise is bad news, so colour it red
  neutral?: boolean;       // neither direction is good or bad news (births per woman): no green or red
  xLabel?: string;         // heading of the first column in the table of values
  thousands?: boolean;     // group in thousands (1,162,365), not lakhs (11,62,365): counts of foreign visitors
  showChange?: boolean;    // the first-to-last change; off where it says nothing (sixty years of growth)
}) {
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const first = values[0];
  const last = values[values.length - 1];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const delta = last - first;
  const deltaPct = first !== 0 ? (delta / first) * 100 : 0;
  // A true minus sign for negative values (net migration).
  const fmt = (v: number) => v.toLocaleString(thousands ? 'en-US' : 'en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/^-/, '−');

  const W = 640;
  const H = 140;
  const PAD = 8;
  const span = Math.max(max - min, Math.abs(max) * 0.004, 0.5);
  // By position along the line when every point says where it is (years with gaps); evenly otherwise.
  const placed = points.every((p) => typeof p.x === 'number') && points[points.length - 1].x! > points[0].x!;
  const x0 = placed ? points[0].x! : 0;
  const xSpan = placed ? points[points.length - 1].x! - x0 : points.length - 1;
  const x = (i: number) => PAD + (((placed ? points[i].x! : i) - x0) / xSpan) * (W - 2 * PAD);
  const y = (v: number) => PAD + (1 - (v - min) / span) * (H - 2 * PAD);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');

  return (
    <div className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <div>
          <div className="t-meta">{title}</div>
          <div className="t-display" style={{ fontSize: 40, lineHeight: 1.1 }}>
            {unit} {fmt(last)}
          </div>
        </div>
        {showChange && <div className={neutral ? 'text-[var(--ink-500)]' : (delta >= 0) !== higherIsWorse ? 'text-[var(--evergreen-600)]' : 'text-[var(--crimson-600)]'} style={{ fontSize: 15 }}>
          {/* A percentage of a negative or zero start means nothing: the change alone is given. */}
          {delta >= 0 ? '▲' : '▼'} {fmt(Math.abs(delta))}{first > 0 ? ` (${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}%)` : ''} · {points[0].label} → {points[points.length - 1].label}
        </div>}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full mt-5"
        role="img"
        aria-label={`${title}: from ${fmt(first)} on ${points[0].label} to ${fmt(last)} on ${points[points.length - 1].label}; low ${fmt(min)}, high ${fmt(max)}`}
        style={{ maxHeight: 160 }}
      >
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(points.length - 1)} cy={y(last)} r="3.5" fill="var(--accent)" />
      </svg>

      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 t-meta mt-1">
        <span>{points[0].label} · {unit} {fmt(first)}</span>
        <span>low {unit} {fmt(min)} · high {unit} {fmt(max)}</span>
        <span>{points[points.length - 1].label} · {unit} {fmt(last)}</span>
      </div>

      <details className="mt-4">
        <summary className="t-meta cursor-pointer">All values (table)</summary>
        <div className="overflow-x-auto mt-2">
          <table className="text-sm" style={{ minWidth: 260 }}>
            <thead>
              <tr className="text-left border-b border-[var(--ink-200)]">
                <th className="t-meta font-normal py-1.5 pr-6">{xLabel}</th>
                <th className="t-meta font-normal py-1.5 text-right">{unit}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={`${p.label}-${i}`} className="border-b border-[var(--ink-100)] last:border-b-0">
                  <td className="py-1.5 pr-6 text-[var(--ink-700)]">{p.label}</td>
                  <td className="py-1.5 text-right text-[var(--ink-900)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** "2026-12-08" → "Dec 8" (UTC-stable). */
export function dayLabel(isoDay: string): string {
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
