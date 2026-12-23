import { describe, expect, it, vi } from 'vitest';
import {
  canRetry,
  enrolInRounds,
  type Enrolled,
  type EnrolOutcome,
  type SendRound,
} from '../rounds';

const ids = (count: number) => Array.from({ length: count }, (_, at) => `person-${at}`);
const all =
  (outcome: EnrolOutcome): SendRound =>
  async (round) =>
    round.map((userId) => ({ userId, outcome }));
const count = (results: Enrolled[], outcome: EnrolOutcome) =>
  results.filter((result) => result.outcome === outcome).length;

describe('enrolling many people', () => {
  it('sends ten at a time, one round after another, and says how far it is', async () => {
    const send = vi.fn(all('enrolled'));
    const progress: number[] = [];
    const results = await enrolInRounds(ids(23), send, (done) => progress.push(done));
    expect(send.mock.calls.map(([round]) => round.length)).toEqual([10, 10, 3]);
    expect(progress).toEqual([10, 20, 23]);
    expect(results.map(({ userId }) => userId)).toEqual(ids(23));
  });

  it('keeps the other rounds when one gets no answer', async () => {
    const send = vi.fn(all('enrolled')).mockRejectedValueOnce(new Error('network'));
    const results = await enrolInRounds(ids(15), send, () => undefined);
    expect([count(results, 'unreachable'), count(results, 'enrolled')]).toEqual([10, 5]);
  });

  it('gives an answer even to a person the reply left out', async () => {
    const results = await enrolInRounds(
      ids(2),
      async () => [],
      () => undefined,
    );
    expect(count(results, 'failed')).toBe(2);
  });

  it('stops asking once the person enrolling may no longer do it', async () => {
    const send = vi.fn(all('forbidden'));
    const results = await enrolInRounds(ids(30), send, () => undefined);
    expect(send).toHaveBeenCalledTimes(1);
    expect(count(results, 'forbidden')).toBe(30);
  });

  it('offers another try only where it can end differently', () => {
    const retried = (['unreachable', 'failed', 'deactivated', 'gone', 'forbidden'] as const).filter(
      (outcome) => canRetry({ userId: 'x', outcome }),
    );
    expect(retried).toEqual(['unreachable', 'failed', 'deactivated']);
  });
});
