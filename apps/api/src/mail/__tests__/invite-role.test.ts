import { ROLES } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { joiningLines, ROLE_WORDS, type Joining } from '../invite-role.js';
import { sentenceText } from '../sentence.js';

const CODE =
  'Have an authenticator app ready on your phone. You may be asked to scan a QR code the first time you sign in.';
const START = 'Create a password, add your name, and you can start.';
const LEARNER = "You're joining as a learner. Your courses and your progress will be in one place.";

const said = (joining: Partial<Joining> = {}): string[] =>
  joiningLines({ roles: [], secondStep: false, choosesPassword: true, ...joining }).map(
    sentenceText,
  );

describe('what an invite says about joining', () => {
  it('tells a learner what they get and how they start', () => {
    expect(said()).toEqual([LEARNER, START]);
  });

  it('says nothing of a password where the install does not let them choose one', () => {
    expect(said({ choosesPassword: false })).toEqual([LEARNER]);
  });

  it.each([
    [
      'it_admin',
      "You're joining as an IT admin. You can manage people, teams, courses and platform settings.",
    ],
    ['admin', "You're joining as an admin. You can manage people, teams and courses."],
    ['author', "You're joining as a creator. You can create and manage courses."],
    ['manager', "You're joining as a manager. You can see people and their progress."],
    ['auditor', "You're joining as an auditor. You can see people, progress and the audit log."],
  ])('says what the role %s allows', (role, line) => {
    expect(said({ roles: [role] })).toEqual([line]);
  });

  it('sets the name of the role apart, to be shown in bold', () => {
    const [line] = joiningLines({ roles: ['admin'], secondStep: false, choosesPassword: true });
    expect(line.strong).toBe('admin');
  });

  it('asks for an authenticator app only where a role needs a code', () => {
    expect(said({ roles: ['admin'], secondStep: true }).slice(1)).toEqual([CODE]);
    expect(said({ roles: ['manager'] })).not.toContain(CODE);
  });

  it('names the strongest of several roles, in whatever order they come', () => {
    expect(said({ roles: ['auditor', 'manager', 'admin'] })[0]).toContain('as an admin.');
    expect(Object.keys(ROLE_WORDS)).toEqual([...ROLES]);
  });

  it.each(['owner', 'constructor'])('claims nothing for a role it does not know: %s', (role) => {
    expect(said({ roles: [role] })).toEqual([]);
    expect(said({ roles: [role, 'author'] })[0]).toContain('as a creator.');
  });
});
