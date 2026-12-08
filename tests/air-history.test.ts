import { describe, test, expect } from 'vitest';
import { parseAirHistory } from '@/lib/open-data';

function hours(day: string, values: unknown[]) {
  return values.map((_, i) => `${day}T${String(i).padStart(2, '0')}:00`);
}

describe('parseAirHistory', () => {
  test('averages hourly readings into Kathmandu-day points, oldest first, excluding today', () => {
    const a = Array(24).fill(100);
    const b = [...Array(12).fill(50), ...Array(12).fill(70)];
    const payload = {
      hourly: {
        time: [...hours('2026-12-06', a), ...hours('2026-12-07', b), ...hours('2026-12-08', a)],
        us_aqi: [...a, ...b, ...a],
        pm2_5: [...a.map(() => 40.04), ...b.map((v) => v / 2), ...a],
      },
    };
    expect(parseAirHistory(payload, '2026-12-08')).toEqual([
      { day: '2026-12-06', aqi: 100, pm25: 40 },
      { day: '2026-12-07', aqi: 60, pm25: 30 },
    ]);
  });

  test('skips days with too few readings and tolerates nulls', () => {
    const sparse = [...Array(10).fill(80), ...Array(14).fill(null)];
    const full = [...Array(20).fill(90), ...Array(4).fill(null)];
    const payload = {
      hourly: {
        time: [...hours('2026-12-05', sparse), ...hours('2026-12-06', full)],
        us_aqi: [...sparse, ...full],
        pm2_5: [...sparse, ...full],
      },
    };
    expect(parseAirHistory(payload, '2026-12-08')).toEqual([{ day: '2026-12-06', aqi: 90, pm25: 90 }]);
  });

  test('returns [] for malformed payloads', () => {
    expect(parseAirHistory(null, '2026-12-08')).toEqual([]);
    expect(parseAirHistory({ hourly: { time: ['x'] } }, '2026-12-08')).toEqual([]);
  });
});
