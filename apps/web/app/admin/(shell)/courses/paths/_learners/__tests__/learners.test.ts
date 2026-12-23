// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aPathLearner, PATH_ID } from '../../../../../../../test/learning-paths';
import { fetchPathLearners, fetchPathReport } from '../../../../../../_api/learning-paths';
import { loadPathLearners } from '../load';
import { toRow } from '../model';

vi.mock('../../../../../../_api/learning-paths', () => ({
  fetchPathLearners: vi.fn(),
  fetchPathReport: vi.fn(),
}));

const report = { id: PATH_ID, title: 'Selling', learners: 1, completed: 0, overdue: 1 };
const people = vi.mocked(fetchPathLearners);

beforeEach(() => {
  people.mockReset();
  people.mockResolvedValue({ ok: true, data: { items: [aPathLearner()], nextCursor: 'n2' } });
  vi.mocked(fetchPathReport).mockResolvedValue({ ok: true, data: report });
});

describe('the people on a path', () => {
  it('asks for those who are late when the address says so', async () => {
    expect(await loadPathLearners(PATH_ID, { show: 'overdue', after: 'n1' })).toMatchObject({
      kind: 'learners',
      report,
      filter: 'overdue',
      after: 'n1',
      next: 'n2',
    });
    expect(people).toHaveBeenCalledWith(PATH_ID, 'limit=50&status=overdue&cursor=n1');
  });

  it('keeps to who is late when the page link went stale', async () => {
    people.mockResolvedValueOnce({ ok: false, kind: 'invalid', paths: ['query.cursor'] });
    expect(await loadPathLearners(PATH_ID, { show: 'overdue', after: 'old' })).toMatchObject({
      filter: 'overdue',
      after: null,
    });
    expect(people).toHaveBeenLastCalledWith(PATH_ID, 'limit=50&status=overdue');
  });

  it('tells a path that is gone from one that may not be read', async () => {
    vi.mocked(fetchPathReport).mockResolvedValueOnce({ ok: false, kind: 'not_found' });
    expect(await loadPathLearners(PATH_ID, {})).toEqual({ kind: 'missing' });
    people.mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect(await loadPathLearners(PATH_ID, {})).toMatchObject({ problem: { kind: 'forbidden' } });
  });
});

describe('one person, as a row', () => {
  it('counts courses until the path is completed', () => {
    expect(toRow(aPathLearner())).toMatchObject({
      name: 'Grace Mbeki',
      progress: '1 of 3 courses',
      doneOn: null,
      due: null,
    });
    const done = { completedCourses: 3, completedAt: '2026-12-01T09:00:00.000Z' };
    expect(toRow(aPathLearner(done))).toMatchObject({
      progress: 'Completed',
      doneOn: '1 Dec 2026',
      share: 1,
    });
  });

  it('shows the email of a person without a name', () => {
    const nameless = { displayName: null, email: 'ben.carter@example.org' };
    expect(toRow(aPathLearner(nameless)).name).toBe('ben.carter@example.org');
  });

  it('says that nothing of the path is published yet', () => {
    expect(toRow(aPathLearner({ completedCourses: 0, totalCourses: 0 }))).toMatchObject({
      progress: 'No published courses yet',
      share: 0,
    });
  });
});
