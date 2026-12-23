import { generateKeyPairSync } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@open-lms/db';
import { seedCourse } from '@open-lms/db/testing';
import { createApp } from '../../app.js';
import { LMS, ltiOptions, testTool, TOOL, type TestTool } from '../../__tests__/lti-tool.js';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';
import { ltiSettings } from '../../lti/settings.js';

let world: World;
let tool: TestTool;
let admin: Actor;

beforeAll(async () => {
  tool = await testTool(() => world.server);
  world = await openWorld({ lti: ltiOptions({ fetch: tool.fetch }) });
  admin = await world.actor(['it_admin']);
});

afterAll(async () => {
  await world.close();
});

const auditOf = (targetId: string) =>
  world.db
    .select()
    .from(schema.auditEvents)
    .then((rows) => rows.filter((r) => r.targetId === targetId));

describe('registering an LTI tool', () => {
  it('answers with what to enter at the tool, and records it', async () => {
    const res = await admin.call('post', '/admin/lti/tools', tool.registration());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      key: { kind: 'jwks_url', url: `${TOOL}/jwks` },
      allowedFields: [],
      platform: {
        issuer: LMS,
        authenticationUrl: `${LMS}/lti/auth`,
        tokenUrl: `${LMS}/lti/token`,
        jwksUrl: `${LMS}/lti/jwks`,
      },
    });
    const { id } = res.body as { id: string };
    expect((await auditOf(id)).map((row) => row.action)).toEqual(['lti_tool.registered']);
  });

  it('takes a pasted PEM public key and refuses a private one', async () => {
    const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = pair.publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const pasted = await admin.call(
      'post',
      '/admin/lti/tools',
      tool.registration({ key: { kind: 'public_key', key: pem } }),
    );
    expect(pasted.status).toBe(201);
    expect(pasted.body).toMatchObject({ key: { kind: 'public_key', key: { kty: 'RSA' } } });
    const secret = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const refused = await admin.call(
      'post',
      '/admin/lti/tools',
      tool.registration({ key: { kind: 'public_key', key: secret } }),
    );
    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.body)).toContain('private key');
  });

  it('refuses a plain http address', async () => {
    const res = await admin.call(
      'post',
      '/admin/lti/tools',
      tool.registration({ redirectUris: ['http://tool.example.test/launch'] }),
    );
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { details: [{ path: 'redirectUris' }] } });
    const key = { kind: 'jwks_url', url: 'http://tool.example.test/jwks' };
    const plainKey = await admin.call('post', '/admin/lti/tools', tool.registration({ key }));
    expect(plainKey.status).toBe(400);
    expect(plainKey.body).toMatchObject({ error: { details: [{ path: 'key.url' }] } });
  });

  it('is only for those who manage the platform', async () => {
    const orgAdmin = await world.actor(['admin']);
    expect((await orgAdmin.call('post', '/admin/lti/tools', tool.registration())).status).toBe(403);
    expect((await orgAdmin.call('get', '/admin/lti/tools')).status).toBe(403);
  });
});

