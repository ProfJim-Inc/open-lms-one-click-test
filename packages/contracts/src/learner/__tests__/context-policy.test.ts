import { describe, expect, it } from 'vitest';
import { ISSUED_AT, ITEM_ID, USER_ID } from '../__fixtures__/ids.js';
import { ConsentRef, ContextPolicy } from '../context-policy.js';

describe('ContextPolicy', () => {
  it('accepts the fields an admin allows for an item', () => {
    const policy = { itemId: ITEM_ID, allowedFields: ['role', 'skills', 'deals'] };
    expect(ContextPolicy.safeParse(policy).success).toBe(true);
  });
  it('accepts an item that may read nothing', () => {
    expect(ContextPolicy.safeParse({ itemId: ITEM_ID, allowedFields: [] }).success).toBe(true);
  });
  it('rejects an unknown field', () => {
    const policy = { itemId: ITEM_ID, allowedFields: ['salary'] };
    expect(ContextPolicy.safeParse(policy).success).toBe(false);
  });
  it('rejects a field listed twice', () => {
    const policy = { itemId: ITEM_ID, allowedFields: ['deals', 'deals'] };
    expect(ContextPolicy.safeParse(policy).success).toBe(false);
  });
});

describe('ConsentRef', () => {
  it('records a learner agreeing to one source', () => {
    const consent = { userId: USER_ID, source: 'crm', granted: true, at: ISSUED_AT };
    expect(ConsentRef.safeParse(consent).success).toBe(true);
  });
  it('rejects an unknown source', () => {
    const consent = { userId: USER_ID, source: 'email', granted: true, at: ISSUED_AT };
    expect(ConsentRef.safeParse(consent).success).toBe(false);
  });
});
