import { checkActivity } from './activity.js';
import { checkActor, checkAgent, checkGroup } from './actor.js';
import { IRI, LANGUAGE_TAG, UUID } from './formats.js';
import { checkExtensions } from './maps.js';
import { type ObjectKind, checkStatementRef } from './object.js';
import { type Check, data, ieee } from './problems.js';
import {
  type Json,
  allowOnly,
  arrayAt,
  at,
  formatted,
  item,
  objectAt,
  oneOf,
  present,
  required,
  typed,
} from './shape.js';

const NOT_ALLOWED = 'not-allowed';

const CONTEXT = data('2.4.6');
const CONTEXT_ACTIVITIES = data('2.4.6.2');
const CONTEXT_2_0 = ieee('4.2.2.5');
export const CONTEXT_ACTIVITY_KEYS = ['parent', 'grouping', 'category', 'other'] as const;
const KEYS_1_0 = [
  'registration',
  'instructor',
  'team',
  'contextActivities',
  'revision',
  'platform',
  'language',
  'statement',
  'extensions',
];
const KEYS_2_0 = [...KEYS_1_0, 'contextAgents', 'contextGroups'];

function checkContextActivities(check: Check, path: string, value: unknown): void {
  const lists = objectAt(check, path, value);
  if (lists === undefined) {
    return;
  }
  allowOnly(check, path, lists, CONTEXT_ACTIVITY_KEYS, CONTEXT_ACTIVITIES);
  for (const key of CONTEXT_ACTIVITY_KEYS) {
    const entry = lists[key];
    if (!present(lists, key)) {
      continue;
    }
    // A single Activity is allowed and is read as a list of one (Data 2.4.6.2).
    if (Array.isArray(entry)) {
      entry.forEach((activity, index) =>
        checkActivity(check, item(at(path, key), index), activity),
      );
    } else {
      checkActivity(check, at(path, key), entry);
    }
  }
}

function checkTeam(check: Check, path: string, value: unknown): void {
  const team = objectAt(check, path, value);
  if (team === undefined) {
    return;
  }
  if (team['objectType'] === 'Group') {
    checkGroup(check, path, team);
  } else {
    check.report(path, NOT_ALLOWED, CONTEXT, 'team must be a Group.');
  }
}

function checkRelevantTypes(check: Check, path: string, value: unknown): void {
  const types = arrayAt(check, path, value);
  if (types?.length === 0) {
    check.report(path, 'invalid-value', CONTEXT_2_0, 'relevantTypes must list at least one IRI.');
  }
  types?.forEach((type, index) => formatted(check, item(path, index), type, IRI));
}

/** contextAgents or contextGroups of xAPI 2.0 (IEEE 9274.1.1 4.2.2.5). */
function checkContextMembers(
  check: Check,
  path: string,
  value: unknown,
  kind: 'Agent' | 'Group',
): void {
  const objectType = kind === 'Agent' ? 'contextAgent' : 'contextGroup';
  const key = kind === 'Agent' ? 'agent' : 'group';
  arrayAt(check, path, value)?.forEach((entry, index) => {
    const entryPath = item(path, index);
    const member = objectAt(check, entryPath, entry);
    if (member === undefined) {
      return;
    }
    allowOnly(check, entryPath, member, ['objectType', key, 'relevantTypes'], CONTEXT_2_0);
    if (required(check, entryPath, member, 'objectType', CONTEXT_2_0)) {
      oneOf(check, at(entryPath, 'objectType'), member['objectType'], [objectType], CONTEXT_2_0);
    }
    const target = required(check, entryPath, member, key, CONTEXT_2_0)
      ? objectAt(check, at(entryPath, key), member[key])
      : undefined;
    if (target !== undefined && kind === 'Group' && target['objectType'] !== 'Group') {
      check.report(at(entryPath, key), NOT_ALLOWED, CONTEXT_2_0, 'group must be a Group.');
    } else if (target !== undefined) {
      (kind === 'Agent' ? checkAgent : checkGroup)(check, at(entryPath, key), target);
    }
    if (present(member, 'relevantTypes')) {
      checkRelevantTypes(check, at(entryPath, 'relevantTypes'), member['relevantTypes']);
    }
  });
}

function checkActivityOnly(
  check: Check,
  path: string,
  context: Json,
  objectKind: ObjectKind | undefined,
): void {
  for (const key of ['revision', 'platform']) {
    if (!present(context, key)) {
      continue;
    }
    typed(check, at(path, key), context[key], 'string');
    if (objectKind !== undefined && objectKind !== 'Activity') {
      check.report(
        at(path, key),
        NOT_ALLOWED,
        CONTEXT,
        `${key} is only allowed when the object is an Activity.`,
      );
    }
  }
}

function checkPeople(check: Check, path: string, context: Json): void {
  if (present(context, 'instructor')) {
    checkActor(check, at(path, 'instructor'), context['instructor']);
  }
  if (present(context, 'team')) {
    checkTeam(check, at(path, 'team'), context['team']);
  }
  if (check.version !== '2.0.0') {
    return;
  }
  if (present(context, 'contextAgents')) {
    checkContextMembers(check, at(path, 'contextAgents'), context['contextAgents'], 'Agent');
  }
  if (present(context, 'contextGroups')) {
    checkContextMembers(check, at(path, 'contextGroups'), context['contextGroups'], 'Group');
  }
}

/** A Context (Data 2.4.6). `objectKind` is what the statement's object is, when it is known. */
export function checkContext(
  check: Check,
  path: string,
  value: unknown,
  objectKind: ObjectKind | undefined,
): void {
  const context = objectAt(check, path, value);
  if (context === undefined) {
    return;
  }
  allowOnly(check, path, context, check.version === '2.0.0' ? KEYS_2_0 : KEYS_1_0, CONTEXT);
  if (present(context, 'registration')) {
    formatted(check, at(path, 'registration'), context['registration'], UUID);
  }
  checkPeople(check, path, context);
  if (present(context, 'contextActivities')) {
    checkContextActivities(check, at(path, 'contextActivities'), context['contextActivities']);
  }
  checkActivityOnly(check, path, context, objectKind);
  if (present(context, 'language')) {
    formatted(check, at(path, 'language'), context['language'], LANGUAGE_TAG);
  }
  if (present(context, 'statement')) {
    checkStatementRef(check, at(path, 'statement'), context['statement']);
  }
  if (present(context, 'extensions')) {
    checkExtensions(check, at(path, 'extensions'), context['extensions']);
  }
}
