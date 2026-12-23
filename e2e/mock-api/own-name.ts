// The signed-in person's own name: `GET` and `PUT /me/name`, by the real API's rules.
import { MyNameBody, type MyName } from '@open-lms/contracts';
import { NOT_VALID, type Answer } from './learning.ts';
import type { Session } from './sessions.ts';

const shown = (session: Session): Answer => {
  const body: MyName = {
    displayName: session.displayName,
    canChange: !session.nameFromDirectory,
  };
  return { ok: true, body };
};

export const readOwnName = shown;

export function saveOwnName(session: Session, input: unknown): Answer {
  if (session.failNames > 0) {
    session.failNames -= 1;
    return { ok: false, failure: { status: 500, code: 'internal' } };
  }
  const body = MyNameBody.safeParse(input);
  if (!body.success) {
    return NOT_VALID;
  }
  if (session.nameFromDirectory) {
    return { ok: false, failure: { status: 409, code: 'conflict' } };
  }
  session.displayName = body.data.displayName;
  return shown(session);
}
