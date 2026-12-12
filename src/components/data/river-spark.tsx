import { formatFlow, type RiverDay, type RiverForecastDay } from '@/lib/rivers';

/**
 * A river's last month and the week ahead as one small line: solid for the
 * days that have been, dashed for the middle of the forecast, with a light
 * band up to the forecast's highest run. Drawn on the server; the numbers
 * are beside it and in the JSON, so it carries no hover layer.
 */
export function RiverSpark({ days, forecast, usual }: { days: RiverDay[]; forecast: RiverForecastDay[]; usual?: number | null }) {
  const W = 220;
  const H = 54;
  const PAD = 4;
  const n = days.length + forecast.length;
  if (days.length < 2) return null;
  const top = Math.max(...days.map((d) => d.flow), ...forecast.map((d) => d.max), usual ?? 0) * 1.08;
  const x = (i: number) => PAD + (i / Math.max(1, n - 1)) * (W - PAD * 2);
  // From zero, so a river that is nearly dry looks it.
  const y = (v: number) => H - PAD - (top > 0 ? v / top : 0) * (H - PAD * 2);
  const path = (pts: Array<[number, number]>) => pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  const past = days.map((d, i): [number, number] => [x(i), y(d.flow)]);
  const last = past[past.length - 1];
  const ahead = forecast.map((d, i): [number, number] => [x(days.length + i), y(d.median)]);
  const upper = forecast.map((d, i): [number, number] => [x(days.length + i), y(d.max)]);
  const lows = Math.min(...days.map((d) => d.flow));
  const highs = Math.max(...days.map((d) => d.flow));
  const label = `Over the last month it ran between ${formatFlow(lows)} and ${formatFlow(highs)} m³/s`
    + (forecast.length
      ? `; the forecast for the next ${forecast.length} days peaks at about ${formatFlow(Math.max(...forecast.map((d) => d.median)))} m³/s, and at ${formatFlow(Math.max(...forecast.map((d) => d.max)))} in the highest of the model's runs.`
      : '.');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={label} className="block max-w-full h-auto">
      {usual != null && usual > 0 && (
        <line x1={PAD} x2={W - PAD} y1={y(usual)} y2={y(usual)} stroke="var(--ink-300)" strokeWidth="1" strokeDasharray="2 3">
          <title>Usual for the month</title>
        </line>
      )}
      {ahead.length > 0 && (
        <path d={`${path([last, ...upper])} ${[...ahead].reverse().map(([px, py]) => `L${px.toFixed(1)} ${py.toFixed(1)}`).join(' ')} Z`} fill="var(--accent)" opacity="0.14" />
      )}
      <path d={path(past)} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {ahead.length > 0 && <path d={path([last, ...ahead])} fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round" />}
      <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--accent)" stroke="var(--paper)" strokeWidth="2" />
    </svg>
  );
}
