import { describe, test, expect } from 'vitest';
import { TOOL_BUTTONS, tooltipParts } from '@/lib/map/tool-labels';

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

describe('tooltipParts', () => {
  test('splits a description that opens with the name, and keeps a sentence whole', () => {
    expect(tooltipParts('rings')).toEqual({ title: 'Rings', detail: 'Count hospitals and everyday places within set distances of a spot' });
    expect(tooltipParts('inspect')).toEqual({ title: 'What’s here', detail: 'Coordinates, elevation and municipality of a point' });
    expect(tooltipParts('measure')).toEqual({ title: 'Measure distance and area', detail: null });
    expect(tooltipParts('saved')).toEqual({ title: 'My saved routes', detail: null });
  });
  test('no tooltip repeats its name in its detail line', () => {
    for (const key of Object.keys(TOOL_BUTTONS) as (keyof typeof TOOL_BUTTONS)[]) {
      const { title, detail } = tooltipParts(key);
      if (detail) expect(detail.toLowerCase().startsWith(title.toLowerCase()), key).toBe(false);
    }
  });
});
