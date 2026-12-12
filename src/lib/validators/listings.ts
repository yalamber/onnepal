import { z } from 'zod';
import { ALL_CITIES } from '@/lib/nepal-cities';

// Whitelist of valid city names for strict equality. Stays in sync with the
// dropdown the user picks from.
// Nepal + diaspora hubs — anywhere Nepalis post content from.
const KNOWN_CITY_NAMES = new Set(ALL_CITIES.map((c) => c.name));

export const requiredCity = z
  .string()
  .min(1, 'City is required')
  .max(100)
  .refine((v) => KNOWN_CITY_NAMES.has(v), { message: 'Pick a city from the list' });

/** A calendar date as the date picker sends it. */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');
/** An optional one: the form sends '' or null when it is left empty. */
export const optionalIsoDate = z.union([z.literal(''), isoDate]).nullish();

export const createEventSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().max(2000).nullish(),
  category: z.string().min(1),
  startDate: isoDate,
  endDate: optionalIsoDate,
  startTime: z.string().nullish(),
  endTime: z.string().nullish(),
  venue: z.string().max(200).nullish(),
  location: z.string().max(200).nullish(),
  city: requiredCity,
  ticketPrice: z.string().max(100).nullish(),
  ticketUrl: z.string().max(500).nullish(),
  contactPhone: z.string().max(20).nullish(),
  contactWhatsapp: z.string().max(20).nullish(),
  imageUrls: z.array(z.string().max(500)).max(5).optional(),
});

export const createPlaceSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().max(2000).nullish(),
  category: z.string().min(1),
  location: z.string().max(200).nullish(),
  city: requiredCity,
  address: z.string().max(500).nullish(),
  contactPhone: z.string().max(20).nullish(),
  contactWhatsapp: z.string().max(20).nullish(),
  website: z.string().max(500).nullish(),
  imageUrls: z.array(z.string().max(500)).max(5).optional(),
});
