/** How many people one request to the web server enrols: small, so a lost one loses little. */
export const ROUND_SIZE = 10;

export type EnrolOutcome =
  | 'enrolled'
  | 'deactivated'
  /** The person or the course is gone; the API's answer does not say which in a code. */
  | 'gone'
  | 'forbidden'
  | 'signed_out'
  | 'unreachable'
  | 'failed';

export interface Enrolled {
  userId: string;
  outcome: EnrolOutcome;
}

export type SendRound = (userIds: string[]) => Promise<Enrolled[]>;

// After one of these every later round would get the same answer.
const STOPS: ReadonlySet<EnrolOutcome> = new Set(['forbidden', 'signed_out']);
// Trying these again can end differently.
const WORTH_RETRYING: ReadonlySet<EnrolOutcome> = new Set(['unreachable', 'failed', 'deactivated']);

export const canRetry = ({ outcome }: Enrolled): boolean => WORTH_RETRYING.has(outcome);

function roundsOf(userIds: readonly string[]): string[][] {
  const rounds: string[][] = [];
  for (let start = 0; start < userIds.length; start += ROUND_SIZE) {
    rounds.push(userIds.slice(start, start + ROUND_SIZE));
  }
  return rounds;
}

async function answersFor(round: string[], send: SendRound): Promise<Enrolled[]> {
  const answers = await send(round).catch(() => null);
  const byId = new Map(answers?.map((answer) => [answer.userId, answer]));
  const missing: EnrolOutcome = answers === null ? 'unreachable' : 'failed';
  return round.map((userId) => byId.get(userId) ?? { userId, outcome: missing });
}

/**
 * Enrols people a round at a time and gives every person one answer, whatever happens on the
 * way: a round that gets no answer does not lose the others.
 */
export async function enrolInRounds(
  userIds: readonly string[],
  send: SendRound,
  onProgress: (done: number) => void,
): Promise<Enrolled[]> {
  const results: Enrolled[] = [];
  for (const round of roundsOf(userIds)) {
    const stopped = results.find(({ outcome }) => STOPS.has(outcome));
    results.push(
      ...(stopped
        ? round.map((userId) => ({ userId, outcome: stopped.outcome }))
        : await answersFor(round, send)),
    );
    onProgress(results.length);
  }
  return results;
}
