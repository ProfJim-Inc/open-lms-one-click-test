'use client';

import { ArrowRightIcon } from '@open-lms/maker-ui';
import type { PersonUnitRole } from '@open-lms/contracts';
import type { JSX } from 'react';
import { ActionLink } from '../../../_ui/parts';
import { ROLES_PATH } from '../../roles/_state/address';
import { roleLabel } from '../_copy/roles';
import * as S from './styles';
import type { TeamRolesView } from './team-roles';

const NONE = 'No roles over a team.';
const MORE = 'There are more. The Roles page lists them all.';
const PROBLEM = 'The roles over teams could not be loaded. Reload to try again.';

/** The team names under each role, in the order the API lists them. */
function byRole(items: readonly PersonUnitRole[]): [string, PersonUnitRole[]][] {
  const groups = new Map<string, PersonUnitRole[]>();
  for (const item of items) {
    groups.set(item.role, [...(groups.get(item.role) ?? []), item]);
  }
  return [...groups];
}

function Held({ items, more }: { items: readonly PersonUnitRole[]; more: boolean }): JSX.Element {
  if (items.length === 0) {
    return <S.Small>{NONE}</S.Small>;
  }
  return (
    <>
      {byRole(items).map(([role, units]) => {
        const label = `${roleLabel(role)} over`;
        return (
          <S.TeamRole key={role}>
            <S.Small>{label}</S.Small>
            <S.TeamNames aria-label={label}>
              {units.map((unit) => (
                <li key={unit.orgUnitId}>{unit.unitName}</li>
              ))}
            </S.TeamNames>
          </S.TeamRole>
        );
      })}
      {more ? <S.Small>{MORE}</S.Small> : null}
    </>
  );
}

/** The roles a person holds over teams: read here, given and removed on the Roles page. */
export function TeamRoles({ view }: { view: TeamRolesView }): JSX.Element {
  return (
    <S.TeamRoles>
      <S.RoleName as="h3">Over teams</S.RoleName>
      {view.kind === 'held' ? (
        <Held items={view.items} more={view.more} />
      ) : (
        <S.Small role="status">{PROBLEM}</S.Small>
      )}
      <div>
        <ActionLink href={ROLES_PATH}>
          Change on Roles
          <ArrowRightIcon />
        </ActionLink>
      </div>
    </S.TeamRoles>
  );
}
