import { describe, expect, test } from 'vitest';
import { NE_UNDER_100, NUMBER_WORDS_MAX, amountWords, englishWords, groupInternational, groupSouthAsian, nepaliWords, toNepaliDigits } from '@/lib/number-words';

describe('the words to 99', () => {
  test('a hundred of them, each different', () => {
    expect(NE_UNDER_100).toHaveLength(100);
    expect(new Set(NE_UNDER_100).size).toBe(100);
  });
  test('the round tens and a few known ones', () => {
    expect([10, 20, 30, 40, 50, 60, 70, 80, 90].map((n) => NE_UNDER_100[n])).toEqual(['दश', 'बीस', 'तीस', 'चालीस', 'पचास', 'साठी', 'सत्तरी', 'असी', 'नब्बे']);
    expect(NE_UNDER_100[25]).toBe('पच्चीस');
    expect(NE_UNDER_100[99]).toBe('उनान्सय');
  });
});

describe('whole numbers in words', () => {
  test('Nepali', () => {
    expect(nepaliWords(0)).toBe('शून्य');
    expect(nepaliWords(100)).toBe('एक सय');
    expect(nepaliWords(125000)).toBe('एक लाख पच्चीस हजार');
    expect(nepaliWords(1234567)).toBe('बाह्र लाख चौँतीस हजार पाँच सय सतसट्ठी');
    expect(nepaliWords(10000000)).toBe('एक करोड');
    expect(nepaliWords(305)).toBe('तीन सय पाँच');
    expect(nepaliWords(123456789012)).toBe('एक खर्ब तेइस अर्ब पैँतालीस करोड सतसट्ठी लाख उनान्नब्बे हजार बाह्र');
  });
  test('English, by the same scale', () => {
    expect(englishWords(0)).toBe('zero');
    expect(englishWords(125000)).toBe('one lakh twenty-five thousand');
    expect(englishWords(1234567)).toBe('twelve lakh thirty-four thousand five hundred sixty-seven');
    expect(englishWords(10000000)).toBe('one crore');
    expect(englishWords(2000000000)).toBe('two arab');
  });
  test('outside the range, or not whole: an error, not a wrong word', () => {
    expect(() => nepaliWords(-1)).toThrow();
    expect(() => nepaliWords(1.5)).toThrow();
    expect(() => englishWords(NUMBER_WORDS_MAX + 1)).toThrow();
    expect(nepaliWords(NUMBER_WORDS_MAX)).toMatch(/^उनान्सय खर्ब उनान्सय अर्ब/);
  });
});

describe('digits', () => {
  test('grouped as Nepal does, as most of the world does, and in Nepali digits', () => {
    expect(groupSouthAsian(1234567)).toBe('12,34,567');
    expect(groupSouthAsian(999)).toBe('999');
    expect(groupSouthAsian(1000)).toBe('1,000');
    expect(groupInternational(1234567)).toBe('1,234,567');
    expect(toNepaliDigits('12,34,567')).toBe('१२,३४,५६७');
  });
});

describe('an amount', () => {
  test('rupees and paisa, the way a cheque writes them', () => {
    expect(amountWords('125000.50')).toEqual({
      rupees: 125000, paisa: 50,
      digits: { southAsian: '1,25,000.50', international: '125,000.50', nepali: '१,२५,०००.५०' },
      ne: 'एक लाख पच्चीस हजार रुपैयाँ पचास पैसा मात्र',
      en: 'One lakh twenty-five thousand rupees and fifty paisa only',
    });
  });
  test('one paisa is "01", not "1"; a single decimal is tens of paisa', () => {
    expect(amountWords('5.01')!.digits.southAsian).toBe('5.01');
    expect(amountWords('5.5')!.paisa).toBe(50);
  });
  test('typed with commas, spaces, Nepali digits or "Rs"', () => {
    expect(amountWords('1,25,000')!.rupees).toBe(125000);
    expect(amountWords('१२५०००')!.rupees).toBe(125000);
    expect(amountWords('Rs. 500')!.rupees).toBe(500);
    expect(amountWords('रु. ५००')!.rupees).toBe(500);
    expect(amountWords('1')!.en).toBe('One rupee only');
  });
  test('not an amount: nothing', () => {
    for (const bad of ['', 'abc', '1.234', '-5', '1e5', '12..3']) expect(amountWords(bad), bad).toBeNull();
    expect(amountWords('99999999999999')).toBeNull();
  });
});
