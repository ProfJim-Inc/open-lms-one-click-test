import { ErrorBody } from '@open-lms/contracts';
import { createLocalJWKSet, jwtVerify, SignJWT } from 'jose';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { testLaunchKey, type TestLaunchKey } from '../../__tests__/launch-key.js';
import { createApp } from '../../app.js';
import { type RouteInfo } from '../../http/route.js';
import { type LaunchKey } from '../../modules/context/launch-keys.js';

const PATH = '/.well-known/jwks.json';

let launch: TestLaunchKey;

beforeAll(async () => {
  launch = await testLaunchKey();
});

const appWith = (launchKey?: LaunchKey) => createApp({ launchKey });

describe('GET /.well-known/jwks.json with a launch key set', () => {
  it('serves the public key set to anyone, without sign-in', async () => {
    const res = await request(appWith(launch.key)).get(PATH);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.body).toEqual(launch.key.publicKeys);
    expect(res.body.keys[0]).toMatchObject({ kty: 'EC', crv: 'P-256', alg: 'ES256', use: 'sig' });
  });

  it('lets verifiers cache it for an hour', async () => {
    const res = await request(appWith(launch.key)).get(PATH);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
  });

  it('never serves a private field, even if one slips into the set', async () => {
    const [published] = launch.key.publicKeys.keys;
    const leaky = { ...launch.key, publicKeys: { keys: [{ ...published, d: launch.privateD }] } };

    const res = await request(appWith(leaky as LaunchKey)).get(PATH);

    expect(res.status).toBe(200);
    expect(res.text).not.toContain(launch.privateD);
    expect(res.body.keys[0]).not.toHaveProperty('d');
  });

  it('is declared through the route helper as public', () => {
    const routes = appWith(launch.key).locals.routes as RouteInfo[];
    expect(routes.filter((r) => r.path === PATH)).toEqual([
      { method: 'get', path: PATH, access: 'public' },
    ]);
  });
});

describe('GET /.well-known/jwks.json while the key is rotated', () => {
  const PREVIOUS = 'CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS';
  let retired: LaunchKey;
  let fromRetired: string;

  const signedBy = (key: LaunchKey) =>
    new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: key.keyId }).sign(key.privateKey);

  const served = async (key: LaunchKey) =>
    createLocalJWKSet((await request(appWith(key)).get(PATH)).body);

  // What an operator does: copy the served `keys` before the swap, and set them as previous.
  const rotated = async () => {
    const before = await request(appWith(retired)).get(PATH);
    return (await testLaunchKey({ [PREVIOUS]: JSON.stringify(before.body.keys) })).key;
  };

  beforeAll(async () => {
    retired = (await testLaunchKey()).key;
    fromRetired = await signedBy(retired);
  });

  it('serves the previous public key after the one that signs', async () => {
    const current = await rotated();

    const res = await request(appWith(current)).get(PATH);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect(res.body.keys.map((k: { kid: string }) => k.kid)).toEqual([
      current.keyId,
      retired.keyId,
    ]);
    expect(res.body.keys[1]).toEqual(retired.publicKeys.keys[0]);
    expect(new Set(res.body.keys.flatMap(Object.keys))).toEqual(
      new Set(['kty', 'crv', 'x', 'y', 'kid', 'alg', 'use']),
    );
  });

  it('lets a packet signed just before the swap, and one signed after it, both verify', async () => {
    const current = await rotated();
    const keys = await served(current);

    await expect(jwtVerify(fromRetired, keys)).resolves.toBeDefined();
    await expect(jwtVerify(await signedBy(current), keys)).resolves.toBeDefined();
  });

  it('gives the new key a new id under the same configured id, so verifiers refetch', async () => {
    expect((await rotated()).keyId).not.toBe(retired.keyId);
  });

  it('no longer verifies the old key once it is retired from the setting', async () => {
    const keys = await served((await testLaunchKey()).key);
    await expect(jwtVerify(fromRetired, keys)).rejects.toThrow();
  });
});

describe('GET /.well-known/jwks.json with no launch key', () => {
  it('is not served', async () => {
    const res = await request(appWith()).get(PATH);

    expect(res.status).toBe(404);
    expect(ErrorBody.parse(res.body).error.code).toBe('not_found');
  });

  it('is not declared', () => {
    const routes = appWith().locals.routes as RouteInfo[];
    expect(routes.map((r) => r.path)).not.toContain(PATH);
  });
});