describe('a registered tool', () => {
  it('is offered to course authors by name only', async () => {
    await admin.call('post', '/admin/lti/tools', tool.registration({ name: 'Roleplay studio' }));
    const author = await world.actor(['author']);
    const res = await author.call('get', '/lti-tools');
    expect(res.status).toBe(200);
    const items = (res.body as { items: object[] }).items;
    expect(items).toContainEqual({ id: expect.any(String), name: 'Roleplay studio' });
    expect(Object.keys(items[0])).toEqual(['id', 'name']);
  });

  it('cannot be removed while a course launches it, and can after', async () => {
    const { id } = (await admin.call('post', '/admin/lti/tools', tool.registration())).body as {
      id: string;
    };
    const courseId = await seedCourse(world.db, world.org, {
      kind: 'lti',
      ltiToolId: id,
      contentUrl: `${TOOL}/launch`,
      completionRule: 'tool_reports',
    });
    expect((await admin.call('delete', `/admin/lti/tools/${id}`)).status).toBe(409);
    const author = await world.actor(['author']);
    const relinked = await author.call('patch', `/courses/${courseId}`, {
      content: { kind: 'link', url: 'https://example.test/page' },
    });
    expect(relinked.status).toBe(200);
    expect((await admin.call('delete', `/admin/lti/tools/${id}`)).status).toBe(204);
    expect((await admin.call('get', `/admin/lti/tools/${id}`)).status).toBe(404);
    expect((await auditOf(id)).map((row) => row.action)).toContain('lti_tool.removed');
  });

  it('can be chosen for a course, which then starts at the tool’s target link', async () => {
    const { id } = (await admin.call('post', '/admin/lti/tools', tool.registration())).body as {
      id: string;
    };
    const author = await world.actor(['author']);
    const res = await author.call('post', '/courses', {
      title: 'Coached practice',
      content: { kind: 'lti', toolId: id },
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ content: { kind: 'lti', toolId: id, url: `${TOOL}/launch` } });
    const plain = await author.call('post', '/courses', {
      title: 'Plain',
      content: { kind: 'lti', toolId: id, url: 'http://tool.example.test/launch' },
    });
    expect(plain.status).toBe(400);
    expect(plain.body).toMatchObject({ error: { details: [{ path: 'content.url' }] } });
    const unknown = await author.call('post', '/courses', {
      title: 'Nowhere',
      content: { kind: 'lti', toolId: crypto.randomUUID() },
    });
    expect(unknown.status).toBe(400);
  });
});

describe('testing a tool', () => {
  const saved = async (by: Actor) =>
    ((await by.call('post', '/admin/lti/tools', tool.registration())).body as { id: string }).id;

  it('calls the addresses that were saved', async () => {
    const res = await admin.call('post', `/admin/lti/tools/${await saved(admin)}/test`);
    expect(res.status).toBe(200);
    // The test tool serves its keys, and nothing at its login address.
    expect(res.body).toEqual({ login: 'not_found', key: 'usable' });
  });

  it('is only for those who manage the platform, and only for a tool that is there', async () => {
    const orgAdmin = await world.actor(['admin']);
    const path = `/admin/lti/tools/${await saved(admin)}/test`;
    expect((await orgAdmin.call('post', path)).status).toBe(403);
    const gone = `/admin/lti/tools/${crypto.randomUUID()}/test`;
    expect((await admin.call('post', gone)).status).toBe(404);
  });

  it('stops after ten in a minute', async () => {
    const own = await openWorld({ lti: ltiOptions({ fetch: tool.fetch }) });
    try {
      const actor = await own.actor(['it_admin']);
      const path = `/admin/lti/tools/${await saved(actor)}/test`;
      for (let turn = 0; turn < 10; turn += 1) {
        expect((await actor.call('post', path)).status).toBe(200);
      }
      expect((await actor.call('post', path)).status).toBe(429);
    } finally {
      await own.close();
    }
  });
});

describe('what the install lets a tool know', () => {
  it.each([
    ['internal-only', false],
    ['connected', true],
  ] as const)('is said with the list: %s', async (installMode, sharesPersonData) => {
    const own = await openWorld({ lti: ltiOptions({ installMode }) });
    try {
      const res = await (await own.actor(['it_admin'])).call('get', '/admin/lti/tools');
      expect(res.body).toEqual({ items: [], sharesPersonData });
    } finally {
      await own.close();
    }
  });
});

