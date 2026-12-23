// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aHolder, aMember, aUnit } from '../../../../../../test/org-units';
import { fetchManagers, fetchMembers, fetchUnit, fetchUnits } from '../../../../../_api/org-units';
import { loadTop, loadUnitView } from '../load';

vi.mock('../../../../../_api/org-units', () => ({
  fetchManagers: vi.fn(),
  fetchMembers: vi.fn(),
  fetchUnit: vi.fn(),
  fetchUnits: vi.fn(),
}));

const UNIT = aUnit();
const page = <T>(items: T[]) => ({ ok: true as const, data: { items, nextCursor: null } });
const MEMBERS = page([aMember()]);
const MANAGERS = page([aHolder()]);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchUnit).mockResolvedValue({ ok: true, data: UNIT });
  vi.mocked(fetchMembers).mockResolvedValue(MEMBERS);
  vi.mocked(fetchManagers).mockResolvedValue(MANAGERS);
});

describe('loading the unit an address names', () => {
  it('loads nothing when it names none', async () => {
    expect(await loadUnitView(undefined, true)).toEqual({ kind: 'none' });
    expect(fetchUnit).not.toHaveBeenCalled();
  });

  it('loads the unit with its people and managers', async () => {
    const expected = { kind: 'unit', unit: UNIT, members: MEMBERS, managers: MANAGERS };
    expect(await loadUnitView(UNIT.id, true)).toEqual(expected);
  });

  it('does not ask who manages it for a person who may not see that', async () => {
    expect(await loadUnitView(UNIT.id, false)).toMatchObject({ kind: 'unit', managers: null });
    expect(fetchManagers).not.toHaveBeenCalled();
  });

  it.each(['../people', '', ['a', 'b']])('finds nothing for %j, without asking', async (asked) => {
    expect(await loadUnitView(asked, true)).toMatchObject({
      kind: 'problem',
      problem: 'not_found',
    });
    expect(fetchUnit).not.toHaveBeenCalled();
  });

  it('says why when the unit cannot be read', async () => {
    vi.mocked(fetchUnit).mockResolvedValue({ ok: false, kind: 'error', requestId: 'req-2' });
    const expected = { kind: 'problem', problem: 'error', requestId: 'req-2' };
    expect(await loadUnitView(UNIT.id, true)).toEqual(expected);
  });

  it('still shows the unit when only its people cannot be read', async () => {
    vi.mocked(fetchMembers).mockResolvedValue({
      ok: false,
      kind: 'unavailable',
      reason: 'network',
    });
    const members = { ok: false, problem: 'network', requestId: null };
    expect(await loadUnitView(UNIT.id, true)).toMatchObject({ kind: 'unit', members });
  });
});

it('loads the top of the tree', async () => {
  vi.mocked(fetchUnits).mockResolvedValue(page([UNIT]));
  expect(await loadTop()).toEqual(page([UNIT]));
  expect(fetchUnits).toHaveBeenCalledWith({});
});
