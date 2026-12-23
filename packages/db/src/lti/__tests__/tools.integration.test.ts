import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unnamed } from '../../__tests__/course-seeds.js';
import {
  digest,
  ltiPolicy,
  secret,
  seedLtiLearner,
  seedLtiTool,
  TOOL_VALUES,
  toolRow,
} from '../../__tests__/lti-seeds.js';
import { auditAbout, seedActor } from '../../__tests__/people.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import { courses, ltiAccessTokens } from '../../schema.js';
import { createCourse, updateCourse } from '../../courses/authoring.js';
import { grantLtiAccessToken } from '../access-tokens.js';
import {
  changeLtiTool,
  createLtiTool,
  findLtiTool,
  findLtiToolByClientId,
  listLtiTools,
  removeLtiTool,
} from '../tools.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

const itAdmin = () => seedActor(t.db, org, 'it_admin');

async function registered() {
  const actor = await itAdmin();
  const tool = await createLtiTool(t.db, actor, ltiPolicy, TOOL_VALUES);
  if (!tool) {
    throw new Error('the tool was not registered');
  }
  return { actor, tool };
}

const tokenFor = (toolId: string) =>
  grantLtiAccessToken(t.db, {
    toolId,
    organisationId: org,
    key: { jwksUrl: 'https://tool.example.test/jwks', publicJwk: null },
    jti: crypto.randomUUID(),
    assertionExpiresAt: new Date(Date.now() + 60_000),
    tokenHash: digest(secret()),
    scopes: ['score'],
  });

const tokensOf = (toolId: string) =>
  t.db.select().from(ltiAccessTokens).where(eq(ltiAccessTokens.toolId, toolId));

describe('registering an LTI tool', () => {
  it('gives it its own client and deployment ids and records who registered it', async () => {
    const { actor, tool } = await registered();
    expect(tool.clientId).toMatch(/^[0-9a-f-]{36}$/);
    expect(tool.deploymentId).toMatch(/^[0-9a-f-]{36}$/);
    expect(tool.clientId).not.toBe(tool.deploymentId);
    expect(await findLtiToolByClientId(t.db, tool.clientId)).toEqual(tool);
    expect(await auditAbout(t.db, tool.id)).toEqual([
      expect.objectContaining({ action: 'lti_tool.registered', actorId: actor.id, details: {} }),
    ]);
  });

  it('refuses someone who may not manage the platform, and writes nothing', async () => {
    const admin = await seedActor(t.db, org, 'admin');
    const before = await listLtiTools(t.db, org);
    expect(await createLtiTool(t.db, admin, ltiPolicy, TOOL_VALUES)).toBeUndefined();
    expect(await listLtiTools(t.db, org)).toEqual(before);
  });

  it('is not found from another organisation', async () => {
    const { tool } = await registered();
    const other = await seedOrganisation(t.db);
    expect(await findLtiTool(t.db, other, tool.id)).toBeUndefined();
    const outsider = await seedActor(t.db, other, 'it_admin');
    expect(await changeLtiTool(t.db, outsider, ltiPolicy, tool.id, { name: 'x' })).toEqual({
      status: 'not_found',
    });
    expect(await removeLtiTool(t.db, outsider, ltiPolicy, tool.id)).toBe('not_found');
  });
});

describe('changing an LTI tool', () => {
  it('records only the fields that changed', async () => {
    const { actor, tool } = await registered();
    const result = await changeLtiTool(t.db, actor, ltiPolicy, tool.id, {
      name: 'Renamed coach',
      redirectUris: TOOL_VALUES.redirectUris,
      allowedFields: ['name'],
    });
    expect(result).toMatchObject({ status: 'changed', tool: { name: 'Renamed coach' } });
    const audit = await auditAbout(t.db, tool.id);
    expect(audit.at(-1)).toMatchObject({
      action: 'lti_tool.changed',
      details: { changed: ['name', 'allowedFields'] },
    });
  });

  it('writes no audit event when nothing changed', async () => {
    const { actor, tool } = await registered();
    await changeLtiTool(t.db, actor, ltiPolicy, tool.id, { name: tool.name });
    expect(await auditAbout(t.db, tool.id)).toHaveLength(1);
  });

  it('drops the tool’s access tokens when its key changes, and only then', async () => {
    const { actor, tool } = await registered();
    await tokenFor(tool.id);
    await changeLtiTool(t.db, actor, ltiPolicy, tool.id, { name: 'Still trusted' });
    expect(await tokensOf(tool.id)).toHaveLength(1);
    await changeLtiTool(t.db, actor, ltiPolicy, tool.id, {
      jwksUrl: 'https://tool.example.test/other-jwks',
    });
    expect(await tokensOf(tool.id)).toHaveLength(0);
  });
});

