import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  allAiKeys,
  chooseAiProvider,
  findAiKey,
  listAiProviders,
  removeAiProvider,
  resealAiKey,
  saveAiProvider,
  type AiProviderInput,
} from '../ai-provider.js';
import { type PeopleActor } from '../people/types.js';
import { aiProviderKeys, roleAssignments, users } from '../schema.js';
import { pageOf } from './audit-log.js';
import { policy, seedActor } from './people.js';
import { openTestDb, seedOrganisation, sqlStateOf, SQLSTATE, type OpenTestDb } from './test-db.js';

const access = policy('roles');
const AZURE = 'https://acme.openai.azure.com';
let t: OpenTestDb;
let org: string;
let admin: PeopleActor;

beforeAll(async () => {
  t = await openTestDb();
});
afterAll(() => t.close());
beforeEach(async () => {
  org = await seedOrganisation(t.db);
  admin = await seedActor(t.db, org, 'it_admin');
});

const key = (lastFour = '0001') => ({
  sealedKey: `sealed-${lastFour}`,
  sealedWith: 'k1',
  lastFour,
});
const save = (input: Partial<AiProviderInput> = {}, by = admin) =>
  saveAiProvider(t.db, by, access, { provider: 'openai', model: 'm1', endpoint: null, ...input });
const events = async (organisationId = org) =>
  (await pageOf(t.db, organisationId)).events.map(({ action, details }) => ({ action, details }));

describe('saving a provider', () => {
  it('puts the first one in use, and leaves it in use when others are added', async () => {
    expect(await save({ key: key() })).toBe('saved');
    expect(await save({ provider: 'anthropic', key: key('0002') })).toBe('saved');
    const { displayName, email } = (
      await t.db.select().from(users).where(eq(users.id, admin.id))
    )[0];
    const changedBy = { changedByName: displayName, changedByEmail: email };
    expect(await listAiProviders(t.db, org)).toMatchObject([
      { provider: 'anthropic', inUse: false, lastFour: '0002', ...changedBy },
      { provider: 'openai', inUse: true, lastFour: '0001', ...changedBy },
    ]);
    expect(await findAiKey(t.db, org)).toMatchObject({ provider: 'openai' });
  });

  it('never lists the sealed key', async () => {
    await save({ key: key() });
    expect(JSON.stringify(await listAiProviders(t.db, org))).not.toContain('sealed-');
  });

  it('keeps the key when only the model changes, and records what changed', async () => {
    await save({ key: key() });
    expect(await save({ model: 'm2' })).toBe('saved');
    expect(await save({ model: 'm2' })).toBe('saved');
    expect(await findAiKey(t.db, org)).toMatchObject({ model: 'm2', sealedKey: 'sealed-0001' });
    // The first save and choice are one change, with one time, so their order is not fixed.
    const recorded = await events();
    expect(recorded).toHaveLength(3);
    expect(recorded).toEqual(
      expect.arrayContaining([
        { action: 'ai_provider.saved', details: { provider: 'openai', changed: ['model'] } },
        { action: 'ai_provider.chosen', details: { provider: 'openai' } },
        { action: 'ai_provider.saved', details: { provider: 'openai', changed: ['key', 'model'] } },
      ]),
    );
  });

  it('needs a key the first time, and again for another address', async () => {
    const azure = { provider: 'azure_openai', endpoint: AZURE } as const;
    expect(await save()).toBe('key_needed');
    expect(await save({ ...azure, key: key() })).toBe('saved');
    const moved = { ...azure, endpoint: 'https://other.openai.azure.com' };
    expect(await save(moved)).toBe('key_needed');
    expect(await findAiKey(t.db, org, 'azure_openai')).toMatchObject({ endpoint: AZURE });
  });
});

describe('choosing and removing', () => {
  it('moves use to another provider, once', async () => {
    await save({ key: key() });
    await save({ provider: 'google', key: key() });
    const choose = () => chooseAiProvider(t.db, admin, access, 'google');
    expect(await choose()).toBe('done');
    expect(await choose()).toBe('done');
    expect(await findAiKey(t.db, org)).toMatchObject({ provider: 'google' });
    const chosen = (await events()).filter(({ action }) => action === 'ai_provider.chosen');
    expect(chosen).toHaveLength(2);
    expect(await chooseAiProvider(t.db, admin, access, 'anthropic')).toBe('not_found');
  });

  it('puts nothing in the place of the one removed', async () => {
    await save({ key: key() });
    await save({ provider: 'google', key: key() });
    expect(await removeAiProvider(t.db, admin, access, 'openai')).toBe('done');
    expect(await removeAiProvider(t.db, admin, access, 'openai')).toBe('not_found');
    expect(await findAiKey(t.db, org)).toBeUndefined();
    const [newest] = (await pageOf(t.db, org)).events;
    expect(newest).toMatchObject({
      action: 'ai_provider.removed',
      details: { provider: 'openai' },
      subject: { type: 'ai_provider', name: null, status: 'deleted' },
    });
  });
});

describe('who and whose', () => {
  it('never reaches another organisation', async () => {
    await save({ key: key() });
    const peer = await seedOrganisation(t.db);
    const other = await seedActor(t.db, peer, 'it_admin');
    expect(await listAiProviders(t.db, peer)).toEqual([]);
    expect(await findAiKey(t.db, peer, 'openai')).toBeUndefined();
    expect(await chooseAiProvider(t.db, other, access, 'openai')).toBe('not_found');
    expect(await removeAiProvider(t.db, other, access, 'openai')).toBe('not_found');
    await save({ provider: 'google', key: key() }, other);
    expect(await findAiKey(t.db, org)).toMatchObject({ provider: 'openai' });
    expect(await events(peer)).toHaveLength(2);
  });

  it('is refused once the admin lost the role', async () => {
    await save({ key: key() });
    await t.db.delete(roleAssignments).where(eq(roleAssignments.userId, admin.id));
    expect(await save({ model: 'm2' })).toBe('not_allowed');
    expect(await chooseAiProvider(t.db, admin, access, 'openai')).toBe('not_allowed');
    expect(await removeAiProvider(t.db, admin, access, 'openai')).toBe('not_allowed');
    expect(await findAiKey(t.db, org)).toMatchObject({ model: 'm1' });
  });
});

describe('the table', () => {
  const row = { model: 'm', sealedKey: 's', sealedWith: 'k', lastFour: '0001' };
  it('holds one provider in use for an organisation', async () => {
    const both = ['openai', 'google'] as const;
    const insert = t.db
      .insert(aiProviderKeys)
      .values(both.map((provider) => ({ ...row, organisationId: org, provider, inUse: true })));
    expect(await sqlStateOf(insert)).toBe(SQLSTATE.unique);
  });

  it.each([
    { provider: 'openai', endpoint: AZURE },
    { provider: 'azure_openai', endpoint: null },
    { provider: 'openai', lastFour: 'the-whole-key' },
  ] as const)('refuses %o', async (values) => {
    const insert = t.db
      .insert(aiProviderKeys)
      .values({ ...row, organisationId: org, inUse: false, ...values });
    expect(await sqlStateOf(insert)).toBe(SQLSTATE.check);
  });
});

it('seals a key again only while it is still the same one', async () => {
  await save({ key: key() });
  const before = (await allAiKeys(t.db)).find((row) => row.organisationId === org);
  if (!before) {
    throw new Error('no key was saved');
  }
  await save({ key: key('0002') });
  await resealAiKey(t.db, before, { sealedKey: 'again', sealedWith: 'k2' });
  expect(await findAiKey(t.db, org)).toMatchObject({ sealedKey: 'sealed-0002' });
});
