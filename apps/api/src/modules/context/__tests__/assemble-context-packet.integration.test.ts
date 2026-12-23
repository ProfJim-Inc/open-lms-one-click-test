import { type ContextField, type ContextSource } from '@open-lms/contracts';
import { recordConsent, schema } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedAccountExecutive, type SeededLearner } from '../../profile/__tests__/seed-learner.js';
import { assembleContextPacket, type AssembleInput } from '../assemble-context-packet.js';

const ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c02';
const UNSET_ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c04';
const DOCS_ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c05';
const GUID_ITEM = '0c3b5d7e-9f10-0a2b-0c3d-4e5f6a7b8c06';
const TEAM_ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c07';
const ATTEMPT_ID = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c03';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const ALL_FIELDS: ContextField[] = [
  'role',
  'team',
  'skills',
  'accounts',
  'deals',
  'docs',
  'tickets',
];

const DEAL = {
  id: 'deal-42',
  title: 'Riverside renewal, stuck on price',
  url: 'https://crm.example.test/deals/42',
};
const DOC = { id: 'doc-7', title: 'Riverside pricing proposal' };

let t: OpenTestDb;
let orgA: string;
let orgB: string;
let ae: SeededLearner;

async function setPolicy(organisationId: string, itemId: string, allowedFields: ContextField[]) {
  await t.db.insert(schema.contextPolicies).values({ organisationId, itemId, allowedFields });
}

async function answer(userId: string, source: ContextSource, granted: boolean) {
  await recordConsent(t.db, { organisationId: orgA, userId, source, granted, noticeVersion: 'v1' });
}

function launch(overrides: Partial<AssembleInput> = {}): AssembleInput {
  return {
    organisationId: orgA,
    userId: ae.userId,
    item: { id: ITEM, kind: 'coach' },
    attemptId: ATTEMPT_ID,
    resultUrl: 'https://lms.example.test/api/results',
    locale: 'en-GB',
    records: { deals: [DEAL], docs: [DOC] },
    now: new Date('2026-12-21T10:00:00Z'),
    installMode: 'connected',
    ...overrides,
  };
}

async function packetOf(overrides: Partial<AssembleInput> = {}) {
  const result = await assembleContextPacket(t.db, launch(overrides));
  if (!result.ok) {
    throw new Error(`expected a packet, got ${result.reason}`);
  }
  return result.packet;
}

const envelope = () => ({
  version: 1,
  item: { id: ITEM, kind: 'coach' },
  attemptId: ATTEMPT_ID,
  resultUrl: 'https://lms.example.test/api/results',
  locale: 'en-GB',
  issuedAt: '2026-12-21T10:00:00.000Z',
  expiresAt: '2026-12-21T10:15:00.000Z',
});

beforeAll(async () => {
  t = await openTestDb();
  orgA = await seedOrganisation(t.db);
  orgB = await seedOrganisation(t.db);
  ae = await seedAccountExecutive(t.db, orgA);
  await setPolicy(orgA, ITEM, ['role', 'skills', 'deals']);
  await setPolicy(orgA, DOCS_ITEM, ['docs', 'deals']);
  await setPolicy(orgA, GUID_ITEM, ['role']);
  await answer(ae.userId, 'crm', true);
  await answer(ae.userId, 'docs', true);
  await answer(ae.userId, 'docs', false);
});

afterAll(async () => {
  await t.close();
});

describe('an Account Executive opens a negotiation coach', () => {
  it('gets exactly her role, her weak skill and the deal', async () => {
    expect(await assembleContextPacket(t.db, launch())).toEqual({
      ok: true,
      packet: {
        ...envelope(),
        learner: { role: 'Account Executive' },
        weakSkills: [{ skillId: ae.skills.negotiation, name: 'Negotiation', level: 2, target: 4 }],
        context: { deals: [DEAL] },
      },
    });
  });

  it('names a team once when a sync and an admin both placed the learner in it', async () => {
    const userId = await seedPerson(t.db, orgA, { status: 'active' });
    const orgUnitId = await seedUnit(t.db, orgA, { name: 'West' });
    const place = { organisationId: orgA, orgUnitId, userId };
    await t.db.insert(schema.orgUnitMembers).values([place, { ...place, source: 'hr' }]);
    await setPolicy(orgA, TEAM_ITEM, ['team']);

    const packet = await packetOf({ userId, item: { id: TEAM_ITEM, kind: 'coach' } });

    expect(packet.learner).toEqual({ teams: ['West'] });
  });

  it('sends no team, no doc, no unassessed skill, no ids and no email', async () => {
    const json = JSON.stringify(await packetOf());
    for (const leak of ['EMEA Sales', 'doc-7', 'Objection handling', ae.userId, ae.jobRole.id]) {
      expect(json).not.toContain(leak);
    }
  });
});

