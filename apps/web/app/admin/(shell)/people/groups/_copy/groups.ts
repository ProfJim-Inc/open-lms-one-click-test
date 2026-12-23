import type { LozengeTone } from '@open-lms/maker-ui';
import type { FindProblem } from '../_group/find';
import type { Keeper } from '../_group/rules';

export const GROUPS_HEADING = 'Your groups';
export const GROUPS_INTRO = 'People you put together, or that a sync keeps together for you.';
export const NEW_GROUP = {
  title: 'New group',
  lead: 'You add people once the group is made.',
  make: 'Make group',
  making: 'Making',
} as const;

export interface KeeperCopy {
  /** On the group: who keeps it. */
  label: string;
  tone: LozengeTone;
  /** On a member: how they are in the group. */
  member: string;
}

export const KEEPER_COPY: Readonly<Record<Keeper, KeeperCopy>> = {
  hand: { label: 'Made by hand', tone: 'neutral', member: 'Added by hand' },
  sync: { label: 'Kept by sync', tone: 'info', member: 'From the sync' },
  other: { label: 'Kept elsewhere', tone: 'info', member: 'From another system' },
};

export const SYNCED_NOTE =
  'Your identity provider keeps this group up to date, so its name, description and members are changed there. You can still remove people who were added here by hand.';
export const READ_ONLY_NOTE =
  'You can see groups but not change them. Ask an administrator if you need to.';

export const memberCount = (count: number): string =>
  count === 1 ? '1 person' : `${count} people`;

/** Why a change to a group did not happen, in plain words. */
export const GROUP_REASONS = {
  name_taken: 'Another group already has this name. Choose a different one.',
  synced: 'A sync keeps this group now, so it cannot be changed here.',
  in_use:
    'Courses or learning paths are assigned to this group, so it cannot be deleted. Take each of them away first, on its own page under "Assigned to".',
  not_allowed: 'You are not allowed to change groups. Ask an administrator if you need to.',
  gone: 'This group no longer exists. Someone may have deleted it.',
  unreachable:
    'We could not reach the server, so we do not know whether this was saved. Reload the page to check.',
  signed_out: 'You were signed out. Sign in again, then try once more.',
  failed: 'Something went wrong. Try again. If it keeps happening, tell support.',
} as const;
export type GroupReason = keyof typeof GROUP_REASONS;

export const FIELD_COPY = {
  name: {
    label: 'Name',
    invalid: 'Give the group a name of up to 200 characters, with no hidden ones.',
  },
  description: { label: 'Description', invalid: 'Keep the description to 2000 characters.' },
} as const;

export const CREATED = 'The group was made. Add the people who belong in it.';

/** `Reference` lets support find what happened; only an error has one. */
export const reasonText = (reason: GroupReason, requestId: string | null = null): string =>
  requestId === null ? GROUP_REASONS[reason] : `${GROUP_REASONS[reason]} Reference: ${requestId}`;

/** Why the people to add could not be listed. Nothing was being saved, so none of it says so. */
export const FIND_COPY: Readonly<Record<FindProblem, string>> = {
  too_long: 'Keep the search to 100 characters.',
  not_allowed: 'You are not allowed to see people. Ask an administrator if you need to.',
  signed_out: 'You were signed out. Reload the page to sign in again.',
  unreachable: 'We could not reach the server, so the people could not be listed.',
  failed: 'The people could not be listed. Try again.',
};

// The API does not say which courses enrol through a group, so these hold for any group.
export const ADD_HINT = 'They also get any courses that enrol this group.';
const COURSES_LEFT =
  'If they leave the group, courses they have only through it are taken away. Their progress is kept.';

/** What removing one person does. Only a group kept by hand can take them back by hand. */
export const removeText = (canAddBack: boolean): string =>
  `They stay in your organisation${canAddBack ? ', and you can add them again at any time' : ''}. ${COURSES_LEFT}`;

/** What became of adding one person. */
export const ADD_COPY = {
  added: (name: string) => `${name} was added.`,
  already: (name: string) => `${name} was already in this group.`,
  not_found: (name: string) => `${name} could not be found, so nobody was added.`,
  deactivated: (name: string) => `${name} is deactivated, so they cannot be added.`,
} as const;

/** What became of removing one person. */
export const REMOVE_COPY = {
  removed: (name: string) => `${name} was removed from this group.`,
  still: (name: string) =>
    `${name} is no longer added by hand, but a sync still keeps them in this group. Remove them in your identity provider.`,
  absent: (name: string) => `${name} was not in this group any more.`,
} as const;
