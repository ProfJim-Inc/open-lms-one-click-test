import {
  LearnerProfile,
  MAX_PACKET_LIFETIME_MS,
  type ContextField,
  type ContextRecord,
  type ContextSource,
} from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { buildContextPacket, type ContextPacketInput } from '../build-context-packet.js';

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const USER_ID = id(1);
const ITEM_ID = id(2);
const ATTEMPT_ID = id(3);
const JOB_ROLE_ID = id(4);
const TEAMS = [
  { id: id(10), name: 'West' },
  { id: id(11), name: 'Enterprise' },
];
const SKILL = { negotiation: id(20), discovery: id(21), forecasting: id(22), closing: id(23) };
const NOW = new Date('2026-12-21T10:00:00.000Z');

const ALL_FIELDS: ContextField[] = [
  'role',
  'team',
  'skills',
  'accounts',
  'deals',
  'docs',
  'tickets',
];
const ALL_SOURCES: ContextSource[] = ['hr', 'crm', 'docs', 'tickets'];

// Discovery is listed first in skills but is the smaller gap, so order must come from weaknesses.
const PROFILE = LearnerProfile.parse({
  userId: USER_ID,
  jobRole: { id: JOB_ROLE_ID, name: 'Account Executive' },
  teams: TEAMS,
  skills: [
    { skillId: SKILL.discovery, name: 'Discovery', level: 3, target: 4, gap: 1 },
    { skillId: SKILL.negotiation, name: 'Negotiation', level: 2, target: 4, gap: 2 },
    { skillId: SKILL.forecasting, name: 'Forecasting', target: 3 },
    { skillId: SKILL.closing, name: 'Closing', level: 4, target: 4, gap: 0 },
  ],
  weaknesses: [SKILL.negotiation, SKILL.discovery],
  updatedAt: '2026-12-20T09:00:00Z',
});

const record = (key: string): ContextRecord[] => [{ id: `${key}-1`, title: `${key} one` }];
const RECORDS = {
  accounts: record('account'),
  deals: record('deal'),
  docs: record('doc'),
  tickets: record('ticket'),
};

function input(overrides: Partial<ContextPacketInput> = {}): ContextPacketInput {
  return {
    profile: PROFILE,
    item: { id: ITEM_ID, kind: 'coach' },
    policy: ALL_FIELDS,
    consents: new Set(ALL_SOURCES),
    records: RECORDS,
    attemptId: ATTEMPT_ID,
    resultUrl: 'https://lms.example.test/api/results',
    now: NOW,
    installMode: 'connected',
    ...overrides,
  };
}

function packetOf(overrides: Partial<ContextPacketInput> = {}) {
  const result = buildContextPacket(input(overrides));
  if (!result.ok) {
    throw new Error(`expected a packet, got ${result.reason}`);
  }
  return result.packet;
}

const without = (source: ContextSource) => new Set(ALL_SOURCES.filter((s) => s !== source));

describe('an internal-only install', () => {
  it('sends nothing, whatever the policy and consents allow', () => {
    expect(buildContextPacket(input({ installMode: 'internal-only' }))).toEqual({
      ok: false,
      reason: 'internal-only',
    });
  });
});

describe('learner fields, which come from the LMS and need policy only', () => {
  it.each([
    { field: 'role', learner: { role: 'Account Executive' } },
    { field: 'team', learner: { teams: ['West', 'Enterprise'] } },
  ] as const)('includes $field when the policy allows it, with no consent', (c) => {
    expect(packetOf({ policy: [c.field], consents: new Set() }).learner).toEqual(c.learner);
  });

  it.each([
    { field: 'role', key: 'role' },
    { field: 'team', key: 'teams' },
  ] as const)('leaves $field out when the policy does not allow it', ({ field, key }) => {
    const others = ALL_FIELDS.filter((f) => f !== field);
    expect(packetOf({ policy: others }).learner).not.toHaveProperty(key);
  });

  it('leaves role out for a learner with no job role yet', () => {
    const profile = { ...PROFILE, jobRole: undefined };
    expect(packetOf({ profile, policy: ['role'] }).learner).toEqual({});
  });

  it('leaves teams out for a learner in no team', () => {
    const profile = { ...PROFILE, teams: [] };
    expect(packetOf({ profile, policy: ['team'] }).learner).toEqual({});
  });
});

