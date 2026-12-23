import {
  needsCode,
  type ImportCheckResponse,
  type ImportRow,
  type ImportSignInCode,
} from '@open-lms/contracts';
import * as C from '../_copy/import-code';

export interface Named {
  email: string;
  name: string | null;
}

export interface CodeNews {
  /** Someone has something to do, or may have. */
  leftToDo: boolean;
  text: string;
  people: Named[];
  more: number;
}

const BY_HAND = ['check_device', 'unconfirmed'] as const;
const plain = (text: string): CodeNews => ({ leftToDo: false, text, people: [], more: 0 });

const givesCodeRole = ({ outcome, role }: ImportRow): boolean =>
  outcome === 'new' && needsCode(role.trim().toLowerCase());

function byStep({ serverRole, people, more, noAccount }: ImportSignInCode): CodeNews[] {
  const steps = BY_HAND.flatMap((state): CodeNews[] => {
    const those = people.filter((person) => person.state === state);
    const text = C.stepCopy(state, serverRole, those.length);
    const named = those.map(({ email, displayName }) => ({ email, name: displayName }));
    return those.length > 0 ? [{ leftToDo: true, text, people: named, more: 0 }] : [];
  });
  const counted = steps.map((step, at) => (at === steps.length - 1 ? { ...step, more } : step));
  return noAccount > 0 ? [...counted, plain(C.noAccountCopy(noAccount, serverRole))] : counted;
}

export interface Imported {
  check: ImportCheckResponse;
  /** The import's answer never came. */
  found?: boolean;
  signInCode?: ImportSignInCode;
}

/** What to say about the one-time code of those the file made an admin or auditor. */
export function codeNews({ check, found, signInCode }: Imported): CodeNews[] {
  if (signInCode) {
    return byStep(signInCode);
  }
  const given = check.rows.filter(givesCodeRole);
  if (!found) {
    return given.length > 0 ? [plain(C.CODE_NOTE)] : [];
  }
  // The check does not send every line, so in a long file some of them may not be known.
  const some = check.rowsLeftOut > 0;
  if (given.length === 0) {
    return some ? [plain(C.STEP_UNSEEN)] : [];
  }
  const people = given.map(({ email, displayName }) => ({ email, name: displayName || null }));
  // A note, since the page does not know whether this install asks for a code at all.
  return [{ ...plain(C.stepUnknown(some)), people }];
}

/** Everyone someone still has to look at, as a file to hand on. */
export const stepRows = (news: readonly CodeNews[]): string[][] => [
  ['name', 'email', 'what is left to do'],
  ...news.flatMap(({ text, people }) => people.map(({ name, email }) => [name ?? '', email, text])),
];
