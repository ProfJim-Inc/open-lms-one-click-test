import { describe, expect, it } from 'vitest';
import {
  Group,
  GROUP_LIMITS,
  GroupChangesBody,
  GroupMember,
  GroupMemberIdsBody,
  GroupMembersAdded,
  GroupMembersQuery,
  GroupMembersRemoved,
  GroupParams,
  GroupsOfPersonPage,
  GroupsOfPersonQuery,
  GroupsQuery,
  NewGroupBody,
} from '../groups.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const OTHER = '11111111-1111-1111-1111-111111111111';
const NOW = '2026-12-21T10:00:00.000Z';

const nameOf = (name: string) => NewGroupBody.safeParse({ name });
const accepts = (parsed: { success: boolean }) => parsed.success;

describe('the limits', () => {
  it('are the ones the pull request states', () => {
    expect(GROUP_LIMITS).toEqual({
      name: 200,
      description: 2000,
      search: 100,
      pageSize: 100,
      defaultPageSize: 25,
      cursor: 4096,
      batch: 500,
    });
  });
});

describe('a group name', () => {
  it('is kept as typed when it is plain', () => {
    expect(nameOf('First aiders').data).toEqual({ name: 'First aiders' });
  });

  it('loses white space at both ends', () => {
    expect(nameOf('  \tNew joiners 2027\n ').data?.name).toBe('New joiners 2027');
  });

  it('keeps one space where several, a tab or a line break were typed', () => {
    expect(nameOf('Fire  \t wardens\nfloor 2').data?.name).toBe('Fire wardens floor 2');
  });

  it('stores a letter typed as letter plus accent the same as the single letter', () => {
    expect(nameOf('Cafe\u0301').data?.name).toBe('Caf\u00e9');
  });

  it.each([
    ['empty', ''],
    ['only spaces', '    '],
    ['only a no-break space and a tab', '\u00a0\t'],
  ])('is refused when %s', (_, name) => {
    expect(accepts(nameOf(name))).toBe(false);
  });

  it('is refused when missing or not text', () => {
    expect(accepts(NewGroupBody.safeParse({}))).toBe(false);
    expect(accepts(NewGroupBody.safeParse({ name: 7 }))).toBe(false);
  });

  it(`takes ${GROUP_LIMITS.name} characters and refuses one more`, () => {
    expect(accepts(nameOf('n'.repeat(GROUP_LIMITS.name)))).toBe(true);
    expect(accepts(nameOf('n'.repeat(GROUP_LIMITS.name + 1)))).toBe(false);
  });

  it('is measured after trimming', () => {
    expect(accepts(nameOf(`  ${'n'.repeat(GROUP_LIMITS.name)}  `))).toBe(true);
  });

  it.each([
    ['a NUL', 'Sales\u0000'],
    ['an escape', 'Sales\u001b[0m'],
  ])('is refused with %s in it', (_, name) => {
    expect(accepts(nameOf(name))).toBe(false);
  });

  it.each([
    ['a zero-width space', 'First\u200baiders'],
    ['a word joiner', 'First\u2060aiders'],
    ['a right-to-left override', 'First \u202eaiders'],
    ['a direction isolate', 'First \u2066aiders'],
    ['a left-to-right mark', 'First\u200e aiders'],
    ['a right-to-left mark', 'First\u200f aiders'],
    ['an Arabic letter mark', 'First\u061c aiders'],
    ['a soft hyphen', 'First aid\u00aders'],
  ])('is refused with %s in it, which nobody would see', (_, name) => {
    expect(accepts(nameOf(name))).toBe(false);
  });

  it('keeps the joiners that Persian words and joined emoji are written with', () => {
    expect(nameOf('می\u200cخواهم').data?.name).toBe('می\u200cخواهم');
    expect(nameOf('Crew 👩\u200d🚀').data?.name).toBe('Crew 👩\u200d🚀');
  });

  it('may hold letters of any script, digits and signs', () => {
    expect(nameOf('Équipe 東京 #2 (R&D) 🚀').data?.name).toBe('Équipe 東京 #2 (R&D) 🚀');
  });
});

