// @vitest-environment node
import type { Assignment } from '@open-lms/contracts';
import { beforeEach, expect, it, vi } from 'vitest';
import { PATH_ID } from '../../../../../../../test/learning-paths';
import { fetchAssignments } from '../../../../../../_api/learning-paths';
import { loadAssignments } from '../load';

vi.mock('../../../../../../_api/learning-paths', () => ({ fetchAssignments: vi.fn() }));

const given = (id: string): Assignment => ({
  id,
  pathId: PATH_ID,
  target: { kind: 'organisation' },
  due: { kind: 'none' },
  createdAt: '2027-01-01T00:00:00.000Z',
});

beforeEach(() => {
  vi.mocked(fetchAssignments).mockReset();
});

it('keeps the order of the API, newest first, and leaves out only the oldest', async () => {
  let page = 0;
  vi.mocked(fetchAssignments).mockImplementation(() => {
    page += 1;
    return Promise.resolve({
      ok: true,
      data: { items: [given(`page ${page}`)], nextCursor: `after ${page}` },
    });
  });

  const view = await loadAssignments(PATH_ID);

  expect(view).toMatchObject({ kind: 'assigned', more: true });
  const ids = view.kind === 'assigned' ? view.assignments.map(({ id }) => id) : [];
  expect(ids).toEqual(Array.from({ length: 10 }, (_, index) => `page ${index + 1}`));
});
