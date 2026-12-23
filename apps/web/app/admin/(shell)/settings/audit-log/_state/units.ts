import 'server-only';
import type { AuditEvent } from '@open-lms/contracts';
import { fetchUnit } from '../../../../../_api/org-units';
import { DELETED_UNIT, isUnitId, UNIT_DETAILS, type UnitNames } from '../_copy/details';

/** What the teams and divisions in these records are called today: a record keeps only the id. */
export async function unitNamesOf(records: readonly AuditEvent[]): Promise<UnitNames> {
  const ids = records.flatMap(({ details }) => UNIT_DETAILS.map((key) => details[key]));
  const names = await Promise.all(
    [...new Set(ids)].filter(isUnitId).map(async (id): Promise<[string, string][]> => {
      const unit = await fetchUnit(id);
      if (unit.ok) {
        return [[id, unit.data.name]];
      }
      return unit.kind === 'not_found' ? [[id, DELETED_UNIT]] : [];
    }),
  );
  return Object.fromEntries(names.flat());
}
