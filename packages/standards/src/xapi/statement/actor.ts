import { IRL, MAILTO, OPENID, SHA1 } from './formats.js';
import { type Check, data } from './problems.js';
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

const IDENTIFIERS = ['mbox', 'mbox_sha1sum', 'openid', 'account'] as const;
const AGENT_KEYS = ['objectType', 'name', ...IDENTIFIERS];
const GROUP_KEYS = [...AGENT_KEYS, 'member'];
const AGENT = data('2.4.2.1');
const GROUP = data('2.4.2.2');
const ACCOUNT = data('2.4.2.4');

function checkAccount(check: Check, path: string, value: unknown): void {
  const account = objectAt(check, path, value);
  if (account === undefined) {
    return;
  }
  allowOnly(check, path, account, ['homePage', 'name'], ACCOUNT);
  if (required(check, path, account, 'homePage', ACCOUNT)) {
    formatted(check, at(path, 'homePage'), account['homePage'], IRL);
  }
  if (required(check, path, account, 'name', ACCOUNT)) {
    typed(check, at(path, 'name'), account['name'], 'string');
  }
}

/** Checks each inverse functional identifier given (Data 2.4.2.3) and returns how many there are. */
function checkIdentifiers(check: Check, path: string, actor: Json): number {
  const given = IDENTIFIERS.filter((key) => present(actor, key));
  for (const key of given) {
    const value = actor[key];
    if (key === 'mbox') {
      formatted(check, at(path, key), value, MAILTO);
    } else if (key === 'mbox_sha1sum') {
      formatted(check, at(path, key), value, SHA1);
    } else if (key === 'openid') {
      formatted(check, at(path, key), value, OPENID);
    } else {
      checkAccount(check, at(path, key), value);
    }
  }
  return given.length;
}

function checkName(check: Check, path: string, actor: Json): void {
  if (present(actor, 'name')) {
    typed(check, at(path, 'name'), actor['name'], 'string');
  }
}

/** An Agent (Data 2.4.2.1): exactly one identifier. */
export function checkAgent(check: Check, path: string, agent: Json): void {
  allowOnly(check, path, agent, AGENT_KEYS, AGENT);
  if (present(agent, 'objectType')) {
    oneOf(check, at(path, 'objectType'), agent['objectType'], ['Agent'], AGENT);
  }
  checkName(check, path, agent);
  const identifiers = checkIdentifiers(check, path, agent);
  if (identifiers !== 1) {
    check.report(
      path,
      identifiers === 0 ? 'missing-property' : NOT_ALLOWED,
      AGENT,
      'An Agent must have exactly one of mbox, mbox_sha1sum, openid and account.',
    );
  }
}

function checkMembers(check: Check, path: string, value: unknown): void {
  const members = arrayAt(check, path, value);
  members?.forEach((member, index) => {
    const memberPath = item(path, index);
    const agent = objectAt(check, memberPath, member);
    if (agent?.['objectType'] === 'Group') {
      check.report(memberPath, NOT_ALLOWED, GROUP, 'A Group must not contain a Group.');
    } else if (agent !== undefined) {
      checkAgent(check, memberPath, agent);
    }
  });
}

/** A Group (Data 2.4.2.2): anonymous with members, or identified by exactly one identifier. */
export function checkGroup(check: Check, path: string, group: Json): void {
  allowOnly(check, path, group, GROUP_KEYS, GROUP);
  checkName(check, path, group);
  const identifiers = checkIdentifiers(check, path, group);
  if (identifiers > 1) {
    check.report(path, NOT_ALLOWED, GROUP, 'An identified Group must have exactly one identifier.');
  }
  if (identifiers === 0 && !present(group, 'member')) {
    check.report(
      at(path, 'member'),
      'missing-property',
      GROUP,
      'An anonymous Group must list its members.',
    );
  }
  if (present(group, 'member')) {
    checkMembers(check, at(path, 'member'), group['member']);
  }
}

/** An Agent or a Group, told apart by objectType (Data 2.4.2). */
export function checkActor(check: Check, path: string, value: unknown): void {
  const actor = objectAt(check, path, value);
  if (actor === undefined) {
    return;
  }
  if (actor['objectType'] === 'Group') {
    checkGroup(check, path, actor);
  } else {
    checkAgent(check, path, actor);
  }
}
