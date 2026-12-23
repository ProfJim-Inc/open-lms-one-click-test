// @vitest-environment node
import { expect, it } from 'vitest';
import { GET } from '../route';

it('answers GET /health with an uncached liveness response', async () => {
  const response = GET();
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({ status: 'ok' });
});
