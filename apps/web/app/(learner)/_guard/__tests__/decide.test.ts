import { describe, expect, it } from 'vitest';
import { signedInAs } from '../../../../test/me';
import type { ApiFailure, FailureCode } from '../../../_api/call';
import type { MeResult } from '../../../_api/me';
import { decideLearner, stateOfFailure } from '../decide';

describe('who may use the learner area', () => {
  it.each([
    ['a person with no role', signedInAs()],
    ['a manager', signedInAs('manager')],
    ['an IT admin', signedInAs('it_admin')],
  ])('%s is let in: learning needs no role', (_name, result) => {
    expect(decideLearner(result).kind).toBe('learner');
  });

  it.each<[MeResult, string]>([
    [{ kind: 'signed_out' }, 'signed_out'],
    [{ kind: 'not_registered' }, 'not_registered'],
    [{ kind: 'email_not_verified' }, 'email_not_verified'],
    [{ kind: 'deactivated' }, 'deactivated'],
    [{ kind: 'unavailable', reason: 'auth' }, 'auth_unavailable'],
    [{ kind: 'unavailable', reason: 'network' }, 'unreachable'],
    [{ kind: 'forbidden' }, 'error'],
    [{ kind: 'error', requestId: 'req-1' }, 'error'],
    [{ kind: 'not_configured', reference: 'config-1' }, 'not_configured'],
  ])('%j is shown the state %s, never the page', (result, kind) => {
    expect(decideLearner(result)).toMatchObject({ kind: 'state', state: { kind } });
  });

  it('keeps the reference of an unexpected answer', () => {
    expect(decideLearner({ kind: 'error', requestId: 'req-1' })).toEqual({
      kind: 'state',
      state: { kind: 'error', requestId: 'req-1' },
    });
  });
});

describe('a server with a setting missing', () => {
  it('keeps the reference the server log names it by', () => {
    expect(decideLearner({ kind: 'not_configured', reference: 'config-1' })).toEqual({
      kind: 'state',
      state: { kind: 'not_configured', requestId: 'config-1' },
    });
  });
});

describe('the state a failed API call puts the person in', () => {
  const failure = (code: FailureCode, requestId: string | null = 'req-7'): ApiFailure => ({
    code,
    status: 0,
    requestId,
  });

  it.each<[FailureCode, string]>([
    ['unauthenticated', 'signed_out'],
    ['not_registered', 'not_registered'],
    ['email_not_verified', 'email_not_verified'],
    ['deactivated', 'deactivated'],
    ['auth_unavailable', 'auth_unavailable'],
    ['unreachable', 'unreachable'],
    ['forbidden', 'error'],
    ['internal', 'error'],
    ['validation_failed', 'error'],
    ['bad_json', 'error'],
    ['payload_too_large', 'error'],
    ['conflict', 'error'],
    ['not_found', 'error'],
    ['not_enrolled', 'error'],
    ['course_not_published', 'error'],
    ['unexpected', 'error'],
  ])('%s becomes %s', (code, kind) => {
    expect(stateOfFailure(failure(code)).kind).toBe(kind);
  });

  it('carries the reference only for the generic error', () => {
    expect(stateOfFailure(failure('internal')).requestId).toBe('req-7');
    expect(stateOfFailure(failure('unauthenticated')).requestId).toBeNull();
  });
});
