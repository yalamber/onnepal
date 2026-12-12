import { describe, expect, test } from 'vitest';
import { LAND_NOTE, LAND_UNITS, convertLand, formatAmount, hillParts, readLandQuery, teraiParts, toSqFt, writtenHill, writtenTerai } from '@/lib/land-units';

const sqft = (unit: string) => LAND_UNITS.find((u) => u.key === unit)!.sqft;

describe('the sizes of the units', () => {
  test('hill units: a ropani is 74 feet by 74 feet, 16 aana, 64 paisa, 256 daam', () => {
    expect(sqft('ropani')).toBe(74 * 74);
    expect(sqft('ropani')).toBe(16 * sqft('aana'));
    expect(sqft('aana')).toBe(342.25);
    expect(sqft('aana')).toBe(4 * sqft('paisa'));
    expect(sqft('paisa')).toBe(4 * sqft('daam'));
  });
  test('Tarai units: a bigha is 72,900 square feet, 20 kattha, 400 dhur', () => {
    expect(sqft('bigha')).toBe(72900);
    expect(sqft('bigha')).toBe(20 * sqft('kattha'));
    expect(sqft('kattha')).toBe(3645);
    expect(sqft('kattha')).toBe(20 * sqft('dhur'));
    expect(sqft('dhur')).toBe(182.25);
  });
  test('the figures people quote, to their rounding', () => {
    expect(convertLand(1, 'ropani', 'sqm')).toBeCloseTo(508.74, 2);
    expect(convertLand(1, 'aana', 'sqm')).toBeCloseTo(31.80, 2);
    expect(convertLand(1, 'paisa', 'sqm')).toBeCloseTo(7.95, 2);
    expect(convertLand(1, 'daam', 'sqm')).toBeCloseTo(1.99, 2);
    expect(convertLand(1, 'bigha', 'sqm')).toBeCloseTo(6772.63, 2);
    expect(convertLand(1, 'kattha', 'sqm')).toBeCloseTo(338.63, 2);
    expect(convertLand(1, 'dhur', 'sqm')).toBeCloseTo(16.93, 2);
    expect(convertLand(1, 'bigha', 'ropani')).toBeCloseTo(13.31, 2);
    expect(convertLand(1, 'hectare', 'sqm')).toBeCloseTo(10000, 6);
    expect(convertLand(1, 'acre', 'sqft')).toBe(43560);
  });
  test('there and back', () => {
    expect(convertLand(convertLand(3.5, 'kattha', 'aana')!, 'aana', 'kattha')).toBeCloseTo(3.5, 10);
    expect(toSqFt(2, 'ropani')).toBe(10952);
  });
});

describe('as written on a land paper', () => {
  test('ropani-aana-paisa-daam', () => {
    expect(hillParts(5476)).toEqual({ ropani: 1, aana: 0, paisa: 0, daam: 0 });
    expect(hillParts(5476 + 2 * 342.25 + 3 * 85.5625 + 1.5 * 21.390625)).toEqual({ ropani: 1, aana: 2, paisa: 3, daam: 1.5 });
    expect(writtenHill(5476 + 2 * 342.25 + 3 * 85.5625 + 1.5 * 21.390625)).toBe('1-2-3-1.5');
    expect(writtenHill(1000)).toBe('0-2-3-2.75');
  });
  test('a hair under a whole unit rounds up into it, never "4 daam"', () => {
    expect(hillParts(342.25 - 0.0001)).toEqual({ ropani: 0, aana: 1, paisa: 0, daam: 0 });
    expect(hillParts(5476 - 0.0001)).toEqual({ ropani: 1, aana: 0, paisa: 0, daam: 0 });
    expect(teraiParts(3645 - 0.0001)).toEqual({ bigha: 0, kattha: 1, dhur: 0 });
  });
  test('bigha-kattha-dhur', () => {
    expect(teraiParts(72900 + 5 * 3645 + 10 * 182.25)).toEqual({ bigha: 1, kattha: 5, dhur: 10 });
    expect(writtenTerai(72900 + 5 * 3645 + 10.25 * 182.25)).toBe('1-5-10.25');
    expect(writtenTerai(1000)).toBe('0-0-5.49');
  });
});

describe('what the page is asked', () => {
  test('an amount and a unit', () => {
    expect(readLandQuery({ amount: '4', unit: 'aana' })).toEqual({ ok: true, sqft: 1369, asked: '4 aana' });
    expect(readLandQuery({ amount: '1,500', unit: 'sqft' })).toEqual({ ok: true, sqft: 1500, asked: '1,500 square feet' });
    expect(readLandQuery({ amount: '1', unit: 'ropani' })).toMatchObject({ asked: '1 ropani' });
    expect(readLandQuery({ amount: '2.5', unit: 'kattha' })).toMatchObject({ ok: true, sqft: 9112.5 });
  });
  test('a hill land paper: ropani, aana, paisa, daam; blanks are zero', () => {
    expect(readLandQuery({ r: '1', a: '2', p: '3', d: '1.5' })).toEqual({ ok: true, sqft: 5476 + 684.5 + 256.6875 + 32.0859375, asked: '1-2-3-1.5 (ropani-aana-paisa-daam)' });
    expect(readLandQuery({ a: '4' })).toEqual({ ok: true, sqft: 1369, asked: '0-4-0-0 (ropani-aana-paisa-daam)' });
  });
  test('a Tarai land paper: bigha, kattha, dhur', () => {
    expect(readLandQuery({ b: '1', k: '5', dh: '10' })).toEqual({ ok: true, sqft: 72900 + 18225 + 1822.5, asked: '1-5-10 (bigha-kattha-dhur)' });
  });
  test('nothing asked: one ropani', () => {
    expect(readLandQuery({})).toEqual({ ok: true, sqft: 5476, asked: '1 ropani' });
  });
  test('what cannot be an area is refused in words', () => {
    expect(readLandQuery({ amount: 'abc', unit: 'aana' })).toEqual({ ok: false, error: 'Type the area as a number, such as 4 or 2.5.' });
    expect(readLandQuery({ amount: '-4', unit: 'aana' })).toMatchObject({ ok: false });
    expect(readLandQuery({ amount: '4', unit: 'furlong' })).toEqual({ ok: false, error: 'Choose a unit from the list.' });
    expect(readLandQuery({ amount: '4' })).toEqual({ ok: false, error: 'Choose a unit from the list.' });
    expect(readLandQuery({ r: 'x' })).toMatchObject({ ok: false });
    expect(readLandQuery({ amount: '99999999999', unit: 'bigha' })).toEqual({ ok: false, error: 'That is larger than Nepal. Type a smaller area.' });
    expect(readLandQuery({ amount: '4', unit: 'constructor' })).toMatchObject({ ok: false });
  });
});

describe('writing a figure', () => {
  test('no more decimals than mean anything, and none for whole numbers', () => {
    expect(formatAmount(5476)).toBe('5,476');
    expect(formatAmount(508.73704704)).toBe('508.74');
    expect(formatAmount(0.0625)).toBe('0.0625');
    expect(formatAmount(13.312582)).toBe('13.3126');
    expect(formatAmount(0.00000123)).toBe('0.0000012');
    expect(formatAmount(0)).toBe('0');
  });
  test('the note says what the sizes rest on and what counts in a sale', () => {
    expect(LAND_NOTE).toMatch(/74 feet by 74 feet/);
    expect(LAND_NOTE).toMatch(/508\.72/);
    expect(LAND_NOTE).toMatch(/land ownership certificate/);
  });
});
