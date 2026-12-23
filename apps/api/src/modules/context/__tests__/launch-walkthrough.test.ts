import { LearnerProfile } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { buildContextPacket, type ContextPacketInput } from '../build-context-packet.js';

// One realistic launch end to end; the expected packet is the example in
// docs/architecture/context-packet.md, so a change here means the doc changes too.
const USER_ID = '6f1c2a0e-1b2c-4d3e-8f40-5a6b7c8d9e01';
const ITEM_ID = '0c3b5d7e-9f10-4a2b-8c3d-4e5f6a7b8c02';
const ATTEMPT_ID = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c03';
const NEGOTIATION = '1d2e3f40-5a6b-4c7d-8e9f-0a1b2c3d4e10';
const FORECASTING = '1d2e3f40-5a6b-4c7d-8e9f-0a1b2c3d4e11';

const PROFILE = LearnerProfile.parse({
  userId: USER_ID,
  jobRole: { id: '2b3c4d5e-6f70-4a81-9b2c-3d4e5f6a7b20', name: 'Account Executive' },
  teams: [{ id: '3c4d5e6f-7081-4b92-8c3d-4e5f6a7b8c30', name: 'West' }],
  skills: [
    { skillId: NEGOTIATION, name: 'Negotiation', level: 2, target: 4, gap: 2 },
    { skillId: FORECASTING, name: 'Forecasting', target: 3 },
  ],
  weaknesses: [NEGOTIATION],
  updatedAt: '2026-12-20T09:00:00Z',
});

const LAUNCH: ContextPacketInput = {
  profile: PROFILE,
  item: { id: ITEM_ID, kind: 'coach' },
  policy: ['role', 'skills', 'deals'],
  consents: new Set(['crm']),
  records: {
    deals: [
      {
        id: 'deal-42',
        title: 'Riverside renewal, stuck on price',
        url: 'https://crm.example.test/deals/42',
      },
    ],
    docs: [{ id: 'doc-7', title: 'Riverside pricing proposal' }],
  },
  attemptId: ATTEMPT_ID,
  resultUrl: 'https://lms.example.test/api/results',
  locale: 'en-GB',
  now: new Date('2026-12-21T10:00:00Z'),
  installMode: 'connected',
};

const EXPECTED_PACKET = {
  version: 1,
  item: { id: ITEM_ID, kind: 'coach' },
  attemptId: ATTEMPT_ID,
  resultUrl: 'https://lms.example.test/api/results',
  locale: 'en-GB',
  learner: { role: 'Account Executive' },
  weakSkills: [{ skillId: NEGOTIATION, name: 'Negotiation', level: 2, target: 4 }],
  context: {
    deals: [
      {
        id: 'deal-42',
        title: 'Riverside renewal, stuck on price',
        url: 'https://crm.example.test/deals/42',
      },
    ],
  },
  issuedAt: '2026-12-21T10:00:00.000Z',
  expiresAt: '2026-12-21T10:15:00.000Z',
};

describe('an Account Executive in West opens a negotiation coach', () => {
  it('gets exactly the role, the weak skill and the deal, for 15 minutes', () => {
    expect(buildContextPacket(LAUNCH)).toEqual({ ok: true, packet: EXPECTED_PACKET });
  });

  it('sends no team, no docs, no ids and no email', () => {
    const result = buildContextPacket(LAUNCH);
    const json = JSON.stringify(result);
    for (const leak of ['West', 'doc-7', 'Forecasting', USER_ID, 'userId', 'email']) {
      expect(json).not.toContain(leak);
    }
  });

  it('gets only the envelope when the admin allows nothing', () => {
    const result = buildContextPacket({ ...LAUNCH, policy: [] });
    expect(result).toEqual({
      ok: true,
      packet: { ...EXPECTED_PACKET, learner: {}, weakSkills: [], context: undefined },
    });
  });

  it('gets nothing on an internal-only install', () => {
    const result = buildContextPacket({ ...LAUNCH, installMode: 'internal-only' });
    expect(result).toEqual({ ok: false, reason: 'internal-only' });
  });
});
