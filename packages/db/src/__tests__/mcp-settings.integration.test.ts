import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { getMcpSettings, updateMcpSettings } from '../mcp-settings.js';
import { roleAssignments } from '../schema.js';
import { pageOf } from './audit-log.js';
import { policy, seedActor, auditAbout } from './people.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from './test-db.js';

let t: OpenTestDb;
beforeAll(async () => {
  t = await openTestDb();
});
afterAll(() => t.close());
const access = policy('roles');
const defaults = { enabled: true, chatgpt: true, claude: true, version: 0 };

it('preserves existing access until configured and scopes preferences and audit to one organisation', async () => {
  const { db } = t;
  const org = await seedOrganisation(db);
  const admin = await seedActor(db, org, 'it_admin');
  expect(await getMcpSettings(db, org)).toEqual(defaults);
  const input = { ...defaults, chatgpt: false };
  const settings = { ...input, version: 1 };
  expect(await updateMcpSettings(db, admin, access, input)).toEqual({
    status: 'updated',
    settings,
  });
  expect(await getMcpSettings(db, org)).toEqual(settings);
  expect(await getMcpSettings(db, await seedOrganisation(db))).toEqual(defaults);
  const page = await pageOf(db, org);
  expect(page.events).toMatchObject([
    {
      action: 'mcp.settings_updated',
      subject: { type: 'organisation', id: org, status: 'active' },
      details: { changed: ['chatgpt'] },
    },
  ]);
  const peer = await seedOrganisation(db);
  const other = await seedActor(db, peer, 'it_admin');
  await updateMcpSettings(db, other, access, input);
  expect(await updateMcpSettings(db, admin, access, { ...settings, enabled: false })).toEqual({
    status: 'updated',
    settings: { ...settings, enabled: false, version: 2 },
  });
  expect(await getMcpSettings(db, org)).toEqual({ ...settings, enabled: false, version: 2 });
  expect(await getMcpSettings(db, peer)).toEqual(settings);
});

it('rejects unknown and stale versions without mutating the settings or audit log', async () => {
  const { db } = t;
  const org = await seedOrganisation(db);
  const admin = await seedActor(db, org, 'it_admin');
  const write = (version: number) =>
    updateMcpSettings(db, admin, access, { ...defaults, claude: false, version });
  expect(await updateMcpSettings(db, admin, access, defaults)).toEqual({
    status: 'updated',
    settings: defaults,
  });
  expect(await auditAbout(db, org)).toHaveLength(0);
  expect(await write(1)).toEqual({ status: 'conflict' });
  expect((await write(0)).status).toBe('updated');
  expect(await write(0)).toEqual({ status: 'conflict' });
  const saved = { ...defaults, claude: false, version: 1 };
  expect(await write(1)).toEqual({ status: 'updated', settings: saved });
  expect(await auditAbout(db, org)).toHaveLength(1);
  expect((await updateMcpSettings(db, admin, access, { ...saved, enabled: false })).status).toBe(
    'updated',
  );
  expect(await write(1)).toEqual({ status: 'conflict' });
  expect(await getMcpSettings(db, org)).toEqual({ ...saved, enabled: false, version: 2 });
  expect(await auditAbout(db, org)).toHaveLength(2);
});

it('rechecks permissions inside the transaction after the administrator loses access', async () => {
  const { db } = t;
  const org = await seedOrganisation(db);
  const admin = await seedActor(db, org, 'it_admin');
  await db.delete(roleAssignments).where(eq(roleAssignments.userId, admin.id));
  expect(await updateMcpSettings(db, admin, access, { ...defaults, enabled: false })).toEqual({
    status: 'not_allowed',
  });
  expect(await getMcpSettings(db, org)).toEqual(defaults);
  expect(await auditAbout(db, org)).toHaveLength(0);
});
