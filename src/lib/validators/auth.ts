import { z } from 'zod';

export const signupSchema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  displayName: z.string().min(2, 'Display name must be at least 2 characters').max(100),
});