describe('a group description', () => {
  const descriptionOf = (description: unknown) =>
    NewGroupBody.safeParse({ name: 'Wardens', description });

  it('can be left out', () => {
    expect(nameOf('Wardens').data).toEqual({ name: 'Wardens' });
  });

  it('is trimmed and keeps its line breaks', () => {
    expect(descriptionOf('  Floor 2\nEast wing \n').data?.description).toBe('Floor 2\nEast wing');
  });

  it.each([
    ['empty', ''],
    ['only white space', ' \n '],
    ['null', null],
  ])('means none when %s', (_, description) => {
    expect(descriptionOf(description).data?.description).toBeNull();
  });

  it(`takes ${GROUP_LIMITS.description} characters and refuses one more`, () => {
    expect(accepts(descriptionOf('d'.repeat(GROUP_LIMITS.description)))).toBe(true);
    expect(accepts(descriptionOf('d'.repeat(GROUP_LIMITS.description + 1)))).toBe(false);
  });

  it('is refused with a NUL in it', () => {
    expect(accepts(descriptionOf('note\u0000'))).toBe(false);
  });
});

describe('a new group', () => {
  it('refuses a field it does not know, such as a source', () => {
    expect(accepts(NewGroupBody.safeParse({ name: 'Wardens', source: 'directory' }))).toBe(false);
    expect(accepts(NewGroupBody.safeParse({ name: 'Wardens', organisationId: ID }))).toBe(false);
  });
});

describe('changes to a group', () => {
  it('take a name alone, a description alone, or both', () => {
    expect(GroupChangesBody.parse({ name: ' Mentors ' })).toEqual({ name: 'Mentors' });
    expect(GroupChangesBody.parse({ description: 'x' })).toEqual({ description: 'x' });
    expect(GroupChangesBody.parse({ name: 'A', description: null })).toEqual({
      name: 'A',
      description: null,
    });
  });

  it('are refused when there is nothing to change', () => {
    expect(accepts(GroupChangesBody.safeParse({}))).toBe(false);
  });

  it('are refused with a blank name', () => {
    expect(accepts(GroupChangesBody.safeParse({ name: '  ' }))).toBe(false);
  });

  it('refuse a field they do not know', () => {
    expect(accepts(GroupChangesBody.safeParse({ name: 'A', source: 'manual' }))).toBe(false);
  });
});

describe('an id in the address', () => {
  it('is any id Postgres can hold, read in lower case', () => {
    expect(GroupParams.parse({ id: OTHER.toUpperCase() })).toEqual({ id: OTHER });
    expect(GroupParams.parse({ id: 'AB8F6A0E-6A55-4D0E-9D55-0D0F5F8F6A01' }).id).toBe(
      'ab8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01',
    );
  });

  it.each(['', 'me', '123', `${ID}x`, `${ID} or 1=1`])('is refused as %j', (id) => {
    expect(accepts(GroupParams.safeParse({ id }))).toBe(false);
  });
});

