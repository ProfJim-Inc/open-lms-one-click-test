import { describe, expect, it } from 'vitest';
import { ErrorBody, MeResponse } from '../api.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';

describe('ErrorBody', () => {
  it('accepts a known code with a request id', () => {
    const body = { error: { code: 'forbidden', message: 'Not allowed', requestId: 'r1' } };
    expect(ErrorBody.parse(body)).toEqual(body);
  });

  it('rejects a code outside the list', () => {
    const body = { error: { code: 'nope', message: 'x', requestId: 'r1' } };
    expect(ErrorBody.safeParse(body).success).toBe(false);
  });
});

describe('MeResponse', () => {
  const me = {
    id: ID,
    organisationId: ID,
    email: 'ada@example.test',
    displayName: null,
    roles: ['admin'],
    permissions: ['people.read'],
  };

  it('accepts any id Postgres can hold, not only random ones', () => {
    const id = '11111111-1111-1111-1111-111111111111';
    expect(MeResponse.safeParse({ ...me, id, organisationId: id }).success).toBe(true);
    expect(MeResponse.safeParse({ ...me, id: 'not-an-id' }).success).toBe(false);
  });

  it('accepts a person with no display name', () => {
    expect(MeResponse.parse(me)).toEqual(me);
  });

  it('drops fields that are not part of the shape', () => {
    expect(MeResponse.parse({ ...me, externalId: 'sub-1' })).toEqual(me);
  });

  it('rejects a permission outside the list', () => {
    expect(MeResponse.safeParse({ ...me, permissions: ['everything'] }).success).toBe(false);
  });
});
