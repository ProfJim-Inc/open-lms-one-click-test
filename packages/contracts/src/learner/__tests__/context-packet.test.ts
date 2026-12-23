import { describe, expect, it } from 'vitest';
import { ATTEMPT_ID, ISSUED_AT, ITEM_ID, NEGOTIATION } from '../__fixtures__/ids.js';
import { CONTEXT_PACKET_VERSION, ContextPacket } from '../context-packet.js';

const FIVE_MINUTES_LATER = '2026-12-21T10:05:00Z';
const ONE_HOUR_LATER = '2026-12-21T11:00:00Z';

function packet(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: CONTEXT_PACKET_VERSION,
    item: { id: ITEM_ID, kind: 'coach' },
    attemptId: ATTEMPT_ID,
    resultUrl: 'https://lms.riverside.example/api/results',
    locale: 'en-GB',
    learner: { role: 'Account Executive', teams: ['West'] },
    weakSkills: [{ skillId: NEGOTIATION, name: 'Negotiation', level: 2, target: 4 }],
    context: { deals: [{ id: 'deal-42', title: 'Riverside renewal, stuck on price' }] },
    issuedAt: ISSUED_AT,
    expiresAt: FIVE_MINUTES_LATER,
    ...overrides,
  };
}

describe('ContextPacket', () => {
  it('accepts a packet for one launch', () => {
    expect(ContextPacket.safeParse(packet()).success).toBe(true);
  });
  it('accepts a packet with no context, when the admin allows none', () => {
    expect(ContextPacket.safeParse(packet({ context: undefined })).success).toBe(true);
  });
  it('accepts a packet for a learner with no job role yet', () => {
    const learner = { teams: ['West'] };
    expect(ContextPacket.safeParse(packet({ learner })).success).toBe(true);
  });
  it.each(['attemptId', 'resultUrl'])(
    'rejects a packet with no %s, so the result can come back',
    (key) => {
      expect(ContextPacket.safeParse(packet({ [key]: undefined })).success).toBe(false);
    },
  );
  it('rejects a result address that is not a URL', () => {
    expect(ContextPacket.safeParse(packet({ resultUrl: 'results' })).success).toBe(false);
  });
  it('accepts a packet with no locale, leaving the item its own default', () => {
    expect(ContextPacket.safeParse(packet({ locale: undefined })).success).toBe(true);
  });
  it('rejects a locale that is not a language tag', () => {
    expect(ContextPacket.safeParse(packet({ locale: 'english please' })).success).toBe(false);
  });
  it('rejects an unknown version', () => {
    expect(ContextPacket.safeParse(packet({ version: 2 })).success).toBe(false);
  });
  it('accepts an item id that is a guid but not RFC 4122, as a policy may name', () => {
    const item = { id: '0c3b5d7e-9f10-0a2b-0c3d-4e5f6a7b8c0b', kind: 'coach' };
    expect(ContextPacket.safeParse(packet({ item })).success).toBe(true);
  });
  it('rejects an item id that is not a guid', () => {
    const item = { id: 'coach-1', kind: 'coach' };
    expect(ContextPacket.safeParse(packet({ item })).success).toBe(false);
  });
  it('rejects an unknown item kind', () => {
    const item = { id: ITEM_ID, kind: 'webinar' };
    expect(ContextPacket.safeParse(packet({ item })).success).toBe(false);
  });
  it('rejects a packet that expires before it is issued', () => {
    expect(ContextPacket.safeParse(packet({ expiresAt: ISSUED_AT })).success).toBe(false);
  });
  it('rejects a packet that lives longer than the maximum', () => {
    expect(ContextPacket.safeParse(packet({ expiresAt: ONE_HOUR_LATER })).success).toBe(false);
  });
  it('carries no learner id, only what personalizes the launch', () => {
    const parsed = ContextPacket.parse(
      packet({ learner: { role: 'Account Executive', userId: 'x' } }),
    );
    expect(parsed.learner).not.toHaveProperty('userId');
  });
});
