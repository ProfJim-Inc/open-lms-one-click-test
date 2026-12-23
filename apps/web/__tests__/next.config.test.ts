import { expect, it } from 'vitest';
import config from '../next.config.mjs';

it('answers for an uploaded video beside the other learner addresses', async () => {
  expect(await config.rewrites?.()).toEqual([
    { source: '/learner-api/media/videos/:token', destination: '/api/media/videos/:token' },
  ]);
});

async function onEveryPage() {
  const rules = (await config.headers?.()) ?? [];
  return rules.find((rule) => rule.source === '/:path*')?.headers;
}

it('tells other sites nothing about the page a request came from', async () => {
  expect(await onEveryPage()).toContainEqual({ key: 'Referrer-Policy', value: 'same-origin' });
});

it('lets a course in a frame save as it unloads', async () => {
  expect(await onEveryPage()).toContainEqual({ key: 'Permissions-Policy', value: 'unload=*' });
});
