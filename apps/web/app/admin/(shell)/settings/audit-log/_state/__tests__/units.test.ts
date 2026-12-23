import type { OrgUnit } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { anAuditEvent } from '../../../../../../../test/audit';
import { fetchUnit } from '../../../../../../_api/org-units';
import { unitNamesOf } from '../units';

vi.mock('../../../../../../_api/org-units', () => ({ fetchUnit: vi.fn() }));

const inUnit = (unitId: string) => anAuditEvent({ details: { unitId } });
const called = (name: string) => ({ ok: true, data: { name } as OrgUnit }) as const;

beforeEach(() => vi.mocked(fetchUnit).mockReset());

describe('naming the teams and divisions in the records', () => {
  it('asks once for each one, wherever a record keeps it', async () => {
    vi.mocked(fetchUnit).mockImplementation((id) => Promise.resolve(called(`Name of ${id}`)));
    const rule = anAuditEvent({ details: { orgUnitId: 'u2', previousOrgUnitId: 'u3' } });
    expect(await unitNamesOf([inUnit('u1'), inUnit('u1'), rule])).toEqual({
      u1: 'Name of u1',
      u2: 'Name of u2',
      u3: 'Name of u3',
    });
    expect(fetchUnit).toHaveBeenCalledTimes(3);
  });

  it('does not ask about the whole organisation, or a record without one', async () => {
    const rule = anAuditEvent({ details: { orgUnitId: 'organisation' } });
    expect(await unitNamesOf([rule, anAuditEvent()])).toEqual({});
    expect(fetchUnit).not.toHaveBeenCalled();
  });

  it('says when one is deleted, and leaves out one it could not read', async () => {
    vi.mocked(fetchUnit)
      .mockResolvedValueOnce({ ok: false, kind: 'not_found' })
      .mockResolvedValueOnce({ ok: false, kind: 'forbidden' });
    expect(await unitNamesOf([inUnit('u1'), inUnit('u2')])).toEqual({
      u1: 'a deleted team or division',
    });
  });
});
