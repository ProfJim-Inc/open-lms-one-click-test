import type { Role } from '@open-lms/contracts';
import { ROLE_BLOCK_COPY } from '../../people/_copy/reasons';
import { roleLabel } from '../../people/_copy/roles';
import type { HolderBlock } from '../_rules/holders';
import type { RoleCount } from '../_state/load';

export const EYEBROW = 'Roles';
export const TITLE = 'Who can do what';
export const HOLDERS_TITLE = 'Who holds each role';
export const HOLDERS_DESCRIPTION = 'Roles that apply across the whole organisation.';
export const UNITS_TITLE = 'Managers over a unit';
export const UNITS_DESCRIPTION =
  'A manager over a unit sees the people of that unit and every unit below it, and how they are doing.';

export const SCOPE_TITLE = 'Scope';
/** Where a role can apply, from widest to narrowest. */
export const SCOPE_CHAIN = ['Whole organisation', 'Division', 'Team'] as const;
export const SCOPE_TEXT =
  'Every role applies across the whole organisation. Manager can also be given over one division or team, and then covers every unit below it.';
export const SOURCES_TITLE = 'Roles come from';
export const SOURCES = ['By hand', 'Directory sync', 'Sign-in groups', 'First setup'] as const;
export const SOURCES_TEXT =
  'Roles given by hand are changed here. Roles from your directory sync or a sign-in group are changed there.';

/** Everyone who can sign in can learn; it is not a role anyone gives. */
export const LEARNER = 'Learner';
export const EVERYONE = 'Everyone';

/** What a screen reader hears after the number under a role. */
export const countUnit = (count: number | string): string => (count === 1 ? 'person' : 'people');

/** The number beside a role; "100+" when there are more than one page could count. */
export function tabCount(entry: RoleCount | undefined): number | string | undefined {
  if (!entry || entry.count === null) {
    return undefined;
  }
  return entry.more ? `${entry.count}+` : entry.count;
}

/** How many can learn, for a column: "1,284", or "Everyone" when they could not be counted. */
export const learnerCount = (learners: number | null): string =>
  learners === null ? EVERYONE : learners.toLocaleString('en-US');

/** The same, as words for a card. */
export const learnerText = (learners: number | null): string =>
  learners === null ? EVERYONE : `${learnerCount(learners)} ${countUnit(learners)}`;

/** How many hold a role, as words; empty when they could not be counted. */
export function countText(entry: RoleCount | undefined): string {
  const count = tabCount(entry);
  return count === undefined ? '' : `${count} ${countUnit(count)}`;
}

export const canDo = (can: number, all: number): string => `can do ${can} of ${all}`;
export const allowedLabel = (name: string): string => `What ${name} may do`;

export const tabLabel = (role: Role): string => roleLabel(role);
export const holdersCaption = (role: Role): string => `People with the ${roleLabel(role)} role`;
export const noHolders = (role: Role): string => `No one has the ${roleLabel(role)} role yet.`;
export const giveLabel = (role: Role): string => `Give the ${roleLabel(role)} role`;
export const removeLabel = (role: Role, name: string): string =>
  `Remove the ${roleLabel(role)} role from ${name}`;
export const goneCopy = (name: string): string =>
  `${name} no longer exists here, so nothing was changed.`;
export const RECOVERED = 'That page link no longer works, so this is the first page.';
export const PAST_END = 'This page is past the end of the list.';
export const HOLDERS_REGION = 'Role holders';
export const HOLDER_PAGES = 'Pages of role holders';
/** How many this page shows. The API gives no total, so none is claimed. */
export const pageCount = (count: number): string =>
  count === 1 ? '1 person on this page' : `${count} people on this page`;

/** Why an action is not offered, shown next to it. */
export const BLOCK_COPY: Readonly<Record<HolderBlock, string>> = {
  no_permission: 'You can see roles, but not change them.',
  above_you: 'This person can do more than you, so you cannot change their roles.',
  already_held: 'This person already has this role.',
  ...ROLE_BLOCK_COPY,
};

export const confirmTitle = (role: Role, name: string): string =>
  `Give ${name} the ${roleLabel(role)} role?`;
export const CONFIRM_GIVE = 'Give role';
