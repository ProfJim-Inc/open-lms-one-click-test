// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchUnit, fetchUnits } from '../../../../../_api/org-units';
import { fetchPeople } from '../../../../../_api/people';
import { fetchUnitRoleHolders } from '../../../../../_api/unit-roles';
import type { RolesState } from '../address';
import { loadRoles } from '../load';

vi.mock('../../../../../_api/people', () => ({ fetchPeople: vi.fn() }));
vi.mock('../../../../../_api/org-units', () => ({ fetchUnit: vi.fn(), fetchUnits: vi.fn() }));
vi.mock('../../../../../_api/unit-roles', () => ({ fetchUnitRoleHolders: vi.fn() }));
vi.mock('../learners', () => ({ countLearners: vi.fn(async () => null) }));

const units = vi.mocked(fetchUnits);
const UNIT_ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03';
const found = (count: number) => ({
  ok: true as const,
  data: { items: Array.from({ length: count }, () => ({}) as never), nextCursor: null },
});
const state = (unit: string | null = null): RolesState => ({ role: 'admin', after: null, unit });

beforeEach(() => {
  units.mockReset();
  vi.mocked(fetchPeople).mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
});

describe('whether the organisation has any unit', () => {
  it('says there are none when the first unit is asked for and none comes back', async () => {
    units.mockResolvedValue(found(0));
    expect((await loadRoles(state())).noUnits).toBe(true);
    expect(units).toHaveBeenCalledWith({ limit: 1 });
  });

  it('says nothing of the kind when there is a unit', async () => {
    units.mockResolvedValue(found(1));
    expect((await loadRoles(state())).noUnits).toBe(false);
  });

  it('keeps the picker when the units could not be read', async () => {
    units.mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'network' });
    expect((await loadRoles(state())).noUnits).toBe(false);
  });

  it('does not ask when a unit is already chosen', async () => {
    vi.mocked(fetchUnit).mockResolvedValue({ ok: false, kind: 'not_found' });
    vi.mocked(fetchUnitRoleHolders).mockResolvedValue({ ok: false, kind: 'not_found' });
    const view = await loadRoles(state(UNIT_ID));
    expect(view.noUnits).toBe(false);
    expect(units).not.toHaveBeenCalled();
  });
});
