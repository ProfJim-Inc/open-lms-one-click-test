import 'server-only';
import type { GroupRoleMapping, Permission, Role, ScimToken } from '@open-lms/contracts';
import type { ApiResult } from '../../../../../_api/admin-call';
import { fetchGroupRoleMappings } from '../../../../../_api/group-role-mappings';
import { fetchUnit } from '../../../../../_api/org-units';
import { fetchScimTokens } from '../../../../../_api/scim-tokens';
import { fetchSignInWays, type SignInWays } from '../../../../../_auth/sign-in-ways';
import { problemOf, type ListProblem } from '../../../../_list/problem';
import { rolesToGive } from './roles';
import { scimAddress } from './scim-address';

/** A mapping, with the name of the team its role is held over when there is one. */
export interface MappingRow extends GroupRoleMapping {
  /** Null across the organisation, and for a team that could not be read. */
  unitName: string | null;
}

export type Loaded<T> = { kind: 'list'; items: T[] } | { kind: 'problem'; problem: ListProblem };

export interface MappingsView {
  /** The roles this person may tie to a group. */
  roles: Role[];
  rows: Loaded<MappingRow>;
}

export interface SyncView {
  /** The address to give a directory; null when this install does not know it. */
  address: string | null;
  tokens: Loaded<ScimToken>;
}

/** What the screen shows. A part the person may not use is null, and is not read. */
export interface SignInView {
  ways: SignInWays;
  mappings: MappingsView | null;
  sync: SyncView | null;
}

const MAPPINGS: Permission = 'roles.manage';
const SYNC: Permission = 'platform.manage';

function loaded<T, Row>(
  answer: ApiResult<{ items: T[] }>,
  rows: (items: T[]) => Row[],
): Loaded<Row> {
  return answer.ok
    ? { kind: 'list', items: rows(answer.data.items) }
    : { kind: 'problem', problem: problemOf(answer) };
}

/** What each team is called today: a mapping keeps only its id. */
async function unitNames(mappings: readonly GroupRoleMapping[]): Promise<Map<string, string>> {
  const ids = new Set(mappings.flatMap(({ orgUnitId }) => (orgUnitId ? [orgUnitId] : [])));
  const names = await Promise.all(
    [...ids].map(async (id): Promise<[string, string][]> => {
      const unit = await fetchUnit(id);
      return unit.ok ? [[id, unit.data.name]] : [];
    }),
  );
  return new Map(names.flat());
}

async function loadMappings(permissions: readonly Permission[]): Promise<MappingsView> {
  const answer = await fetchGroupRoleMappings();
  const names = await unitNames(answer.ok ? answer.data.items : []);
  const rows = loaded(answer, (items) =>
    items.map((mapping) => ({
      ...mapping,
      unitName: names.get(mapping.orgUnitId ?? '') ?? null,
    })),
  );
  return { roles: rolesToGive(permissions), rows };
}

async function loadSync(): Promise<SyncView> {
  return {
    address: scimAddress(),
    tokens: loaded(await fetchScimTokens(), (items) => items),
  };
}

/** The sign-in settings this person may use. The API decides again on every change. */
export async function loadSignIn(permissions: readonly Permission[]): Promise<SignInView> {
  const [ways, mappings, sync] = await Promise.all([
    fetchSignInWays(),
    permissions.includes(MAPPINGS) ? loadMappings(permissions) : null,
    permissions.includes(SYNC) ? loadSync() : null,
  ]);
  return { ways, mappings, sync };
}