describe('the people to add or remove', () => {
  const idsOf = (personIds: unknown) => GroupMemberIdsBody.safeParse({ personIds });
  const many = (count: number) =>
    Array.from(
      { length: count },
      (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    );

  it('are read in lower case, each once, in the order given', () => {
    expect(idsOf([OTHER, ID.toUpperCase(), ID, OTHER]).data?.personIds).toEqual([OTHER, ID]);
  });

  it('must be at least one', () => {
    expect(accepts(idsOf([]))).toBe(false);
    expect(accepts(GroupMemberIdsBody.safeParse({}))).toBe(false);
  });

  it(`can be ${GROUP_LIMITS.batch} and not one more`, () => {
    expect(accepts(idsOf(many(GROUP_LIMITS.batch)))).toBe(true);
    expect(accepts(idsOf(many(GROUP_LIMITS.batch + 1)))).toBe(false);
  });

  it('are refused when one of them is not an id', () => {
    expect(accepts(idsOf([ID, 'everyone']))).toBe(false);
    expect(accepts(idsOf([ID, null]))).toBe(false);
  });

  it('are refused as a single id instead of a list, or with a field nobody knows', () => {
    expect(accepts(idsOf(ID))).toBe(false);
    expect(accepts(GroupMemberIdsBody.safeParse({ personIds: [ID], source: 'rule' }))).toBe(false);
  });
});

describe.each([
  ['groups', GroupsQuery],
  ['members', GroupMembersQuery],
  ['the groups of a person', GroupsOfPersonQuery],
])('paging through %s', (_, Query) => {
  const limitOf = (limit: unknown) => Query.safeParse({ limit });

  it(`gives ${GROUP_LIMITS.defaultPageSize} rows when no size is asked`, () => {
    expect(Query.parse({}).limit).toBe(GROUP_LIMITS.defaultPageSize);
  });

  it('reads the size from the address, where it is text', () => {
    expect(limitOf('40').data?.limit).toBe(40);
  });

  it(`gives at most ${GROUP_LIMITS.pageSize} rows`, () => {
    expect(accepts(limitOf(String(GROUP_LIMITS.pageSize)))).toBe(true);
    expect(accepts(limitOf(String(GROUP_LIMITS.pageSize + 1)))).toBe(false);
  });

  it.each(['0', '-1', '2.5', 'all', ''])('refuses a size of %j', (limit) => {
    expect(accepts(limitOf(limit))).toBe(false);
  });

  it('refuses an empty cursor and one longer than any it hands out', () => {
    expect(accepts(Query.safeParse({ cursor: '' }))).toBe(false);
    expect(accepts(Query.safeParse({ cursor: 'c'.repeat(GROUP_LIMITS.cursor + 1) }))).toBe(false);
    expect(accepts(Query.safeParse({ cursor: 'c'.repeat(GROUP_LIMITS.cursor) }))).toBe(true);
  });
});

describe.each([
  ['groups', GroupsQuery],
  ['members', GroupMembersQuery],
])('searching %s', (_, Query) => {
  const searchOf = (q: string) => Query.safeParse({ q });

  it('trims what was typed', () => {
    expect(searchOf('  aid ').data?.q).toBe('aid');
  });

  it('refuses nothing but white space', () => {
    expect(accepts(searchOf('   '))).toBe(false);
  });

  it(`takes ${GROUP_LIMITS.search} characters and refuses one more`, () => {
    expect(accepts(searchOf('s'.repeat(GROUP_LIMITS.search)))).toBe(true);
    expect(accepts(searchOf('s'.repeat(GROUP_LIMITS.search + 1)))).toBe(false);
  });

  it('refuses a NUL, which the database cannot take', () => {
    expect(accepts(searchOf('a\u0000b'))).toBe(false);
  });
});

describe('what is answered', () => {
  const group = {
    id: ID,
    name: 'First aiders',
    description: null,
    source: 'manual',
    memberCount: 3,
    createdAt: NOW,
    updatedAt: NOW,
  };
  const member = {
    id: OTHER,
    email: 'ada@example.test',
    displayName: null,
    status: 'deactivated',
    sources: ['manual', 'rule'],
    addedAt: NOW,
  };

  it('is a group with its member count, and nothing the shape does not name', () => {
    expect(Group.parse({ ...group, organisationId: OTHER, sourceId: 'x' })).toEqual(group);
  });

  it('is never a negative or broken count', () => {
    expect(accepts(Group.safeParse({ ...group, memberCount: -1 }))).toBe(false);
    expect(accepts(Group.safeParse({ ...group, memberCount: 1.5 }))).toBe(false);
  });

  it('is a member with their status and who holds them', () => {
    expect(GroupMember.parse(member)).toEqual(member);
    expect(accepts(GroupMember.safeParse({ ...member, status: 'gone' }))).toBe(false);
  });

  it('says of each id whether it was added, was there, or why it was not added', () => {
    const answer = {
      added: [ID],
      alreadyMembers: [],
      notAdded: [{ personId: OTHER, reason: 'not_found' }],
    };
    expect(GroupMembersAdded.parse(answer)).toEqual(answer);
    const odd = { ...answer, notAdded: [{ personId: OTHER, reason: 'other_organisation' }] };
    expect(accepts(GroupMembersAdded.safeParse(odd))).toBe(false);
  });

  it('says of each id whether it was removed, is still held, or was not there', () => {
    const answer = {
      removed: [ID],
      stillMembers: [{ personId: OTHER, sources: ['rule'] }],
      notMembers: [],
    };
    expect(GroupMembersRemoved.parse(answer)).toEqual(answer);
  });

  it('is a page of the groups a person is in', () => {
    const page = {
      items: [{ id: ID, name: 'Mentors', sources: ['manual'], addedAt: NOW }],
      nextCursor: null,
    };
    expect(GroupsOfPersonPage.parse(page)).toEqual(page);
  });
});