describe('weak skills', () => {
  it('lists skills with a gap, worst first, and leaves out unassessed and met skills', () => {
    expect(packetOf({ policy: ['skills'] }).weakSkills).toEqual([
      { skillId: SKILL.negotiation, name: 'Negotiation', level: 2, target: 4 },
      { skillId: SKILL.discovery, name: 'Discovery', level: 3, target: 4 },
    ]);
  });

  it('is empty when the policy does not allow skills', () => {
    expect(packetOf({ policy: ['role', 'team'] }).weakSkills).toEqual([]);
  });
});

describe('records from connectors, which need policy and consent', () => {
  const RULES = [
    { field: 'accounts', consent: 'crm' },
    { field: 'deals', consent: 'crm' },
    { field: 'docs', consent: 'docs' },
    { field: 'tickets', consent: 'tickets' },
  ] as const;

  it.each(RULES)('includes $field with the policy and $consent consent', ({ field, consent }) => {
    const packet = packetOf({ policy: [field], consents: new Set([consent]) });
    expect(packet.context).toEqual({ [field]: RECORDS[field] });
  });

  it.each(RULES)('leaves $field out without $consent consent', ({ field, consent }) => {
    expect(packetOf({ policy: [field], consents: without(consent) }).context).toBeUndefined();
  });

  it.each(RULES)('leaves $field out when the policy does not allow it', ({ field }) => {
    const others = ALL_FIELDS.filter((f) => f !== field);
    expect(packetOf({ policy: others }).context).not.toHaveProperty(field);
  });

  it.each(RULES)('leaves $field out when no records were fetched', ({ field }) => {
    const records = { ...RECORDS, [field]: undefined };
    expect(packetOf({ policy: [field], records }).context).toBeUndefined();
  });

  it.each(RULES)('leaves $field out when the connector found none', ({ field }) => {
    const records = { ...RECORDS, [field]: [] };
    expect(packetOf({ policy: [field], records }).context).toBeUndefined();
  });

  it('leaves the context out when no records were fetched at all', () => {
    expect(packetOf({ records: undefined }).context).toBeUndefined();
  });

  it('includes every block when everything is allowed, granted and fetched', () => {
    expect(packetOf().context).toEqual(RECORDS);
  });
});

describe('the launch envelope', () => {
  it('is issued now and expires after the maximum lifetime', () => {
    const packet = packetOf();
    expect(packet.issuedAt).toBe('2026-12-21T10:00:00.000Z');
    expect(packet.expiresAt).toBe('2026-12-21T10:15:00.000Z');
    expect(Date.parse(packet.expiresAt) - Date.parse(packet.issuedAt)).toBe(MAX_PACKET_LIFETIME_MS);
  });

  it('carries the item, attempt, result address and locale', () => {
    const packet = packetOf({ locale: 'en-GB', item: { id: ITEM_ID, kind: 'roleplay' } });
    expect(packet).toMatchObject({
      version: 1,
      item: { id: ITEM_ID, kind: 'roleplay' },
      attemptId: ATTEMPT_ID,
      resultUrl: 'https://lms.example.test/api/results',
      locale: 'en-GB',
    });
  });

  it('has no locale key when none is given', () => {
    expect(packetOf()).not.toHaveProperty('locale');
  });

  it('refuses to build a packet that breaks the contract', () => {
    expect(() => buildContextPacket(input({ resultUrl: 'results' }))).toThrow();
  });
});

describe('what never leaves', () => {
  it('holds no learner id, email, name, or job role or team ids', () => {
    const json = JSON.stringify(packetOf());
    for (const secret of [USER_ID, JOB_ROLE_ID, ...TEAMS.map((t) => t.id), 'userId', 'email']) {
      expect(json).not.toContain(secret);
    }
  });
});
