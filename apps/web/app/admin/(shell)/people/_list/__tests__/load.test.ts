// @vitest-environment node
import type { Person } from '@open-lms/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson, held } from '../../../../../../test/people';
import { fetchPeople } from '../../../../../_api/people';
import type { ListState } from '../list-state';
import { loadList } from '../load';

vi.mock('../../../../../_api/people', () => ({ fetchPeople: vi.fn() }));

type Answer = Awaited<ReturnType<typeof fetchPeople>>;
type Failure = Extract<Answer, { ok: false }>;
const ADMIN = personWith('admin');
const FIRST: ListState = { q: null, status: null, role: null, after: null };
const LATER: ListState = { ...FIRST, q: 'rao', after: 'abc' };
const BAD_CURSOR: Failure = { ok: false, kind: 'invalid', paths: ['query.cursor'] };
const page = (people = [aPerson()], nextCursor: string | null = null): Answer => ({
  ok: true,
  data: {
    items: people.map((one) => ({ ...one, teams: { items: [], total: 0 }, learning: null })),
    nextCursor,
  },
});
const answers = (...list: Answer[]): void => {
  const mock = vi.mocked(fetchPeople);
  list.forEach((answer) => mock.mockResolvedValueOnce(answer));
};

beforeEach(() => vi.mocked(fetchPeople).mockReset());

