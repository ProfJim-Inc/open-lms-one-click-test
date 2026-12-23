// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aHolder, aMember, aUnit } from '../../../../../../test/org-units';
import { fetchManagers, fetchMembers, fetchUnit, fetchUnits } from '../../../../../_api/org-units';
import { readData } from '../read';

vi.mock('../../../../../_api/org-units', () => ({
  fetchManagers: vi.fn(),
  fetchMembers: vi.fn(),
  fetchUnit: vi.fn(),
  fetchUnits: vi.fn(),
}));

const UNIT = aUnit();
const page = <T>(items: T[]) => ({ ok: true as const, data: { items, nextCursor: null } });
const ask = (query: Record<string, string>) => readData(new URLSearchParams(query));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchUnits).mockResolvedValue(page([UNIT]));
  vi.mocked(fetchUnit).mockResolvedValue({ ok: true, data: UNIT });
  vi.mocked(fetchMembers).mockResolvedValue(page([aMember()]));
  vi.mocked(fetchManagers).mockResolvedValue(page([aHolder()]));
});

describe('reading the tree for the browser', () => {
  it('reads the top of the tree', async () => {
    expect(await ask({ view: 'units' })).toEqual(page([UNIT]));
    expect(fetchUnits).toHaveBeenCalledWith({
      parentId: undefined,
      q: undefined,
      cursor: undefined,
    });
  });

  it('reads the units under a unit from a cursor', async () => {
    await ask({ view: 'units', parent: UNIT.id, cursor: 'c2' });
    expect(fetchUnits).toHaveBeenCalledWith({ parentId: UNIT.id, q: undefined, cursor: 'c2' });
  });

  it('searches, trimmed', async () => {
    await ask({ view: 'units', q: ' harbour ' });
    expect(fetchUnits).toHaveBeenCalledWith({
      parentId: undefined,
      q: 'harbour',
      cursor: undefined,
    });
  });

  it('reads one unit', async () => {
    expect(await ask({ view: 'unit', id: UNIT.id })).toEqual({ ok: true, data: UNIT });
  });

  it('reads the people of a unit, and below it when asked', async () => {
    await ask({ view: 'members', id: UNIT.id, below: 'true', q: 'tom' });
    expect(fetchMembers).toHaveBeenCalledWith(UNIT.id, {
      descendants: true,
      q: 'tom',
      cursor: undefined,
    });
  });

  it('reads who manages a unit', async () => {
    await ask({ view: 'managers', id: UNIT.id, cursor: 'm2' });
    expect(fetchManagers).toHaveBeenCalledWith(UNIT.id, 'm2');
  });

  it.each<Record<string, string>>([
    { view: 'units', parent: 'not-an-id' },
    { view: 'units', q: 'a\u0000b' },
    { view: 'units', q: 'x'.repeat(101) },
    { view: 'unit' },
    { view: 'people', id: UNIT.id },
    { view: 'units', extra: '1' },
  ])('asks the API nothing for a request it would refuse: %j', async (query) => {
    expect(await ask(query)).toEqual({ ok: false, problem: 'error', requestId: null });
    expect(fetchUnits).not.toHaveBeenCalled();
  });

  it.each([
    [
      { ok: false, kind: 'not_found' },
      { problem: 'not_found', requestId: null },
    ],
    [
      { ok: false, kind: 'forbidden' },
      { problem: 'forbidden', requestId: null },
    ],
    [
      { ok: false, kind: 'signed_out' },
      { problem: 'signed_out', requestId: null },
    ],
    [
      { ok: false, kind: 'unavailable', reason: 'network' },
      { problem: 'network', requestId: null },
    ],
    [
      { ok: false, kind: 'unavailable', reason: 'auth' },
      { problem: 'auth', requestId: null },
    ],
    [
      { ok: false, kind: 'error', requestId: 'req-4' },
      { problem: 'error', requestId: 'req-4' },
    ],
  ] as const)('passes on %j without the API words', async (failure, expected) => {
    vi.mocked(fetchUnit).mockResolvedValue(failure);
    expect(await ask({ view: 'unit', id: UNIT.id })).toEqual({ ok: false, ...expected });
  });
});
