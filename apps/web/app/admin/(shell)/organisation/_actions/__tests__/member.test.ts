// @vitest-environment node
import { revalidatePath } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aMember, aUnit } from '../../../../../../test/org-units';
import type { ApiResult } from '../../../../../_api/admin-call';
import { fetchUnit, placeMember, removeMember } from '../../../../../_api/org-units';
import { changeMember } from '../member';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/org-units', () => ({
  fetchUnit: vi.fn(),
  placeMember: vi.fn(),
  removeMember: vi.fn(),
}));

const place = vi.mocked(placeMember);
const remove = vi.mocked(removeMember);
const UNIT = aUnit({ name: 'Harbour team', memberCount: 4 });
const PERSON = aMember();
const PLACE = { orgUnitId: UNIT.id, source: 'manual', addedAt: '2026-12-01T09:00:00.000Z' };
const failing = (failure: Record<string, unknown>) =>
  ({ ok: false, ...failure }) as ApiResult<never>;
const log = vi.spyOn(console, 'info').mockImplementation(() => undefined);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchUnit).mockResolvedValue({ ok: true, data: UNIT });
});
afterEach(() => log.mockClear());

describe('placing a person in a unit, and removing them', () => {
  it('places the person and answers the unit as it is now', async () => {
    place.mockResolvedValue({ ok: true, data: PLACE });
    expect(await changeMember(UNIT.id, PERSON.id, 'add')).toEqual({ kind: 'added', unit: UNIT });
    expect(place).toHaveBeenCalledWith(UNIT.id, PERSON.id);
  });

  it('removes the person and says what still keeps them there', async () => {
    remove.mockResolvedValue({ ok: true, data: { remainingSources: ['scim'] } });
    expect(await changeMember(UNIT.id, PERSON.id, 'remove')).toEqual({
      kind: 'removed',
      still: ['scim'],
      unit: UNIT,
    });
    expect(remove).toHaveBeenCalledWith(UNIT.id, PERSON.id);
  });

  it('answers a change that was made even when the unit cannot be read after it', async () => {
    place.mockResolvedValue({ ok: true, data: PLACE });
    vi.mocked(fetchUnit).mockResolvedValue(failing({ kind: 'unavailable', reason: 'network' }));
    expect(await changeMember(UNIT.id, PERSON.id, 'add')).toEqual({ kind: 'added', unit: null });
  });

  it('makes the browser ask again for the unit after a change', async () => {
    place.mockResolvedValue({ ok: true, data: PLACE });
    await changeMember(UNIT.id, PERSON.id, 'add');
    expect(revalidatePath).toHaveBeenCalledWith('/admin/organisation', 'layout');
  });

  it('logs a change by the ids alone, never a name or an address', async () => {
    place.mockResolvedValue({ ok: true, data: PLACE });
    await changeMember(UNIT.id, PERSON.id, 'add');
    const [line] = log.mock.calls[0] as [string];
    expect(line).toBe(`Teams: person placed (unit ${UNIT.id}, person ${PERSON.id}).`);
  });

  it.each([
    ['a unit id that is not an id', 'harbour', PERSON.id, 'add'],
    ['a person id that is not an id', UNIT.id, 42, 'add'],
    ['a change it does not know', UNIT.id, PERSON.id, 'move'],
  ])('sends nothing for %s', async (_what, unit, user, change) => {
    expect(await changeMember(unit, user, change)).toEqual({ kind: 'failed', requestId: null });
    expect(place).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it.each([
    ['add', { kind: 'conflict' }, { kind: 'not_placed' }],
    ['remove', { kind: 'conflict', paths: ['source'] }, { kind: 'by_source' }],
    ['remove', { kind: 'conflict' }, { kind: 'busy' }],
    ['remove', { kind: 'not_found' }, { kind: 'gone' }],
    ['add', { kind: 'not_found' }, { kind: 'gone' }],
    ['add', { kind: 'forbidden' }, { kind: 'refused' }],
    ['add', { kind: 'signed_out' }, { kind: 'signed_out' }],
    ['add', { kind: 'account', state: 'deactivated' }, { kind: 'signed_out' }],
    ['add', { kind: 'unavailable', reason: 'network' }, { kind: 'unreachable' }],
    ['add', { kind: 'unavailable', reason: 'auth' }, { kind: 'failed', requestId: null }],
    ['add', { kind: 'unreadable', requestId: null }, { kind: 'unreachable' }],
    ['add', { kind: 'error', requestId: 'req-9' }, { kind: 'failed', requestId: 'req-9' }],
    ['add', { kind: 'invalid', paths: [] }, { kind: 'failed', requestId: null }],
  ])('on %s, answers %j as %j', async (change, failure, result) => {
    place.mockResolvedValue(failing(failure));
    remove.mockResolvedValue(failing(failure));
    expect(await changeMember(UNIT.id, PERSON.id, change)).toEqual(result);
    expect(log).not.toHaveBeenCalled();
  });

  it.each(['unreachable', 'failed'] as const)(
    'leaves the pages the browser holds alone when the answer is %s',
    async (kind) => {
      const failure =
        kind === 'failed' ? { kind: 'error', requestId: null } : { kind: 'unreadable' };
      place.mockResolvedValue(failing(failure));
      await changeMember(UNIT.id, PERSON.id, 'add');
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );
});
