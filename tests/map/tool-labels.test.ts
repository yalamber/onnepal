import { describe, test, expect } from 'vitest';
import { TOOL_BUTTONS } from '@/lib/map/tool-labels';

describe('TOOL_BUTTONS', () => {
  const all = Object.values(TOOL_BUTTONS);
  test('every map tool has a short visible label', () => {
    expect(Object.keys(TOOL_BUTTONS).sort()).toEqual(['compare', 'data', 'image', 'import', 'inspect', 'locate', 'measure', 'rings', 'route', 'saved']);
    for (const b of all) {
      expect(b.label.length, b.label).toBeGreaterThan(2);
      expect(b.label.length, b.label).toBeLessThanOrEqual(11);
    }
    expect(new Set(all.map((b) => b.label)).size).toBe(all.length);
  });
  test('the spoken name contains the visible label, so voice control and screen readers agree', () => {
    for (const b of all) expect(b.description.toLowerCase(), b.label).toContain(b.label.toLowerCase());
  });
  test('the description says more than the label', () => {
    for (const b of all) expect(b.description.length, b.label).toBeGreaterThan(b.label.length + 5);
  });
});