describe('a pasted key sent again', () => {
  const pasted = { kty: 'RSA', n: 'n', e: 'AQAB' };
  const withKey = async (publicJwk: Record<string, string>) => {
    const actor = await itAdmin();
    const tool = await seedLtiTool(t.db, org, { jwksUrl: null, publicJwk: pasted });
    await t.db.insert(ltiAccessTokens).values({
      organisationId: org,
      toolId: tool.id,
      tokenHash: digest(secret()),
      scopes: ['score'],
      expiresAt: new Date(Date.now() + 60_000),
    });
    await changeLtiTool(t.db, actor, ltiPolicy, tool.id, { publicJwk });
    return tokensOf(tool.id);
  };

  it('is the same key in any order of its members, so its tokens stay', async () => {
    expect(await withKey({ n: 'n', e: 'AQAB', kty: 'RSA' })).toHaveLength(1);
  });

  it('is another key when one member differs, so its tokens go', async () => {
    expect(await withKey({ ...pasted, n: 'm' })).toHaveLength(0);
  });
});

describe('removing an LTI tool', () => {
  it('is refused while a course launches it', async () => {
    const actor = await itAdmin();
    const learner = await seedLtiLearner(t.db, org);
    expect(await removeLtiTool(t.db, actor, ltiPolicy, learner.toolId)).toBe('in_use');
    expect((await toolRow(t.db, learner.toolId)).removedAt).toBeNull();
  });

  it('hides the tool, drops its tokens and records the removal', async () => {
    const { actor, tool } = await registered();
    await tokenFor(tool.id);
    expect(await removeLtiTool(t.db, actor, ltiPolicy, tool.id)).toBe('removed');
    expect(await findLtiTool(t.db, org, tool.id)).toBeUndefined();
    expect(await findLtiToolByClientId(t.db, tool.clientId)).toBeUndefined();
    expect(await tokensOf(tool.id)).toHaveLength(0);
    expect((await auditAbout(t.db, tool.id)).at(-1)).toMatchObject({ action: 'lti_tool.removed' });
    expect(await removeLtiTool(t.db, actor, ltiPolicy, tool.id)).toBe('not_found');
  });

  it('cannot be chosen for a course once removed, or from another organisation', async () => {
    const { actor, tool } = await registered();
    await removeLtiTool(t.db, actor, ltiPolicy, tool.id);
    const content = {
      kind: 'lti' as const,
      contentUrl: '',
      completionRule: 'tool_reports' as const,
    };
    const values = { title: 'Coached', description: null };
    expect(
      await createCourse(t.db, unnamed(org), {
        ...values,
        content: { ...content, ltiToolId: tool.id },
      }),
    ).toBeUndefined();
    const other = await registered();
    const elsewhere = await seedOrganisation(t.db);
    expect(
      await createCourse(t.db, unnamed(elsewhere), {
        ...values,
        content: { ...content, ltiToolId: other.tool.id },
      }),
    ).toBeUndefined();
    const made = await createCourse(t.db, unnamed(org), {
      ...values,
      content: { ...content, ltiToolId: other.tool.id },
    });
    expect(made).toMatchObject({ ltiToolId: other.tool.id, contentUrl: TOOL_VALUES.targetLinkUri });
    const changed = await updateCourse(t.db, unnamed(org), made?.id as string, {
      content: { ...content, ltiToolId: tool.id },
    });
    expect(changed).toEqual({ status: 'no_such_tool' });
  });

  it('can be removed once no course uses it', async () => {
    const actor = await itAdmin();
    const learner = await seedLtiLearner(t.db, org);
    await t.db
      .update(courses)
      .set({ kind: 'link', ltiToolId: null, completionRule: 'on_confirm' })
      .where(eq(courses.id, learner.courseId));
    expect(await removeLtiTool(t.db, actor, ltiPolicy, learner.toolId)).toBe('removed');
  });
});
