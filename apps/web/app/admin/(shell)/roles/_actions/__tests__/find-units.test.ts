// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aUnit } from '../../../../../../test/org-units';
import { fetchUnits } from '../../../../../_api/org-units';
import { findUnits } from '../find-units';

vi.mock('../../../../../_api/org-units', () => ({ fetchUnits: vi.fn() }));
vi.mock('../../../../../_api/people', () => ({ fetchPeople: vi.fn() }));

beforeEach(() => vi.mocked(fetchUnits).mockReset());

describe('finding a unit to pick', () => {
  it('goes on from where the page before ended, and says where the next one starts', async () => {
    const { id, name, kind } = aUnit();
    vi.mocked(fetchUnits).mockResolvedValue({
      ok: true,
      data: { items: [aUnit({ id })], nextCursor: 'third' },
    });
    expect(await findUnits('north', 'second')).toEqual({
      kind: 'found',
      items: [{ id, name, kind, path: '' }],
      next: 'third',
    });
    expect(fetchUnits).toHaveBeenCalledWith({ q: 'north', cursor: 'second', limit: 20 });
  });

  it.each([7, '', undefined])('fails for a place that is not one: %j', async (after) => {
    expect(await findUnits('north', after)).toEqual({ kind: 'failed' });
    expect(fetchUnits).not.toHaveBeenCalled();
  });
});
