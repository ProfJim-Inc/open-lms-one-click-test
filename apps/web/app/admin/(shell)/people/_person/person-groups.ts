import 'server-only';
import { GROUP_LIMITS, PersonParams, type Permission } from '@open-lms/contracts';
import { fetchGroupsOfPerson } from '../../../../_api/groups';
import { heldBy } from '../groups/_group/held-by';
import { seesEveryone } from '../_sections/scope';

/** One group on the person's page. */
export interface PersonGroupRow {
  id: string;
  name: string;
  /** "Added by hand", "From the sync", or both. */
  how: string;
}

export type PersonGroupsView =
  | { kind: 'in'; groups: PersonGroupRow[]; more: boolean }
  /** They could not be read just now. The rest of the person's page is still shown. */
  | { kind: 'problem' };

/**
 * The groups a person is in. Null for a viewer who sees people only over their own teams:
 * groups are closed to them, so they are not asked for and nothing is said.
 */
export async function loadPersonGroups(
  viewer: { permissions: readonly Permission[] },
  rawId: unknown,
): Promise<PersonGroupsView | null> {
  const params = PersonParams.safeParse({ id: rawId });
  if (!seesEveryone(viewer) || !params.success) {
    return null;
  }
  const answer = await fetchGroupsOfPerson(params.data.id, `limit=${GROUP_LIMITS.pageSize}`);
  if (!answer.ok) {
    return { kind: 'problem' };
  }
  const { items, nextCursor } = answer.data;
  const groups = items.map(({ id, name, sources }) => ({ id, name, how: heldBy(sources) }));
  return { kind: 'in', groups, more: nextCursor !== null };
}