describe('the item policy', () => {
  it('gives only the envelope to an item with no policy row', async () => {
    const packet = await packetOf({ item: { id: UNSET_ITEM, kind: 'coach' } });
    expect(packet).toEqual({
      ...envelope(),
      item: { id: UNSET_ITEM, kind: 'coach' },
      learner: {},
      weakSkills: [],
    });
  });

  it('builds a packet for an item whose id is a guid but not RFC 4122', async () => {
    const packet = await packetOf({ item: { id: GUID_ITEM, kind: 'coach' } });
    expect(packet.item).toEqual({ id: GUID_ITEM, kind: 'coach' });
    expect(packet.learner).toEqual({ role: 'Account Executive' });
  });
});

describe('consents', () => {
  it('leaves out records whose source the learner withdrew', async () => {
    const packet = await packetOf({ item: { id: DOCS_ITEM, kind: 'roleplay' } });
    expect(packet.context).toEqual({ deals: [DEAL] });
  });

  it('includes them again once the learner grants the source again', async () => {
    const learner = await seedPerson(t.db, orgA);
    await answer(learner, 'docs', false);
    await answer(learner, 'docs', true);
    const packet = await packetOf({ userId: learner, item: { id: DOCS_ITEM, kind: 'roleplay' } });
    expect(packet.context).toEqual({ docs: [DOC] });
  });
});

describe('another organisation', () => {
  it('never lends its policy for the same item id', async () => {
    await setPolicy(orgB, UNSET_ITEM, ALL_FIELDS);
    const packet = await packetOf({ item: { id: UNSET_ITEM, kind: 'coach' } });
    expect(packet).toMatchObject({ learner: {}, weakSkills: [] });
    expect(packet).not.toHaveProperty('context');
  });

  // The composite key to users stops such a row in normal use, so foreign keys are switched off
  // to plant one: the assembler must still ignore a consent stamped with another organisation.
  it('ignores a consent row stamped with another organisation', async () => {
    const learner = await seedPerson(t.db, orgA);
    await t.db.execute(sql`set session_replication_role = replica`);
    await t.db
      .insert(schema.consents)
      .values({ organisationId: orgB, userId: learner, source: 'crm', granted: true });
    await t.db.execute(sql`set session_replication_role = origin`);
    expect((await packetOf({ userId: learner })).context).toBeUndefined();
  });
});

describe('the install mode', () => {
  it.each([
    { case: 'missing', installMode: undefined },
    { case: 'unknown', installMode: 'everywhere' },
    { case: 'internal-only', installMode: 'internal-only' },
  ])('sends nothing when it is $case', async ({ installMode }) => {
    expect(await assembleContextPacket(t.db, launch({ installMode }))).toEqual({
      ok: false,
      reason: 'internal-only',
    });
  });
});

describe('who can be found', () => {
  it.each([
    { case: 'an unknown learner', organisation: () => orgA, user: () => UNKNOWN_ID },
    { case: 'a learner of another organisation', organisation: () => orgB, user: () => ae.userId },
  ])('answers not-found for $case', async ({ organisation, user }) => {
    const result = await assembleContextPacket(
      t.db,
      launch({ organisationId: organisation(), userId: user() }),
    );
    expect(result).toEqual({ ok: false, reason: 'not-found' });
  });

  it('answers not-found for a deactivated learner', async () => {
    const userId = await seedPerson(t.db, orgA, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    expect(await assembleContextPacket(t.db, launch({ userId }))).toEqual({
      ok: false,
      reason: 'not-found',
    });
  });
});
