// The overview route of the mock API (apps/api/src/routes/overview.ts), with the people counted.
// The Roles page reads how many can learn from it. No screen reads the other groups yet.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Overview } from '@open-lms/contracts';
import { failure } from './answers.ts';
import { peopleNow, permissionsNow, send, tokenOf } from './people.ts';

const DAYS = 30;
const DAY_MS = 86_400_000;
const NOT_BUILT = { state: 'not_built' } as const;

function overviewOf(token: string): Overview {
  const now = Date.now();
  const asOf = new Date(now).toISOString();
  const count = (status: string) =>
    peopleNow(token).filter((person) => person.status === status).length;
  return {
    asOf,
    period: { days: DAYS, from: new Date(now - DAYS * DAY_MS).toISOString(), to: asOf },
    people: {
      state: 'ready',
      covers: { units: 'all' },
      figures: {
        active: count('active'),
        invited: count('invited'),
        deactivated: count('deactivated'),
      },
    },
    learning: NOT_BUILT,
    courses: NOT_BUILT,
    overdue: NOT_BUILT,
    attention: [],
  };
}

export function answerOverview(req: IncomingMessage, res: ServerResponse): void {
  const token = tokenOf(req);
  send(
    res,
    permissionsNow(token).includes('people.read')
      ? { status: 200, body: overviewOf(token) }
      : failure('forbidden'),
  );
}
