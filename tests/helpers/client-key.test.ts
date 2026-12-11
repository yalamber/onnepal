import { describe, test, expect } from 'vitest';
import { networkOf, visitorKey } from '@/lib/helpers/client-key';

describe('networkOf', () => {
  test('an IPv4 address stands for itself', () => {
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
    expect(networkOf(' 203.0.113.7 ')).toBe('203.0.113.7');
  });
  test('an IPv6 address stands for its /64: one household or phone has the whole block', () => {
    expect(networkOf('2400:1a00:b040:1234:aaaa:bbbb:cccc:dddd')).toBe('2400:1a00:b040:1234');
    expect(networkOf('2400:1a00:b040:1234::1')).toBe('2400:1a00:b040:1234');
    expect(networkOf('2400:1A00:B040:1234:1:2:3:4')).toBe('2400:1a00:b040:1234');
    expect(networkOf('2400:1a00::1')).toBe('2400:1a00:0:0');
    expect(networkOf('::1')).toBe('0:0:0:0');
  });
  test('nothing usable', () => {
    expect(networkOf('')).toBe('unknown');
    expect(networkOf(null)).toBe('unknown');
    expect(networkOf('not an address')).toBe('unknown');
  });
});

describe('visitorKey', () => {
  test('the same visitor in the same hour gets the same key; the address itself is not in it', async () => {
    const a = await visitorKey('203.0.113.7', 'secret', '2026-12-12T02');
    expect(a).toBe(await visitorKey('203.0.113.7', 'secret', '2026-12-12T02'));
    expect(a).toMatch(/^[0-9a-f]{24}$/);
    expect(a).not.toContain('203');
  });
  test('another visitor, another hour or another secret gives another key', async () => {
    const a = await visitorKey('203.0.113.7', 'secret', '2026-12-12T02');
    expect(await visitorKey('203.0.113.8', 'secret', '2026-12-12T02')).not.toBe(a);
    expect(await visitorKey('203.0.113.7', 'secret', '2026-12-12T03')).not.toBe(a);
    expect(await visitorKey('203.0.113.7', 'other', '2026-12-12T02')).not.toBe(a);
  });
  test('two addresses in one IPv6 /64 are one visitor', async () => {
    expect(await visitorKey('2400:1a00:b040:1234::1', 's', 'h')).toBe(await visitorKey('2400:1a00:b040:1234:ffff::9', 's', 'h'));
  });
});