describe('one page of people', () => {
  it('asks the API for exactly the state in the address', async () => {
    answers(page());
    await loadList(LATER, ADMIN);
    expect(fetchPeople).toHaveBeenCalledWith('q=rao&cursor=abc&limit=50');
  });

  it('hands on each person as a row: name, email, status and role names', async () => {
    answers(page([aPerson({ roles: [held('admin'), held('author', 'scim')] })]));
    expect(await loadList(FIRST, ADMIN)).toMatchObject({
      kind: 'people',
      people: [
        {
          id: aPerson().id,
          name: 'Farid Haddad',
          email: 'farid.haddad@example.org',
          status: 'active',
          roles: ['admin', 'author'],
        },
      ],
    });
  });

  it('hands on nothing else about a person', async () => {
    answers(page());
    const view = await loadList(FIRST, ADMIN);
    const [row] = view.kind === 'people' ? view.people : [];
    expect(Object.keys(row ?? {}).sort()).toEqual([
      'email',
      'id',
      'invitable',
      'invite',
      'learning',
      'name',
      'roles',
      'status',
      'teams',
    ]);
  });

  describe('a person who has yet to sign in', () => {
    const NOW = new Date('2026-12-21T12:00:00.000Z');
    const waiting = (invite: Person['invite'], roles: Person['roles'] = []) =>
      page([aPerson({ status: 'invited', hasSignedIn: false, invite, roles })]);
    const rowOf = async () => {
      const view = await loadList(FIRST, ADMIN);
      return view.kind === 'people' ? view.people[0] : undefined;
    };

    beforeEach(() => {
      vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('can be invited, with no invite to speak of when they hold none', async () => {
      answers(waiting(null));
      expect(await rowOf()).toMatchObject({ invitable: true, invite: null });
    });

    it('cannot be invited by a viewer they may do more than, though their invite is still told', async () => {
      const invite = {
        sentAt: '2026-12-18T09:05:00.000Z',
        expiresAt: '2026-12-25T09:05:00.000Z',
        sendCount: 1,
        mail: 'sent' as const,
      };
      answers(waiting(invite, [held('it_admin')]));
      expect(await rowOf()).toMatchObject({
        invitable: false,
        invite: { text: 'Invited 3 days ago' },
      });
    });

    it('cannot be invited by a viewer who may only read people', async () => {
      answers(waiting(null));
      const view = await loadList(FIRST, personWith('manager'));
      expect(view.kind === 'people' && view.people[0]?.invitable).toBe(false);
    });

    it('says how long ago their invite went out, in words made on the server', async () => {
      answers(
        waiting({
          sentAt: '2026-12-18T09:05:00.000Z',
          expiresAt: '2026-12-25T09:05:00.000Z',
          sendCount: 2,
          mail: 'sent',
        }),
      );
      expect((await rowOf())?.invite).toEqual({
        text: 'Invited 3 days ago',
        exact: 'Sent 18 Dec 2026, 09:05 UTC',
        problem: false,
      });
    });

    it('says the link ran out, with both times behind it', async () => {
      answers(
        waiting({
          sentAt: '2026-12-10T09:05:00.000Z',
          expiresAt: '2026-12-17T09:05:00.000Z',
          sendCount: 1,
          mail: 'sent',
        }),
      );
      expect((await rowOf())?.invite).toEqual({
        text: 'Invite expired',
        exact: 'Sent 10 Dec 2026, 09:05 UTC. Link ran out 17 Dec 2026, 09:05 UTC.',
        problem: true,
      });
    });

    it('says when the invite email failed, not that it was sent', async () => {
      answers(
        waiting({
          sentAt: '2026-12-18T09:05:00.000Z',
          expiresAt: '2026-12-25T09:05:00.000Z',
          sendCount: 1,
          mail: 'failed',
        }),
      );
      expect((await rowOf())?.invite).toMatchObject({ text: 'Invite email failed', problem: true });
    });

    it('cannot be invited once they signed in or were deactivated', async () => {
      answers(page([aPerson(), aPerson({ status: 'deactivated', hasSignedIn: false })]));
      const view = await loadList(FIRST, ADMIN);
      const rows = view.kind === 'people' ? view.people : [];
      expect(rows.map((row) => row.invitable)).toEqual([false, false]);
    });
  });

  it('leaves the name empty for a person without one', async () => {
    answers(page([aPerson({ displayName: null })]));
    expect(await loadList(FIRST, ADMIN)).toMatchObject({ people: [{ name: null }] });
  });

  it('carries the cursor of the next page', async () => {
    answers(page([aPerson()], 'next-1'));
    expect(await loadList(FIRST, ADMIN)).toMatchObject({ next: 'next-1', recovered: false });
  });

  it('keeps the state it was asked for', async () => {
    answers(page());
    expect(await loadList(LATER, ADMIN)).toMatchObject({ state: LATER });
  });
});

describe('a page link the API no longer accepts', () => {
  it('shows the first page of the same search', async () => {
    answers(BAD_CURSOR, page([aPerson()], 'next-1'));
    expect(await loadList(LATER, ADMIN)).toMatchObject({
      kind: 'people',
      state: { q: 'rao', after: null },
      next: 'next-1',
      recovered: true,
    });
  });

  it('asks again without the cursor', async () => {
    answers(BAD_CURSOR, page());
    await loadList(LATER, ADMIN);
    expect(vi.mocked(fetchPeople).mock.calls.map(([query]) => query)).toEqual([
      'q=rao&cursor=abc&limit=50',
      'q=rao&limit=50',
    ]);
  });

  it('reports the problem of the second try, when that fails too', async () => {
    answers(BAD_CURSOR, { ok: false, kind: 'unavailable', reason: 'network' });
    expect(await loadList(LATER, ADMIN)).toMatchObject({
      kind: 'problem',
      problem: { kind: 'unavailable', reason: 'network' },
    });
  });

  it('does not try again when something else in the address was refused too', async () => {
    answers({ ok: false, kind: 'invalid', paths: ['query.cursor', 'query.q'] });
    expect(await loadList(LATER, ADMIN)).toMatchObject({
      kind: 'problem',
      problem: { kind: 'search' },
    });
    expect(fetchPeople).toHaveBeenCalledTimes(1);
  });

  it('does not try again on the first page, where there is no cursor to drop', async () => {
    answers(BAD_CURSOR);
    expect(await loadList(FIRST, ADMIN)).toMatchObject({
      kind: 'problem',
      problem: { kind: 'search' },
    });
    expect(fetchPeople).toHaveBeenCalledTimes(1);
  });
});

describe('each way the API can refuse the list', () => {
  it.each<[string, Failure, object]>([
    ['signed out', { ok: false, kind: 'signed_out' }, { kind: 'session' }],
    [
      'an account turned off',
      { ok: false, kind: 'account', state: 'deactivated' },
      { kind: 'session' },
    ],
    ['permission taken away', { ok: false, kind: 'forbidden' }, { kind: 'forbidden' }],
    ['a refused search', { ok: false, kind: 'invalid', paths: ['query.q'] }, { kind: 'search' }],
    [
      'the sign-in server down',
      { ok: false, kind: 'unavailable', reason: 'auth' },
      { kind: 'unavailable', reason: 'auth' },
    ],
    [
      'the API unreachable',
      { ok: false, kind: 'unavailable', reason: 'network' },
      { kind: 'unavailable', reason: 'network' },
    ],
    [
      'an unexpected answer',
      { ok: false, kind: 'error', requestId: 'req-7' },
      { kind: 'error', requestId: 'req-7' },
    ],
    [
      'an answer that fits no list',
      { ok: false, kind: 'not_found' },
      { kind: 'error', requestId: null },
    ],
    [
      'a conflict, which a read never has',
      { ok: false, kind: 'conflict' },
      { kind: 'error', requestId: null },
    ],
  ])('%s', async (_name, answer, problem) => {
    answers(answer);
    expect(await loadList(LATER, ADMIN)).toEqual({ kind: 'problem', state: LATER, problem });
  });
});
