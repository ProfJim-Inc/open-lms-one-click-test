import type { Role } from '@open-lms/contracts';
import { type Sentence } from './sentence.js';

/** What is known of someone when they are invited, for the lines above the button. */
export interface Joining {
  /** The names of the roles they hold. None is a learner. */
  roles: readonly string[];
  /** Whether a role of theirs needs a one-time code. */
  secondStep: boolean;
  /** Whether they choose their first password through the link: not where another sign-in is used. */
  choosesPassword: boolean;
}

interface RoleWords {
  article: 'a' | 'an';
  name: string;
  /** True of everyone with the role, also of a manager of one unit. Go by `ROLE_PERMISSIONS`. */
  can: string;
}

const LEARNER: RoleWords = {
  article: 'a',
  name: 'learner',
  can: 'Your courses and your progress will be in one place.',
};

/** Strongest first, as in the contract's `ROLES`: a mail names the first one the person holds. */
export const ROLE_WORDS: Readonly<Record<Role, RoleWords>> = {
  it_admin: {
    article: 'an',
    name: 'IT admin',
    can: 'You can manage people, teams, courses and platform settings.',
  },
  admin: { article: 'an', name: 'admin', can: 'You can manage people, teams and courses.' },
  author: { article: 'a', name: 'creator', can: 'You can create and manage courses.' },
  manager: { article: 'a', name: 'manager', can: 'You can see people and their progress.' },
  auditor: {
    article: 'an',
    name: 'auditor',
    can: 'You can see people, progress and the audit log.',
  },
};

const START = 'Create a password, add your name, and you can start.';
const CODE =
  'Have an authenticator app ready on your phone. You may be asked to scan a QR code the first time you sign in.';

// Nothing for someone whose roles are all unknown here: a guess could promise too much or little.
function wordsFor(roles: readonly string[]): RoleWords | undefined {
  return roles.length === 0
    ? LEARNER
    : Object.entries(ROLE_WORDS).find(([role]) => roles.includes(role))?.[1];
}

/** What someone joins as and what they need for it, a paragraph each. */
export function joiningLines({ roles, secondStep, choosesPassword }: Joining): Sentence[] {
  const words = wordsFor(roles);
  return [
    ...(words
      ? [
          {
            before: `You're joining as ${words.article} `,
            strong: words.name,
            after: `. ${words.can}`,
          },
        ]
      : []),
    ...(words === LEARNER && choosesPassword ? [{ before: START }] : []),
    ...(secondStep ? [{ before: CODE }] : []),
  ];
}
