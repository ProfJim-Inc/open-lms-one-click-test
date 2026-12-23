import { describe, expect, it } from 'vitest';
import { AGS_SCOPES, ASSERTION_ALGORITHMS, SUPPORTED_SCOPES } from '../vocabulary.js';

describe('vocabulary', () => {
  it('accepts only signatures made with a private key, and cannot be widened', () => {
    expect(ASSERTION_ALGORITHMS).toEqual(['RS256', 'RS384', 'RS512', 'PS256', 'ES256', 'ES384']);
    expect(Object.isFrozen(ASSERTION_ALGORITHMS)).toBe(true);
  });

  it('grants reading line items and posting scores, and nothing else', () => {
    expect(SUPPORTED_SCOPES).toEqual([AGS_SCOPES.lineItemReadOnly, AGS_SCOPES.score]);
    expect(Object.isFrozen(SUPPORTED_SCOPES)).toBe(true);
  });
});
