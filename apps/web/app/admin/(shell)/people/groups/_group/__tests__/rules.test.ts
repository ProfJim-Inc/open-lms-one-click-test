// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { canRemove, groupAbilities, keptBy } from '../rules';

describe('what a viewer may do to a group', () => {
  it('lets a manager change everything about a group made by hand', () => {
    expect(groupAbilities('manual', true)).toEqual({
      edit: true,
      remove: true,
      add: true,
      delete: true,
      limit: null,
    });
  });

  it('keeps the name, description, adding and delete of a synced group with the sync', () => {
    expect(groupAbilities('scim', true)).toEqual({
      edit: false,
      remove: true,
      add: false,
      delete: false,
      limit: 'synced',
    });
  });

  it('lets someone who may only read change nothing, and says so before the sync', () => {
    expect(groupAbilities('manual', false)).toEqual({
      edit: false,
      remove: false,
      add: false,
      delete: false,
      limit: 'read_only',
    });
    expect(groupAbilities('scim', false).limit).toBe('read_only');
  });

  it('removes by hand only someone who was added by hand', () => {
    const may = groupAbilities('manual', true);
    expect(canRemove(may, ['manual'])).toBe(true);
    expect(canRemove(may, ['manual', 'scim'])).toBe(true);
    expect(canRemove(may, ['scim'])).toBe(false);
    expect(canRemove(groupAbilities('manual', false), ['manual'])).toBe(false);
  });
});

describe('who keeps a group', () => {
  it('names a hand-made group, a synced one and one it does not know', () => {
    expect(keptBy('manual')).toBe('hand');
    expect(keptBy('scim')).toBe('sync');
    expect(keptBy('hr_feed')).toBe('other');
  });
});
