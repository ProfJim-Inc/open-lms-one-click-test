import { describe, expect, it } from 'vitest';
import {
  GroupPath,
  GroupRoleMapping,
  GroupRoleMappingChangesBody,
  NewGroupRoleMappingBody,
} from '../index.js';

const orgUnitId = '11111111-1111-1111-1111-111111111111';
const mapping = { groupPath: '/Sales/North', role: 'manager' };

describe('a sign-in group path', () => {
  it('preserves the exact spelling, spaces and case in the claim', () => {
    const path = '/R&D/Cafe\u0301  Team/ 東京 /𠮷';
    expect(GroupPath.parse(path)).toBe(path);
  });

  it('allows at most 512 characters, including the leading slash', () => {
    const longest = '/' + 'a'.repeat(511);
    expect(GroupPath.parse(longest)).toBe(longest);
    expect(GroupPath.safeParse(longest + 'a').success).toBe(false);
  });

  it.each([
    '',
    '/',
    'Sales',
    '//A',
    '/A/',
    '/A//B',
    '/A/  /B',
    '/\u00a0',
    '/A\0B',
    '/A\n',
    '/A\u007f',
    '/A\u2028B',
    '/A\u200bB',
    '/A\u200eB',
    '/A\u202eB',
    '/A\u2066B',
    '/A\ud800B',
  ])('rejects %j as a full path', (path) => {
    expect(GroupPath.safeParse(path).success).toBe(false);
  });
});

describe('sign-in group role mappings', () => {
  it('accepts an exact school group key on create, edit and read', () => {
    const groupPath = 'saml:north_1-sso:/Admins: R&D/東京 ';
    const grant = { ...mapping, groupPath };
    expect(NewGroupRoleMappingBody.parse(grant)).toEqual(grant);
    expect(GroupRoleMappingChangesBody.parse({ groupPath })).toEqual({ groupPath });
    expect(
      GroupRoleMapping.parse({
        ...grant,
        id: orgUnitId,
        orgUnitId: null,
        createdAt: '2026-12-22T00:00:00.000Z',
      }).groupPath,
    ).toBe(groupPath);
  });

  it.each([
    'saml::A',
    'saml:bad/idp:A',
    'saml:one:',
    'saml:one:  ',
    'saml:one:A\u200bB',
    'saml:one:A\0B',
    'saml:one:' + 'a'.repeat(504),
  ])('rejects invalid school group %j', (groupPath) => {
    expect(NewGroupRoleMappingBody.safeParse({ ...mapping, groupPath }).success).toBe(false);
  });

  it('requires an exact group path and a known role when creating a mapping', () => {
    expect(NewGroupRoleMappingBody.parse(mapping)).toEqual(mapping);
    expect(NewGroupRoleMappingBody.safeParse({ role: 'admin' }).success).toBe(false);
    expect(NewGroupRoleMappingBody.safeParse({ groupPath: '/A' }).success).toBe(false);
  });

  it.each([
    { groupPath: 'Sales' },
    { role: 'teacher' },
    { orgUnitId: 'team' },
    { organisationId: orgUnitId },
    { source: 'manual' },
  ])('rejects invalid or unexpected fields on both writes, %j', (changes) => {
    expect(NewGroupRoleMappingBody.safeParse({ ...mapping, ...changes }).success).toBe(false);
    expect(GroupRoleMappingChangesBody.safeParse(changes).success).toBe(false);
  });

  it('accepts partial changes, including clearing a scope, and refuses empty changes', () => {
    for (const changes of [
      { groupPath: '/A' },
      { role: 'author' },
      { orgUnitId },
      { orgUnitId: null },
    ]) {
      expect(GroupRoleMappingChangesBody.parse(changes)).toEqual(changes);
    }
    expect(GroupRoleMappingChangesBody.safeParse({}).success).toBe(false);
    expect(GroupRoleMappingChangesBody.safeParse({ role: undefined }).success).toBe(false);
  });

  it.each(['admin', 'it_admin', 'author'])('allows %s only across an organisation', (role) => {
    const scoped = { ...mapping, role, orgUnitId };
    expect(NewGroupRoleMappingBody.safeParse({ ...scoped, orgUnitId: null }).success).toBe(true);
    expect(NewGroupRoleMappingBody.safeParse(scoped).success).toBe(false);
    expect(GroupRoleMappingChangesBody.safeParse(scoped).success).toBe(false);
  });

  it('answers only public fields and checks the role against the scope', () => {
    const answer = { ...mapping, id: orgUnitId, orgUnitId, createdAt: '2026-12-22T00:00:00.000Z' };
    expect(GroupRoleMapping.parse({ ...answer, organisationId: orgUnitId })).toEqual(answer);
    expect(GroupRoleMapping.safeParse({ ...answer, role: 'author' }).success).toBe(false);
  });
});
