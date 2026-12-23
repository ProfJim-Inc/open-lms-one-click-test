import { Readable } from 'node:stream';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openPlayerWorld,
  packageZip,
  play,
  playable,
  type Played,
  type PlayerWorld,
  SETTINGS,
} from '../../__tests__/player-world.js';

let w: PlayerWorld;
let played: Played;
beforeAll(async () => {
  w = await openPlayerWorld();
  const extra = [
    { name: 'media/clip.mp4', data: '0123456789' },
    { name: 'Bilder/Übung 1.PNG', data: 'png' },
  ];
  played = await play(await playable(w, packageZip(extra)));
});
afterAll(() => w.close());

const get = (path: string) => request(w.content).get(`${played.path}${path}`);
const scriptOf = (page: string) => /src="([^"]+)"/.exec(page)?.[1] ?? '';

describe('the files of a package', () => {
  it('are served with their type, to the LMS’s pages only', async () => {
    const res = await get('f/index.html?page=2');
    expect(res.text).toBe('<html><body>Lesson</body></html>');
    expect(res.headers['content-type']).toBe('text/html');
    expect(res.headers['content-security-policy']).toBe(
      `frame-ancestors 'self' ${SETTINGS.webOrigin}`,
    );
    expect(res.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'permissions-policy': 'unload=*',
      'cache-control': 'private, max-age=3600',
    });
    expect(res.headers).not.toHaveProperty('x-frame-options');
  });

  it('are found without regard to case or how an accent is written, as on the author’s disk', async () => {
    expect((await get(`f/bilder/${encodeURIComponent('u\u0308bung 1.png')}`)).status).toBe(200);
  });

  it('are never served as a service worker, which would see other launches', async () => {
    expect((await get('f/js/app.js')).status).toBe(200);
    expect((await get('f/js/app.js').set('service-worker', 'script')).status).toBe(404);
  });

  it('are served in parts, so a video can be moved through', async () => {
    const part = await get('f/media/clip.mp4').set('range', 'bytes=2-4');
    expect(part.status).toBe(206);
    expect(part.headers['content-range']).toBe('bytes 2-4/10');
    expect((part.body as Buffer).toString()).toBe('234');
    const past = await get('f/media/clip.mp4').set('range', 'bytes=10-');
    expect(past.status).toBe(416);
    expect(past.headers['content-range']).toBe('bytes */10');
  });

  it('answer a HEAD without a body', async () => {
    const res = await request(w.content).head(`${played.path}f/media/clip.mp4`);
    expect(res.headers['content-length']).toBe('10');
    expect(res.text).toBeUndefined();
  });

  it.each([
    'f/nothing.html',
    'f/..%2f..%2fsecret',
    'f/%2e%2e/index.html',
    'f/js',
    'f/a%00b',
    'f/imsmanifest.xml/',
  ])('are only those in the package: %s is not there', async (path) => {
    expect((await get(path)).status).toBe(404);
  });

  it('fail, and are not served, when storage does not have what was stored', async () => {
    const course = await play(await playable(w, packageZip([{ name: 'gone.txt', data: 'x' }])));
    const key = [...w.store.objects.keys()].filter((k) => k.endsWith('/gone.txt')).at(-1);
    await w.store.deletePrefix(key ?? 'missing');
    const res = await request(w.content).get(`${course.path}f/gone.txt`);
    expect(res.status).toBe(500);
  });

  it('fail, and are not served, when storage has another length than was stored', async () => {
    const course = await play(await playable(w, packageZip([{ name: 'cut.txt', data: 'whole' }])));
    const key = [...w.store.objects.keys()].filter((k) => k.endsWith('/cut.txt')).at(-1) ?? '';
    const cut = { length: 3, contentType: 'text/plain' };
    await w.store.put(key, Readable.from([Buffer.from('who')]), cut);
    const res = await request(w.content).get(`${course.path}f/cut.txt`);
    expect(res.status).toBe(500);
    expect(res.text).not.toContain('who');
  });
});

describe('the page around the content', () => {
  it('runs the LMS’s own scripts only, and only inside the LMS’s page', async () => {
    const res = await get('');
    const policy = res.headers['content-security-policy'];
    expect(policy).toContain("script-src 'self'");
    expect(policy).toContain(`frame-ancestors ${SETTINGS.webOrigin}`);
    expect(res.text).toContain(`data-web-origin="${SETTINGS.webOrigin}"`);
    const loaded = await request(w.content).get(scriptOf(res.text));
    expect(loaded.headers['content-type']).toContain('text/javascript');
    expect(loaded.headers['cache-control']).toContain('immutable');
  });

  it('asks for one script and nothing else, so a slow connection waits for it once', async () => {
    const { text } = await get('');
    expect(text.match(/\b(?:src|href)=/g)).toEqual(['src=']);
    const script = (await request(w.content).get(scriptOf(text))).text;
    expect(script).not.toMatch(/\bimport\s*["'({*\w]|\bfrom\s*["']/);
  });

  it('serves no other file of the server, and no other version of the script', async () => {
    const script = scriptOf((await get('')).text);
    for (const path of [
      script.replace('player.js', 'boot.js'),
      script.replace('player.js', '../index.js'),
      script.replace(/_lms\/\w+/, '_lms/old'),
    ]) {
      expect((await request(w.content).get(path)).status).toBe(404);
    }
  });
});

describe('the content origin', () => {
  it('has none of the API’s routes', async () => {
    for (const path of ['/me', '/courses', '/people', '/ready', '/scim/v2/Users']) {
      expect((await request(w.content).get(path)).status).toBe(404);
    }
  });

  it('allows no other origin to read its answers', async () => {
    const res = await request(w.content)
      .post(`${played.path}session`)
      .set('origin', 'https://evil.example.test');
    expect(res.headers).not.toHaveProperty('access-control-allow-origin');
  });

  it('never logs a launch’s address, not even for a path it cannot read', async () => {
    await request(w.content).post(`${played.path}session`);
    await get('f/%E0%A4%A');
    await get('nothing-here');
    const token = played.path.split('/')[2];
    expect(w.contentLog.length).toBeGreaterThan(0);
    expect(JSON.stringify(w.contentLog)).not.toContain(token);
  });
});
