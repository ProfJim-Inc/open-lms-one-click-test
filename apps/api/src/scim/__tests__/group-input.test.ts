import { describe, expect, it } from 'vitest';
import { groupInput, groupPatch } from '../group-input.js';
import { GROUP_SCHEMA, USER_SCHEMA } from '../protocol.js';

const id = 'aaaabbbb-cccc-dddd-eeee-ffff11112222';
const entraGroup = 'http://schemas.microsoft.com/2006/11/ResourceManagement/ADSCIM/2.0/Group';

describe('SCIM Group request bodies', () => {
  it('accepts the extra schema in an Entra group creation request', () => {
    expect(
      groupInput({
        schemas: [GROUP_SCHEMA, entraGroup],
        externalId: id,
        displayName: 'Entra readers',
        meta: { resourceType: 'Group' },
      }),
    ).toEqual({ name: 'Entra readers', sourceId: id, memberIds: [] });
  });

  it('applies the same name and id normalization as the manually managed groups', () => {
    expect(
      groupInput({ displayName: '  Cafe\u0301   team ', members: [{ value: id.toUpperCase() }] }),
    ).toEqual({ name: 'Café team', sourceId: null, memberIds: [id] });
  });

  it.each([
    { displayName: '' },
    { displayName: 'Ab\u200bcd' },
    { displayName: 'x'.repeat(201) },
    { displayName: 'Staff', schemas: ['urn:wrong'] },
    { displayName: 'Staff', schemas: [entraGroup] },
    { displayName: 'Staff', schemas: [GROUP_SCHEMA, USER_SCHEMA] },
    { displayName: 'Staff', schemas: [GROUP_SCHEMA, GROUP_SCHEMA] },
    { displayName: 'Staff', members: [{ value: id, type: 'Group' }] },
    { displayName: 'Staff', members: [{ value: 'bad id' }] },
  ])('refuses invalid group data %#', (input) => {
    expect(() => groupInput(input)).toThrow();
  });

  it('understands pathless replacements, filtered removals, and clearing the set', () => {
    expect(
      groupPatch({
        Operations: [
          { op: 'replace', value: { displayName: 'New', members: [{ value: id }] } },
          { op: 'Remove', path: `Members[Value EQ "${id}"]` },
          { op: 'Remove', path: 'members' },
          { op: 'remove', path: 'externalId' },
        ],
      }),
    ).toEqual({
      name: 'New',
      sourceId: null,
      members: [
        { op: 'replace', ids: [id] },
        { op: 'remove', ids: [id] },
        { op: 'replace', ids: [] },
      ],
    });
  });

  it('accepts the Group schema on add, replace and pathless fields', () => {
    expect(
      groupPatch({
        Operations: [
          { op: 'replace', path: `${GROUP_SCHEMA}:displayName`, value: 'Staff' },
          { op: 'add', path: `${GROUP_SCHEMA}:members`, value: [{ value: id }] },
          { op: 'replace', value: { [`${GROUP_SCHEMA}:externalId`]: 'hr' } },
        ],
      }),
    ).toEqual({ name: 'Staff', sourceId: 'hr', members: [{ op: 'add', ids: [id] }] });
  });

  it('recognises the Group schema on filtered member removals regardless of case', () => {
    const path = `${GROUP_SCHEMA.toUpperCase()}:Members[Value EQ "${id}"]`;
    expect(groupPatch({ Operations: [{ op: 'remove', path }] })).toEqual({
      members: [{ op: 'remove', ids: [id] }],
    });
  });

  it.each([
    { op: 'remove', path: `${USER_SCHEMA}:externalId` },
    { op: 'replace', path: `${USER_SCHEMA}:displayName`, value: 'Staff' },
  ])('rejects an unrelated schema on Group $op', (operation) => {
    expect(() => groupPatch({ Operations: [operation] })).toThrow(
      expect.objectContaining({ status: 400, scimType: 'invalidPath' }),
    );
  });

  it.each([
    { op: 'remove', path: 'displayName' },
    { op: 'remove', path: 'members[display eq "name"]' },
    { op: 'remove', path: 'members[value eq "abc"]' },
    { op: 'add', path: 'members', value: [{ value: id, type: 'Group' }] },
    { op: 'add', path: 'members', value: [{ value: 'not an id' }] },
    { op: 'replace', value: { id } },
    { op: 'replace', path: 'unsupported', value: false },
  ])('refuses an invalid operation %# even after a valid first operation', (operation) => {
    expect(() =>
      groupPatch({ Operations: [{ op: 'remove', path: 'members' }, operation] }),
    ).toThrow();
  });
});

it('recognizes mixed-case attributes in incoming member lists', () => {
  expect(groupInput({ displayName: 'Engineering', Members: [{ Value: id }] }).memberIds).toEqual([
    id,
  ]);
});
