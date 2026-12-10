import { describe, test, expect } from 'vitest';
import { isMissingTable } from '@/lib/db/queries/saved-routes';

describe('isMissingTable', () => {
  test('recognises D1 saying the table is not there', () => {
    expect(isMissingTable(new Error('D1_ERROR: no such table: saved_routes: SQLITE_ERROR'))).toBe(true);
  });
  test('looks through a wrapping error to its cause', () => {
    expect(isMissingTable(new Error('Failed query: select ...', { cause: new Error('no such table: saved_routes') }))).toBe(true);
  });
  test('is false for other errors and for things that are not errors', () => {
    expect(isMissingTable(new Error('D1_ERROR: UNIQUE constraint failed'))).toBe(false);
    expect(isMissingTable(new Error('no such table: users'))).toBe(false);
    expect(isMissingTable('no such table: saved_routes')).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });
});
