import type { AttemptProgress } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { aLearner } from '../../../../../../test/courses';
import { toRow } from '../model';

const attempt = aLearner().attempt as AttemptProgress;
const DONE = '2026-11-05T09:00:00.000Z';

describe('a learner in the report', () => {
  it('says how far someone in progress is', () => {
    expect(toRow(aLearner())).toMatchObject({
      name: 'Grace Mbeki',
      status: 'in_progress',
      progress: '34% done',
      watched: '10 min',
      lastActive: '3 Nov 2026',
      enrolled: '2 Nov 2026',
      removed: false,
    });
  });

  it('says someone who never opened it has not started', () => {
    expect(toRow(aLearner({ attempt: null }))).toMatchObject({
      status: 'not_started',
      progress: 'Not started',
      share: 0,
      watched: 'None',
      lastActive: 'None',
    });
  });

  it('says when it was completed, with a full bar even for a share under 100%', () => {
    const learner = aLearner({ completedAt: DONE, attempt: { ...attempt, progress: 0.9 } });
    expect(toRow(learner)).toMatchObject({
      status: 'completed',
      progress: 'Completed 5 Nov 2026',
      share: 1,
    });
  });

  it('never rounds up to 100% before it is completed', () => {
    const at = (progress: number) =>
      toRow(aLearner({ attempt: { ...attempt, progress } })).progress;
    expect(at(0.999)).toBe('99% done');
    expect(at(0.29)).toBe('29% done');
    expect(at(0.01)).toBe('1% done');
  });

  it('says a link was started, as it tells no share until it is completed', () => {
    const opened = { ...attempt, progress: 0, timeSpentSeconds: 0 };
    expect(toRow(aLearner({ attempt: opened }))).toMatchObject({
      status: 'in_progress',
      progress: 'Started',
      watched: 'None',
    });
  });

  it('knows someone who completed it before attempts were recorded', () => {
    expect(toRow(aLearner({ attempt: null, completedAt: DONE }))).toMatchObject({
      status: 'completed',
      progress: 'Completed 5 Nov 2026',
      share: 1,
      lastActive: '5 Nov 2026',
    });
  });

  it('keeps what a removed person did', () => {
    expect(toRow(aLearner({ removedAt: DONE }))).toMatchObject({
      removed: true,
      progress: '34% done',
    });
  });

  it('shows the email of a person without a name, so two of them can be told apart', () => {
    const nameless = { displayName: null, email: 'ben.carter@example.org' };
    expect(toRow(aLearner(nameless)).name).toBe('ben.carter@example.org');
    expect(toRow(aLearner({ displayName: null })).name).toBe('Name not given');
  });
});
