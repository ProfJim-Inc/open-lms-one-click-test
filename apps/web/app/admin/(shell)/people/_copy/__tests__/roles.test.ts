// @vitest-environment node
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import {
  describeAllowed,
  describeRole,
  giveRoleMessage,
  roleLabel,
  sourceLabel,
  sourcesNote,
} from '../roles';

describe('what a role allows, in one line', () => {
  it('says "everything" for a role that holds every permission', () => {
    expect(describeAllowed(PERMISSIONS)).toBe('Can do everything in the admin area.');
  });

  it('names what is left out when a role holds all but a little', () => {
    const allButOne = PERMISSIONS.filter((permission) => permission !== 'platform.manage');
    expect(describeAllowed(allButOne)).toBe('Can do everything except change platform settings.');
  });

  it('lists what a small role can do', () => {
    expect(describeAllowed(['people.read', 'progress.read'])).toBe(
      'Can see people and see progress.',
    );
  });

  it('puts commas between three or more', () => {
    expect(describeAllowed(['people.read', 'courses.manage', 'audit.read'])).toBe(
      'Can see people, manage courses and read the audit log.',
    );
  });

  it('says so when a role adds nothing', () => {
    expect(describeAllowed([])).toBe('Adds nothing to what every person can do.');
  });

  it.each(ROLES)('describes %s from the permissions the contract gives it', (role) => {
    expect(describeRole(role)).toBe(describeAllowed(ROLE_PERMISSIONS[role]));
  });

  it('describes today’s roles in plain words', () => {
    expect(ROLES.map(describeRole)).toEqual([
      'Can do everything in the admin area.',
      'Can do everything except change platform settings.',
      'Can manage courses.',
      'Can see people and see progress.',
      'Can see people, see progress and read the audit log.',
    ]);
  });

  it('does not guess at a role this build does not know', () => {
    expect(describeRole('librarian')).toBe(
      'This version of the admin area does not know this role.',
    );
  });
});

describe('what the dialog that gives a role says', () => {
  it.each(['admin', 'it_admin', 'auditor'] as const)(
    'tells that %s may need a one-time code',
    (role) => {
      expect(giveRoleMessage(role)).toBe(
        `${describeRole(role)} They may need a one-time code to use it. If sign-in never asks for one, whoever runs sign-in can turn it on.`,
      );
    },
  );

  it.each(['author', 'manager'] as const)('says only what %s allows', (role) => {
    expect(giveRoleMessage(role)).toBe(describeRole(role));
  });
});

describe('the name of a role', () => {
  it('is its label for a role this build knows', () => {
    expect(roleLabel('it_admin')).toBe('IT admin');
  });

  it('is the name the API gave for a role this build does not know', () => {
    expect(roleLabel('librarian')).toBe('librarian');
  });

  it('never reads an inherited member as a role', () => {
    expect(roleLabel('constructor')).toBe('constructor');
  });
});

describe('where a role came from', () => {
  it.each([
    ['manual', 'an admin'],
    ['bootstrap', 'the first setup'],
    ['scim', 'your directory sync'],
    ['idp-group:11111111-1111-4111-8111-111111111111', 'a sign-in group'],
    ['something-new', 'another source'],
  ])('names the source %s as "%s"', (source, label) => {
    expect(sourceLabel(source)).toBe(label);
  });

  it('says nothing for a role only an admin gave', () => {
    expect(sourcesNote(['manual'])).toBeNull();
  });

  it('warns that removing will not take away a role another source also gives', () => {
    expect(sourcesNote(['bootstrap', 'manual'])).toBe(
      'Also given by the first setup. Removing it here will not take it away.',
    );
  });

  it('says a role no admin gave cannot be removed here', () => {
    expect(sourcesNote(['scim'])).toBe('Given by your directory sync. It cannot be removed here.');
  });

  it('names a kind of source once, however many of them give the role', () => {
    expect(sourcesNote(['idp-group:a', 'idp-group:b'])).toBe(
      'Given by a sign-in group. It cannot be removed here.',
    );
  });

  it('names every other source', () => {
    expect(sourcesNote(['bootstrap', 'scim'])).toBe(
      'Given by the first setup and your directory sync. It cannot be removed here.',
    );
  });
});
