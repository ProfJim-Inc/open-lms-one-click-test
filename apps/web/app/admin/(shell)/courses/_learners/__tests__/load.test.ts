// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aLearner, COURSE_ID } from '../../../../../../test/courses';
import { fetchCourseLearners } from '../../../../../_api/courses';
import { loadLearners } from '../load';

vi.mock('../../../../../_api/courses', () => ({ fetchCourseLearners: vi.fn() }));
vi.mock('../../../../../_api/people', () => ({ fetchPeople: vi.fn() }));

const api = vi.mocked(fetchCourseLearners);
const page = { ok: true, data: { items: [aLearner()], nextCursor: 'n2' } } as const;

beforeEach(() => api.mockReset());

describe('one page of learners', () => {
  it('asks for the page in the address and carries the next one', async () => {
    api.mockResolvedValue({ ...page, data: { ...page.data, items: [aLearner()] } });
    expect(await loadLearners(COURSE_ID, 'n1')).toMatchObject({
      kind: 'learners',
      after: 'n1',
      next: 'n2',
    });
    expect(api).toHaveBeenCalledWith(COURSE_ID, 'limit=50&cursor=n1');
  });

  it('starts again from the first page when the page link went stale', async () => {
    api.mockResolvedValueOnce({ ok: false, kind: 'invalid', paths: ['query.cursor'] });
    api.mockResolvedValueOnce({ ok: true, data: { items: [], nextCursor: null } });
    expect(await loadLearners(COURSE_ID, 'old')).toMatchObject({ kind: 'learners', after: null });
    expect(api).toHaveBeenLastCalledWith(COURSE_ID, 'limit=50');
  });

  it('asks once when the first page itself is refused', async () => {
    api.mockResolvedValue({ ok: false, kind: 'invalid', paths: ['query.limit'] });
    expect(await loadLearners(COURSE_ID, undefined)).toMatchObject({ kind: 'problem' });
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('says a course that is gone is missing, and a refusal is a problem', async () => {
    api.mockResolvedValueOnce({ ok: false, kind: 'not_found' });
    expect(await loadLearners(COURSE_ID, undefined)).toEqual({ kind: 'missing' });
    api.mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect(await loadLearners(COURSE_ID, undefined)).toMatchObject({
      problem: { kind: 'forbidden' },
    });
  });
});
