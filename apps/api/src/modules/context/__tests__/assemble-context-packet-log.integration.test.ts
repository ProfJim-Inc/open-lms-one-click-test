import { recordConsent, schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEAL, DOC, RESULT_URL } from '../../../__tests__/logged-app.js';
import { type Log, type LogEntry } from '../../../http/request-context.js';
import { seedAccountExecutive, type SeededLearner } from '../../profile/__tests__/seed-learner.js';
import { assembleContextPacket, type AssembleInput } from '../assemble-context-packet.js';

const ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c02';
const NOTHING_ALLOWED_ITEM = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c04';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

let t: OpenTestDb;
let org: string;
let ae: SeededLearner;

function launch(entries: LogEntry[], overrides: Partial<AssembleInput> = {}): AssembleInput {
  const log: Log = (entry) => {
    entries.push(entry);
  };
  return {
    organisationId: org,
    userId: ae.userId,
    item: { id: ITEM, kind: 'coach' },
    attemptId: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c03',
    resultUrl: RESULT_URL,
    records: { deals: [DEAL], docs: [DOC] },
    now: new Date('2026-12-21T10:00:00Z'),
    installMode: 'connected',
    log,
    ...overrides,
  };
}

async function entriesOf(overrides: Partial<AssembleInput> = {}): Promise<LogEntry[]> {
  const entries: LogEntry[] = [];
  await assembleContextPacket(t.db, launch(entries, overrides));
  return entries;
}

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  ae = await seedAccountExecutive(t.db, org);
  await t.db
    .insert(schema.contextPolicies)
    .values({ organisationId: org, itemId: ITEM, allowedFields: ['role', 'skills', 'deals'] });
  await recordConsent(t.db, {
    organisationId: org,
    userId: ae.userId,
    source: 'crm',
    granted: true,
    noticeVersion: 'v1',
  });
});

afterAll(async () => {
  await t.close();
});

describe('what the assembler logs', () => {
  it('logs one line for a built packet: the item, how many weak skills, and which blocks', async () => {
    expect(await entriesOf()).toEqual([
      {
        level: 'info',
        msg: 'context packet built',
        itemId: ITEM,
        itemKind: 'coach',
        weakSkillCount: 1,
        blocks: ['deals'],
      },
    ]);
  });

  it('logs no blocks and no weak skills for an item allowed nothing', async () => {
    const entries = await entriesOf({ item: { id: NOTHING_ALLOWED_ITEM, kind: 'roleplay' } });

    expect(entries).toEqual([
      expect.objectContaining({ itemKind: 'roleplay', weakSkillCount: 0, blocks: [] }),
    ]);
  });

  it('logs why a packet was refused on an internal-only install', async () => {
    expect(await entriesOf({ installMode: 'internal-only' })).toEqual([
      { level: 'info', msg: 'context packet refused', itemId: ITEM, reason: 'internal-only' },
    ]);
  });

  it('logs why a packet was refused for a learner it cannot find', async () => {
    expect(await entriesOf({ userId: UNKNOWN_ID })).toEqual([
      { level: 'info', msg: 'context packet refused', itemId: ITEM, reason: 'not-found' },
    ]);
  });

  it('builds the same packet when given no log', async () => {
    const entries: LogEntry[] = [];
    const { log: _log, ...unlogged } = launch(entries);

    const [logged, silent] = await Promise.all([
      assembleContextPacket(t.db, launch(entries)),
      assembleContextPacket(t.db, unlogged),
    ]);

    expect(silent).toEqual(logged);
  });
});
