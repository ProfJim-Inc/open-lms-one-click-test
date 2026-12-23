// What an import says about the one-time code of those it made an admin or auditor, as
// apps/api/src/people/import/codes.ts does. How each of them stands comes from the test.
import {
  IMPORT_LIMITS,
  needsCode,
  type ImportCodeLeft,
  type ImportSignInCode,
  type Person,
  type SignInCode,
} from '@open-lms/contracts';

export type CodeState = SignInCode['state'];

const BY_HAND: ImportCodeLeft['state'][] = ['check_device', 'unconfirmed'];

/** `states` goes to them in turn, in the order of the file. */
export function codesForImport(
  added: readonly Person[],
  states: readonly CodeState[],
): ImportSignInCode {
  const holders = added
    .filter(({ roles }) => roles.some(({ role }) => needsCode(role)))
    .map((person, at) => ({ person, state: states[at % states.length] }));
  const inState = (state: CodeState): Person[] =>
    holders.filter((holder) => holder.state === state).map(({ person }) => person);
  const left = BY_HAND.flatMap((state) =>
    inState(state).map(({ id, email, displayName }) => ({ id, email, displayName, state })),
  );
  const people = left.slice(0, IMPORT_LIMITS.codesShown);
  return {
    serverRole: 'lms-admin',
    asked: inState('asked').length,
    noAccount: inState('no_account').length,
    people,
    more: left.length - people.length,
  };
}
