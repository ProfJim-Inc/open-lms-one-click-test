'use client';

import {
  NO_ROLE,
  PEOPLE_LIMITS,
  PEOPLE_ROLE_FILTERS,
  PERSON_STATUSES,
  ROLES,
} from '@open-lms/contracts';
import { Select, ToggleGroup, type SelectOption, type ToggleGroupOption } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ListSearch } from '../../../_list/ListSearch';
import { STATUS_COPY } from '../_copy/people';
import { LEARNER_LABEL, roleGroupLabel, roleLabel } from '../_copy/roles';
import { withFilters, type Filters, type ListState } from './list-state';
import type { Navigate } from './navigation';
import * as S from './styles';

const ANY = 'any';

const STATUS_OPTIONS: readonly SelectOption[] = [
  { value: ANY, label: 'Any status' },
  ...PERSON_STATUSES.map((status) => ({ value: status, label: STATUS_COPY[status].label })),
];
const ROLE_OPTIONS: readonly SelectOption[] = [
  { value: ANY, label: 'Any role' },
  ...ROLES.map((role) => ({ value: role, label: roleLabel(role) })),
  { value: NO_ROLE, label: LEARNER_LABEL },
];

const ROLE_CHOICES: readonly ToggleGroupOption[] = [
  { value: ANY, label: 'All' },
  ...ROLES.map((role) => ({ value: role, label: roleGroupLabel(role) })),
  { value: NO_ROLE, label: `${LEARNER_LABEL}s` },
];

const oneOf = <T extends string>(all: readonly T[], value: string): T | null =>
  all.find((known) => known === value) ?? null;

export interface ListToolbarProps {
  state: ListState;
  go: Navigate;
}

interface RoleFilterProps {
  role: Filters['role'];
  onRole: (role: Filters['role']) => void;
}

function RoleFilter({ role, onRole }: RoleFilterProps): JSX.Element {
  const field = {
    'aria-label': 'Role',
    value: role ?? ANY,
    onChange: (value: string) => onRole(oneOf(PEOPLE_ROLE_FILTERS, value)),
  };
  return (
    <>
      <S.RoleChoices>
        <ToggleGroup {...field} options={ROLE_CHOICES} />
      </S.RoleChoices>
      <S.RoleSelect>
        <Select {...field} size="lg" options={ROLE_OPTIONS} active={role !== null} />
      </S.RoleSelect>
    </>
  );
}

/** Search and filters. Each change is a new address, starting again at the first page. */
export function ListToolbar({ state, go }: ListToolbarProps): JSX.Element {
  const filter = (change: Partial<Filters>): void =>
    go((asked) => withFilters(asked, change), 'push');
  return (
    <S.Toolbar role="search" aria-label="People">
      <ListSearch
        query={state.q}
        onQuery={(q) => go((asked) => withFilters(asked, { q }), 'replace')}
        label="Search people by name or email"
        placeholder="Search by name or email"
        maxLength={PEOPLE_LIMITS.search}
        spokenHint
      />
      <S.Filters>
        <RoleFilter role={state.role} onRole={(role) => filter({ role })} />
        <Select
          size="lg"
          aria-label="Status"
          options={STATUS_OPTIONS}
          value={state.status ?? ANY}
          active={state.status !== null}
          onChange={(value) => filter({ status: oneOf(PERSON_STATUSES, value) })}
        />
      </S.Filters>
    </S.Toolbar>
  );
}
