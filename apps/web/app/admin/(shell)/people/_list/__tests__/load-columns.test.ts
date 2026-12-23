// @vitest-environment node
import type { ListedPerson } from '@open-lms/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aListedPerson } from '../../../../../../test/people';
import { fetchPeople } from '../../../../../_api/people';
import type { ListState } from '../list-state';
import { loadList } from '../load';

vi.mock('../../../../../_api/people', () => ({ fetchPeople: vi.fn() }));

const FIRST: ListState = { q: null, status: null, role: null, after: null };
const answers = (...items: ListedPerson[]): void => {
  vi.mocked(fetchPeople).mockResolvedValue({ ok: true, data: { items, nextCursor: null } });
};

describe('what the list adds to each person', () => {
  afterEach(() => vi.resetAllMocks());

  it('hands on the names of their teams, and how many more there are', async () => {
    const items = ['Finance', 'Sales', 'Support'].map((name) => ({ id: aListedPerson().id, name }));
    answers(aListedPerson({ teams: { items, total: 5 } }), aListedPerson());
    expect(await loadList(FIRST, personWith('admin'))).toMatchObject({
      people: [
        { teams: { names: ['Finance', 'Sales', 'Support'], more: 2 } },
        { teams: { names: [], more: 0 } },
      ],
    });
  });

  it('hands on how far they are, and nothing where the viewer may not see it', async () => {
    const lastActiveAt = new Date().toISOString();
    answers(
      aListedPerson({ learning: { given: 6, done: 5, lastActiveAt } }),
      aListedPerson({ learning: null }),
      aListedPerson(),
    );
    expect(await loadList(FIRST, personWith('admin'))).toMatchObject({
      people: [
        { learning: { given: 6, done: 5, lastActive: { at: lastActiveAt, day: 'Today' } } },
        { learning: null },
        { learning: { given: 0, done: 0, lastActive: null } },
      ],
    });
  });
});
