import { describe, expect, test } from 'vitest';
import { GOLD_WEIGHT_NOTE, LAL_PER_TOLA, TOLA_GRAMS, commonWeights, metalValue, toTola } from '@/lib/gold-weight';

describe('weights of gold and silver', () => {
  test('a tola is 11.6638 grams and 100 lal', () => {
    expect(TOLA_GRAMS).toBe(11.6638);
    expect(LAL_PER_TOLA).toBe(100);
    expect(toTola(1, 'tola')).toBe(1);
    expect(toTola(11.6638, 'gram')).toBeCloseTo(1, 10);
    expect(toTola(50, 'lal')).toBe(0.5);
  });
  test('the price of a weight, to the rupee', () => {
    expect(metalValue(248400, 1, 'tola')).toBe(248400);
    expect(metalValue(248400, 2.5, 'tola')).toBe(621000);
    expect(metalValue(248400, 1, 'lal')).toBe(2484);
    expect(metalValue(248400, 1, 'gram')).toBe(21297);
  });
  test('agrees with the federation\'s own 10-gram rates to within its rounding', () => {
    // 11 December 2026, from the federation's service: gold 248,400 a tola and 212,965 for 10 g; silver 3,135 and 2,688.
    expect(Math.abs(metalValue(248400, 10, 'gram')! - 212965)).toBeLessThanOrEqual(5);
    expect(Math.abs(metalValue(3135, 10, 'gram')! - 2688)).toBeLessThanOrEqual(1);
    // The day before: 255,700 and 219,220.
    expect(Math.abs(metalValue(255700, 10, 'gram')! - 219220)).toBeLessThanOrEqual(5);
  });
  test('no price for a weight or a rate that is not a positive number', () => {
    expect(metalValue(248400, 0, 'gram')).toBe(0);
    expect(metalValue(248400, -1, 'gram')).toBeNull();
    expect(metalValue(248400, NaN, 'gram')).toBeNull();
    expect(metalValue(0, 1, 'gram')).toBeNull();
    expect(metalValue(NaN, 1, 'gram')).toBeNull();
    expect(metalValue(248400, 1e12, 'tola')).toBeNull();
  });
  test('the weights people ask for', () => {
    expect(commonWeights(248400)).toEqual([
      { label: '1 gram', rupees: 21297 },
      { label: '10 grams', rupees: 212967 },
      { label: '1 lal', rupees: 2484 },
      { label: '1 tola', rupees: 248400 },
    ]);
  });
  test('the note says it is the metal\'s price and how it was worked out', () => {
    expect(GOLD_WEIGHT_NOTE).toMatch(/11\.6638 grams/);
    expect(GOLD_WEIGHT_NOTE).toMatch(/not what a shop charges/);
  });
});
