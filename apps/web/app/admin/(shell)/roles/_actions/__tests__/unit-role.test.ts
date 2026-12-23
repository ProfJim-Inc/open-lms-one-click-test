// @vitest-environment node
import type { Role } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../../../test/me';
import { aPerson, held } from '../../../../../../test/people';
import type { ApiResult } from '../../../../../_api/admin-call';
import { loadMe } from '../../../../../_api/me';
import { fetchPerson } from '../../../../../_api/people';
import { giveUnitRole, removeUnitRole } from '../../../../../_api/unit-roles';
import { changeUnitRole } from '../unit-role';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../_api/people', () => ({ fetchPerson: vi.fn() }));
vi.mock('../../../../../_api/unit-roles', () => ({
  giveUnitRole: vi.fn(),
  removeUnitRole: vi.fn(),
}));

const give = vi.mocked(giveUnitRole);
const remove = vi.mocked(removeUnitRole);
const UNIT = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03';
const USER = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const GRANT = { role: 'manager', source: 'manual', givenAt: '2026-12-01T09:00:00.000Z' };
const failing = (failure: Record<string, unknown>) =>
  ({ ok: false, ...failure }) as ApiResult<never>;

const FORBIDDEN = failing({ kind: 'forbidden' });
/** The viewer and the person as a fresh read finds them after a refusal. */
function fresh(viewer: Role[], person: Role[]): void {
  vi.mocked(loadMe).mockResolvedValue(signedInAs(...viewer));
  vi.mocked(fetchPerson).mockResolvedValue({
    ok: true,
    data: aPerson({ id: USER, roles: person.map((role) => held(role)) }),
  });
}

beforeEach(() => {
  give.mockReset();
  remove.mockReset();
  vi.mocked(loadMe).mockResolvedValue({ kind: 'signed_out' });
  vi.mocked(fetchPerson).mockResolvedValue(failing({ kind: 'not_found' }));
});

describe('changing a role over a unit', () => {
  it('gives manager over the unit', async () => {
    give.mockResolvedValue({ ok: true, data: GRANT });
    expect(await changeUnitRole(UNIT, USER, 'give')).toEqual({ kind: 'given' });
    expect(give).toHaveBeenCalledWith(UNIT, 'manager', USER);
  });

  it('removes it and says what still gives it', async () => {
    remove.mockResolvedValue({ ok: true, data: { remainingSources: ['scim'] } });
    expect(await changeUnitRole(UNIT, USER, 'remove')).toEqual({
      kind: 'removed',
      still: ['scim'],
    });
  });

  it.each([
    ['a unit id that is not an id', 'sales', USER, 'give'],
    ['a person id that is not an id', UNIT, 42, 'give'],
    ['a change it does not know', UNIT, USER, 'promote'],
  ])('sends nothing for %s', async (_what, unit, user, change) => {
    expect(await changeUnitRole(unit, user, change)).toEqual({ kind: 'failed', requestId: null });
    expect(give).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it.each([
    ['give', { kind: 'conflict' }, { kind: 'deactivated' }],
    ['remove', { kind: 'conflict' }, { kind: 'by_source' }],
    ['remove', { kind: 'not_found' }, { kind: 'gone' }],
    ['give', { kind: 'forbidden' }, { kind: 'refused' }],
    ['give', { kind: 'signed_out' }, { kind: 'signed_out' }],
    ['give', { kind: 'account', state: 'deactivated' }, { kind: 'signed_out' }],
    ['give', { kind: 'unavailable', reason: 'network' }, { kind: 'unreachable' }],
    ['give', { kind: 'unavailable', reason: 'auth' }, { kind: 'failed', requestId: null }],
    ['give', { kind: 'unreadable', requestId: null }, { kind: 'unreachable' }],
    ['give', { kind: 'error', requestId: 'req-9' }, { kind: 'failed', requestId: 'req-9' }],
    ['give', { kind: 'invalid', paths: [] }, { kind: 'failed', requestId: null }],
  ])('on %s, answers %j as %j', async (change, failure, result) => {
    give.mockResolvedValue(failing(failure));
    remove.mockResolvedValue(failing(failure));
    expect(await changeUnitRole(UNIT, USER, change)).toEqual(result);
  });
});

describe('why the API said no (403) to a change of a role over a unit', () => {
  // Who asked, what the person holds across the organisation, and the reason worked out.
  it.each<[Role, Role[], string]>([
    ['admin', ['it_admin'], 'above_you'],
    ['admin', ['it_admin', 'author'], 'above_you'],
    ['admin', ['admin'], 'refused'],
    ['admin', [], 'refused'],
    ['it_admin', ['it_admin'], 'refused'],
    ['manager', ['it_admin'], 'refused'],
    ['author', [], 'refused'],
  ])('asked by %s about a person holding %j: %s', async (viewer, person, kind) => {
    give.mockResolvedValue(FORBIDDEN);
    remove.mockResolvedValue(FORBIDDEN);
    fresh([viewer], person);

    expect(await changeUnitRole(UNIT, USER, 'give')).toEqual({ kind });
    expect(await changeUnitRole(UNIT, USER, 'remove')).toEqual({ kind });
  });

  it('gives no made-up reason when the person cannot be read', async () => {
    give.mockResolvedValue(FORBIDDEN);
    vi.mocked(loadMe).mockResolvedValue(signedInAs('admin'));

    expect(await changeUnitRole(UNIT, USER, 'give')).toEqual({ kind: 'refused' });
  });
});
