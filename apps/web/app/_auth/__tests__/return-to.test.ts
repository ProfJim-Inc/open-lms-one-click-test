import { expect, it } from 'vitest';
import { safeReturnTo } from '../return-to';

it.each(['/', '/admin/people', '/courses/abc?page=2', '/authors'])('keeps %s', (path) => {
  expect(safeReturnTo(path)).toBe(path);
});

it.each([
  null,
  '',
  'https://evil.example',
  '//evil.example',
  '/\\evil.example',
  '/.//evil.example',
  '/x/..//evil.example',
  '/\t/evil.example',
  'javascript:alert(1)',
  'admin',
  '/auth/sign-in',
  '/auth/sign-out',
  '/x/../auth/callback',
])('goes home instead of %j', (path) => {
  expect(safeReturnTo(path)).toBe('/');
});
