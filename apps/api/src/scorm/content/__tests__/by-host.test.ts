import { type IncomingMessage, type ServerResponse } from 'node:http';
import { expect, it } from 'vitest';
import { splitByHost } from '../by-host.js';

const settings = { origin: 'http://content.example.test:4000', webOrigin: 'http://lms.test' };

function answeredBy(host: string | undefined, origin = settings.origin): string {
  let who = 'nobody';
  const listen = splitByHost(
    { ...settings, origin },
    () => void (who = 'content'),
    () => void (who = 'api'),
  );
  const res = {
    writeHead: (status: number) => ({ end: () => void (who = String(status)) }),
  } as unknown as ServerResponse;
  listen({ headers: { host } } as IncomingMessage, res);
  return who;
}

it.each([
  ['content.example.test:4000', 'content'],
  ['content.example.test', 'content'],
  ['CONTENT.example.test', 'content'],
  ['api.example.test:4000', 'api'],
  ['content.example.test.evil.test', 'api'],
  ['', 'api'],
  [undefined, 'api'],
])('gives a request for %s to %s', (host, who) => {
  expect(answeredBy(host)).toBe(who);
});

const ID = '2d0f8c2f-8c77-4f2f-9f77-2f2f7f0f8c03';

it.each([
  [`${ID}.content.example.test`, 'content'],
  ['www.content.example.test', '404'],
  [`a.${ID}.content.example.test:4000`, '404'],
  [`${ID}.content.example.test.`, '404'],
  ['api.example.test', 'api'],
  ['notcontent.example.test', 'api'],
  [undefined, 'api'],
])('with a host name for each package, gives a request for %s to %s', (host, who) => {
  expect(answeredBy(host, 'http://*.content.example.test:4000')).toBe(who);
});
