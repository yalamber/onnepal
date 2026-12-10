import { describe, it, expect } from 'vitest';
import { createEventSchema, createPlaceSchema } from '@/lib/validators/listings';

describe('createEventSchema', () => {
  const valid = { title: 'Nepal Music Fest', category: 'Music', startDate: '2026-06-15', city: 'Kathmandu' };

  it('accepts minimal valid data', () => {
    expect(createEventSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects missing startDate', () => {
    const { startDate, ...noDate } = valid;
    expect(createEventSchema.safeParse(noDate).success).toBe(false);
  });

  it('accepts full event data', () => {
    const full = {
      ...valid, description: 'Great event', endDate: '2026-06-16',
      startTime: '10:00', endTime: '18:00', venue: 'TU Ground',
      location: 'Kathmandu', ticketPrice: 'Rs. 500',
      ticketUrl: 'https://tickets.example.com', contactPhone: '+977-9841234567',
    };
    expect(createEventSchema.safeParse(full).success).toBe(true);
  });

  it('rejects title under 3 chars', () => {
    expect(createEventSchema.safeParse({ ...valid, title: 'ab' }).success).toBe(false);
  });

  it('requires a city from the known list', () => {
    const { city, ...noCity } = valid;
    expect(createEventSchema.safeParse(noCity).success).toBe(false);
    expect(createEventSchema.safeParse({ ...valid, city: 'Atlantis' }).success).toBe(false);
    expect(createEventSchema.safeParse({ ...valid, city: 'Doha' }).success).toBe(true); // diaspora cities count
  });
});

describe('createPlaceSchema', () => {
  const valid = { title: 'Garden of Dreams', category: 'Park', city: 'Kathmandu' };
  it('accepts a minimal place', () => {
    expect(createPlaceSchema.safeParse(valid).success).toBe(true);
  });
  it('rejects a place without a known city or a title', () => {
    expect(createPlaceSchema.safeParse({ ...valid, city: 'Atlantis' }).success).toBe(false);
    expect(createPlaceSchema.safeParse({ ...valid, title: 'ab' }).success).toBe(false);
  });
});
