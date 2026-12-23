import { unstable_doesMiddlewareMatch as doesProxyMatch } from 'next/experimental/testing/server';
import { expect, it } from 'vitest';
import { config } from '../proxy';

const renews = (url: string) => doesProxyMatch({ config, nextConfig: {}, url });

it.each(['/', '/courses/1', '/learner-api/me/courses/1/launch'])('renews for %s', (url) => {
  expect(renews(url)).toBe(true);
});

it.each(['/learner-api/media/videos/a-token', '/auth/sign-in', '/health', '/_next/static/a.js'])(
  'leaves %s alone',
  (url) => {
    expect(renews(url)).toBe(false);
  },
);
