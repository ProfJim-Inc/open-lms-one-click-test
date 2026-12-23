// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { aMember, anId } from '../../../../../../test/org-units';
import { alsoPlacedBy, placedByHand } from '../member-rules';

const UNIT = anId();
const BELOW = anId();
const at = (orgUnitId: string, source: string) => ({ orgUnitId, source, addedAt: '' });
const member = (...memberships: ReturnType<typeof at>[]) => aMember({ memberships });

describe('whether a person can be removed from a unit here', () => {
  it('is yes for a person someone placed in it by hand', () => {
    expect(placedByHand(member(at(UNIT, 'manual')), UNIT)).toBe(true);
  });

  it('is no for a person only a sync placed in it', () => {
    expect(placedByHand(member(at(UNIT, 'scim')), UNIT)).toBe(false);
  });

  it('is no for a person placed by hand in a unit below it only', () => {
    expect(placedByHand(member(at(BELOW, 'manual'), at(UNIT, 'scim')), UNIT)).toBe(false);
  });
});

describe('what else keeps a person in a unit', () => {
  it('is every other source that placed them in it, once each', () => {
    const person = member(at(UNIT, 'manual'), at(UNIT, 'scim'), at(UNIT, 'scim'), at(UNIT, 'ldap'));
    expect(alsoPlacedBy(person, UNIT)).toEqual(['scim', 'ldap']);
  });

  it('leaves out what placed them in another unit', () => {
    expect(alsoPlacedBy(member(at(UNIT, 'manual'), at(BELOW, 'scim')), UNIT)).toEqual([]);
  });
});
