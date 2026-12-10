import { describe, it, expect } from 'vitest';
import { signupSchema } from '@/lib/validators/auth';

describe('signupSchema', () => {
  it('accepts valid signup data', () => {
    const result = signupSchema.safeParse({ email: 'test@example.com', password: 'password123', displayName: 'Test User' });
    expect(result.success).toBe(true);
  });

  it('rejects invalid email', () => {
    const result = signupSchema.safeParse({ email: 'not-email', password: 'password123', displayName: 'Test' });
    expect(result.success).toBe(false);
  });

  it('rejects short password', () => {
    const result = signupSchema.safeParse({ email: 'test@example.com', password: 'short', displayName: 'Test' });
    expect(result.success).toBe(false);
  });

  it('rejects password over 128 chars', () => {
    const result = signupSchema.safeParse({ email: 'test@example.com', password: 'a'.repeat(129), displayName: 'Test' });
    expect(result.success).toBe(false);
  });

  it('rejects short display name', () => {
    const result = signupSchema.safeParse({ email: 'test@example.com', password: 'password123', displayName: 'X' });
    expect(result.success).toBe(false);
  });
});
