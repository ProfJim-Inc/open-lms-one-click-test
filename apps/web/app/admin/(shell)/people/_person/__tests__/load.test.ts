// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aPerson, PERSON_ID } from '../../../../../../test/people';
import { loadPerson } from '../../../../../_api/people';
import { loadPersonView } from '../load';

vi.mock('../../../../../_api/people', () => ({ loadPerson: vi.fn() }));

type Answer = Awaited<ReturnType<typeof loadPerson>>;
const answer = (result: Answer) => vi.mocked(loadPerson).mockResolvedValue(result);

beforeEach(() => vi.mocked(loadPerson).mockReset());

describe('one person, by the id in the address', () => {
  it('is the person the API gives', async () => {
    answer({ ok: true, data: aPerson() });
    expect(await loadPersonView(PERSON_ID)).toEqual({ kind: 'person', person: aPerson() });
  });

  it('asks with the id in lower case, as the API stores it', async () => {
    answer({ ok: true, data: aPerson() });
    await loadPersonView(PERSON_ID.toUpperCase());
    expect(loadPerson).toHaveBeenCalledWith(PERSON_ID);
  });

  it.each([['not-an-id'], ['../me'], [''], [undefined], [['a', 'b']]])(
    'is missing for the address %j, without asking the API',
    async (id) => {
      expect(await loadPersonView(id)).toEqual({ kind: 'missing' });
      expect(loadPerson).not.toHaveBeenCalled();
    },
  );

  it('is missing when the API has no such person', async () => {
    answer({ ok: false, kind: 'not_found' });
    expect(await loadPersonView(PERSON_ID)).toEqual({ kind: 'missing' });
  });

  it.each<[string, Extract<Answer, { ok: false }>, object]>([
    ['signed out meanwhile', { ok: false, kind: 'signed_out' }, { kind: 'session' }],
    ['permission taken away', { ok: false, kind: 'forbidden' }, { kind: 'forbidden' }],
    [
      'the API unreachable',
      { ok: false, kind: 'unavailable', reason: 'network' },
      { kind: 'unavailable', reason: 'network' },
    ],
    [
      'an unexpected answer',
      { ok: false, kind: 'error', requestId: 'req-3' },
      { kind: 'error', requestId: 'req-3' },
    ],
  ])('says why it could not be loaded: %s', async (_name, failure, problem) => {
    answer(failure);
    expect(await loadPersonView(PERSON_ID)).toEqual({ kind: 'problem', problem });
  });
});
