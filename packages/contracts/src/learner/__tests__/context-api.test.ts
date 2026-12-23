import { describe, expect, it } from 'vitest';
import { ISSUED_AT, ITEM_ID } from '../__fixtures__/ids.js';
import {
  ConsentBody,
  ConsentsResponse,
  ConsentStatus,
  ContextPolicyBody,
  ContextPolicyResponse,
} from '../context-api.js';

const accepts = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('ContextPolicyBody', () => {
  it.each([
    { case: 'some fields', allowedFields: ['role', 'skills', 'deals'] },
    { case: 'no fields', allowedFields: [] },
  ])('accepts $case', ({ allowedFields }) => {
    expect(accepts(ContextPolicyBody, { allowedFields })).toBe(true);
  });

  it.each([
    { case: 'an unknown field', body: { allowedFields: ['salary'] } },
    { case: 'a field listed twice', body: { allowedFields: ['deals', 'deals'] } },
    { case: 'a missing list', body: {} },
    { case: 'a list that is not an array', body: { allowedFields: 'role' } },
    { case: 'the item id, which the path names', body: { itemId: ITEM_ID, allowedFields: [] } },
    {
      case: 'an organisation id',
      body: { organisationId: ITEM_ID, allowedFields: [] },
    },
  ])('rejects $case', ({ body }) => {
    expect(accepts(ContextPolicyBody, body)).toBe(false);
  });
});

describe('ContextPolicyResponse', () => {
  it('accepts a stored policy with when it last changed', () => {
    const policy = { itemId: ITEM_ID, allowedFields: ['role'], updatedAt: ISSUED_AT };
    expect(accepts(ContextPolicyResponse, policy)).toBe(true);
  });

  it('accepts an item id that is a guid but not RFC 4122', () => {
    const itemId = '0c3b5d7e-9f10-0a2b-0c3d-4e5f6a7b8c0b';
    expect(accepts(ContextPolicyResponse, { itemId, allowedFields: [] })).toBe(true);
  });

  it('accepts the default deny for an item with no policy, with no date', () => {
    expect(accepts(ContextPolicyResponse, { itemId: ITEM_ID, allowedFields: [] })).toBe(true);
  });

  it.each([
    { case: 'an item id that is not a uuid', itemId: 'coach-1', allowedFields: [] },
    { case: 'a field listed twice', itemId: ITEM_ID, allowedFields: ['team', 'team'] },
  ])('rejects $case', (policy) => {
    expect(accepts(ContextPolicyResponse, policy)).toBe(false);
  });
});

describe('ConsentBody', () => {
  it.each([
    { case: 'a yes', body: { granted: true, noticeVersion: '2026-12' } },
    { case: 'a no', body: { granted: false, noticeVersion: 'v1' } },
    {
      case: 'a 100-character notice version',
      body: { granted: true, noticeVersion: 'v'.repeat(100) },
    },
  ])('accepts $case', ({ body }) => {
    expect(accepts(ConsentBody, body)).toBe(true);
  });

  it.each([
    { case: 'no notice version', body: { granted: true } },
    { case: 'an empty notice version', body: { granted: true, noticeVersion: '' } },
    {
      case: 'a notice version over 100 characters',
      body: { granted: true, noticeVersion: 'v'.repeat(101) },
    },
    { case: 'a granted that is not a boolean', body: { granted: 'yes', noticeVersion: 'v1' } },
    { case: 'no answer', body: { noticeVersion: 'v1' } },
    { case: 'a user id', body: { granted: true, noticeVersion: 'v1', userId: ITEM_ID } },
  ])('rejects $case', ({ body }) => {
    expect(accepts(ConsentBody, body)).toBe(false);
  });
});

describe('ConsentStatus', () => {
  it('accepts an answer with its date', () => {
    expect(accepts(ConsentStatus, { source: 'crm', granted: true, updatedAt: ISSUED_AT })).toBe(
      true,
    );
  });

  it('accepts a source never answered: no, with no date', () => {
    expect(accepts(ConsentStatus, { source: 'docs', granted: false })).toBe(true);
  });

  it.each(['email', 'hr'])('rejects %s, which no consent gates', (source) => {
    expect(accepts(ConsentStatus, { source, granted: true })).toBe(false);
  });
});

describe('ConsentsResponse', () => {
  const never = (source: string) => ({ source, granted: false, noticeVersion: 'v1' });
  const ALL = [
    { source: 'crm', granted: true, updatedAt: ISSUED_AT, noticeVersion: 'v1' },
    never('docs'),
    never('tickets'),
  ];

  it('accepts every source once', () => {
    expect(accepts(ConsentsResponse, { consents: ALL })).toBe(true);
  });

  it.each([
    { case: 'a source missing', consents: ALL.slice(1) },
    { case: 'a source listed twice', consents: [...ALL, never('docs')] },
    { case: 'hr listed as well', consents: [...ALL, never('hr')] },
    {
      case: 'a source with no current notice version',
      consents: ALL.map(({ noticeVersion: _version, ...status }) => status),
    },
  ])('rejects $case', ({ consents }) => {
    expect(accepts(ConsentsResponse, { consents })).toBe(false);
  });
});