describe('a tool saved while http was allowed', () => {
  it('is not taken for a course that would open at its http address', async () => {
    const { id } = (await admin.call('post', '/admin/lti/tools', tool.registration())).body as {
      id: string;
    };
    await world.db
      .update(schema.ltiTools)
      .set({ targetLinkUri: 'http://tool.example.test/launch' })
      .where(eq(schema.ltiTools.id, id));
    const author = await world.actor(['author']);
    const choose = (content: object) =>
      author.call('post', '/courses', {
        title: 'Coached',
        content: { kind: 'lti', toolId: id, ...content },
      });
    const inherited = await choose({});
    expect(inherited.status).toBe(400);
    expect(inherited.body).toMatchObject({ error: { details: [{ path: 'content.toolId' }] } });
    expect((await choose({ url: 'HTTP://tool.example.test/launch' })).status).toBe(400);
    expect((await choose({ url: `${TOOL}/launch` })).status).toBe(201);
  });
});

describe('platform keys', () => {
  it('rotate with the next key published at once and the current one kept', async () => {
    const before = (await admin.call('get', '/admin/lti/keys')).body as {
      items: { kid: string }[];
    };
    const rotated = await admin.call('post', '/admin/lti/keys/rotate');
    expect(rotated.status).toBe(201);
    const { kid, signsFrom } = rotated.body as { kid: string; signsFrom: string };
    expect(new Date(signsFrom).getTime()).toBeGreaterThan(Date.now() + 9 * 60_000);
    const after = (await admin.call('get', '/admin/lti/keys')).body as { items: { kid: string }[] };
    expect(after.items.map((key) => key.kid)).toEqual([
      ...(before.items.length > 0 ? before.items : after.items.slice(0, 1)).map((k) => k.kid),
      kid,
    ]);
    const published = (await tool.raw().get('/lti/jwks')).body as { keys: { kid: string }[] };
    expect(published.keys.map((key) => key.kid)).toContain(kid);
    expect((await auditOf(kid)).map((row) => row.action)).toEqual(['lti_key.rotated']);
  });
});

describe('an install without LTI settings', () => {
  const WITHOUT_LTI = {
    lti: { settings: ltiSettings({}), installMode: 'internal-only' as const },
  };

  it.each([
    ['get', '/admin/lti/tools'],
    ['get', `/admin/lti/tools/${crypto.randomUUID()}`],
    ['delete', `/admin/lti/tools/${crypto.randomUUID()}`],
    ['get', '/admin/lti/keys'],
  ] as const)('answers 503 to an admin at %s %s, with no tool registered', async (verb, path) => {
    const off = await openWorld(WITHOUT_LTI);
    try {
      const res = await (await off.actor(['it_admin'])).call(verb, path);
      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({ error: { code: 'lti_unavailable' } });
    } finally {
      await off.close();
    }
  });

  it('answers 503 at every LTI address and says why in the code only', async () => {
    const off = createApp({ lti: { settings: ltiSettings({}), installMode: 'internal-only' } });
    for (const path of ['/lti/jwks', '/lti/token', '/lti/auth']) {
      const res = await request(off).get(path);
      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({ error: { code: 'lti_unavailable' } });
    }
  });

  it('refuses to launch a tool course without counting it as started', async () => {
    const off = await openWorld(WITHOUT_LTI);
    try {
      const [{ id: ltiToolId }] = await off.db
        .insert(schema.ltiTools)
        .values({
          organisationId: off.org,
          name: 'Practice tool',
          loginUrl: `${TOOL}/login`,
          redirectUris: [`${TOOL}/launch`],
          jwksUrl: `${TOOL}/jwks`,
          targetLinkUri: `${TOOL}/launch`,
        })
        .returning();
      const courseId = await seedCourse(off.db, off.org, {
        kind: 'lti',
        ltiToolId,
        contentUrl: `${TOOL}/launch`,
        completionRule: 'tool_reports',
      });
      const learner = await off.actor();
      await off.db
        .insert(schema.enrolments)
        .values({ organisationId: off.org, userId: learner.id, courseId });

      const res = await learner.call('post', `/me/courses/${courseId}/launch`);

      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({ error: { code: 'lti_unavailable' } });
      expect(await off.db.select().from(schema.attempts)).toEqual([]);
    } finally {
      await off.close();
    }
  });
});
